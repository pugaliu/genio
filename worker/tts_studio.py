# Vozes do ESTÚDIO: Qwen3-TTS (Apache-2.0) na placa de vídeo, com as vozes criadas por descrição em assets/voices/.
# Roda no ambiente separado %LOCALAPPDATA%/Genio/voz/venv. Uso: python worker/tts_studio.py <tarefas.json>
# tarefas.json = {"voice": "heitor", "rate": "+0%", "language": "pt-BR", "models": "<voz>/models", "voices": "assets/voices",
#                 "items": [{"id", "text" (falado), "tokens": [{"w": escrito, "s": falado}], "audio": "x.wav", "words": "x.json", "rate"}]}
# Cada cena: gera → um reconhecedor de fala OUVE e compara com o texto → regrava (outra semente) se errou → tempo real de cada palavra.
# Imprime "OK <id>" ou "FAIL <id> <erro>"; pula o que já existe (retomada).
import difflib
import json
import os
import re
import subprocess
import sys
import unicodedata

import numpy as np

QWEN_BASE = "Qwen3-TTS-12Hz-1.7B-Base"
WHISPER = "faster-whisper-large-v3-turbo"
LANGS = {"pt": "Portuguese", "en": "English", "es": "Spanish", "fr": "French", "de": "German", "it": "Italian", "ja": "Japanese", "ko": "Korean", "ru": "Russian", "zh": "Chinese"}
MAX_TAKES = 3
GOOD_ERR = 0.04  # diferença de letras aceita entre o texto e o que o reconhecedor ouviu
BAD_ERR = 0.25  # acima disso a cena falha (melhor avisar do que publicar fala errada)
BATCH = 4


def norm(s):
    s = unicodedata.normalize("NFD", s.lower())
    return "".join(c for c in s if c.isalnum() and not unicodedata.combining(c))


def speed_of(rate):
    try:
        return max(0.6, min(1.6, 1 + int(str(rate).replace("%", "") or 0) / 100))
    except ValueError:
        return 1.0


def add_cuda_dlls():
    import torch

    lib = os.path.join(os.path.dirname(torch.__file__), "lib")
    os.environ["PATH"] = lib + os.pathsep + os.environ.get("PATH", "")
    if hasattr(os, "add_dll_directory"):
        os.add_dll_directory(lib)


def trim(x, sr, keep=0.05):
    """Tira o silêncio das pontas (as pausas entre cenas são do Gênio)."""
    win = max(1, int(sr * 0.01))
    n = len(x) // win
    if n < 3:
        return x
    rms = np.sqrt((x[: n * win].reshape(n, win) ** 2).mean(1))
    on = np.where(rms > max(0.004, rms.max() * 0.02))[0]
    if not len(on):
        return x
    k = int(keep * sr)
    return x[max(0, on[0] * win - k) : min(len(x), (on[-1] + 1) * win + 2 * k)]


def align(tokens, heard):
    """Tempo de cada palavra ESCRITA a partir do que foi ouvido (casa letra por letra). heard = [(texto, ini, fim)]."""
    exp, owner = [], []
    for i, t in enumerate(tokens):
        for c in norm(t["s"]):
            exp.append(c)
            owner.append(i)
    got, at = [], []
    for w, a, b in heard:
        cs = norm(w)
        for k, c in enumerate(cs):
            got.append(c)
            at.append((a + (b - a) * k / len(cs), a + (b - a) * (k + 1) / len(cs)))
    m = difflib.SequenceMatcher(None, exp, got, autojunk=False)
    span = {}
    hit = 0
    for i, j, n in m.get_matching_blocks():
        hit += n
        for k in range(n):
            o = owner[i + k]
            s, e = at[j + k]
            span[o] = (min(s, span[o][0]), max(e, span[o][1])) if o in span else (s, e)
    err = 1 - 2 * hit / max(1, len(exp) + len(got))
    return span, err


def words_of(tokens, span, dur):
    """Preenche as palavras sem tempo (pontuação solta, palavra ouvida diferente) entre as vizinhas."""
    out = []
    n = len(tokens)
    i = 0
    prev = 0.0
    while i < n:
        if i in span:
            s, e = max(prev, span[i][0]), span[i][1]
            e = max(s + 0.02, e)
            out.append([tokens[i]["w"], s, e])
            prev = e
            i += 1
            continue
        j = i
        while j < n and j not in span:
            j += 1
        stop = max(prev, span[j][0]) if j < n else dur
        step = (stop - prev) / (j - i)
        for k in range(i, j):
            out.append([tokens[k]["w"], prev + step * (k - i), prev + step * (k - i + 1)])
        prev = stop
        i = j
    return [{"text": w, "start": round(min(s, dur), 3), "end": round(min(max(e, s), dur), 3)} for w, s, e in out]


class Listener:
    def __init__(self, models):
        from faster_whisper import WhisperModel

        self.m = WhisperModel(os.path.join(models, WHISPER), device="cuda", compute_type="int8_float16")
        tk = self.m.hf_tokenizer
        # sem algarismos: "vinte" tem que voltar "vinte" para comparar com o texto falado
        self.no_digits = [-1] + [i for t, i in tk.get_vocab().items() if re.search(r"\d", t) and not t.startswith("<|")]

    def __call__(self, x, sr, lang):
        y = np.interp(np.arange(0, len(x), sr / 16000), np.arange(len(x)), x).astype(np.float32) if sr != 16000 else x
        segs, _ = self.m.transcribe(y, language=lang, beam_size=3, word_timestamps=True, condition_on_previous_text=False, suppress_tokens=self.no_digits, vad_filter=False)
        return [(w.word, w.start, w.end) for s in segs for w in (s.words or [])]


def load_qwen(path):
    import torch
    from qwen_tts import Qwen3TTSModel

    torch.set_float32_matmul_precision("high")
    return Qwen3TTSModel.from_pretrained(path, device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")


def speech_tokens_cap(texts):
    # 12,5 quadros por segundo; fala lenta ≈ 11 letras/s → teto de ~2,2x para a geração não disparar
    return int(max(60, max(len(t) for t in texts) / 11 * 12.5 * 2.2))


def save(path, x, sr, speed):
    import soundfile as sf

    tmp = path + ".part.wav"
    if abs(speed - 1) < 0.005:
        sf.write(tmp, x, sr, subtype="PCM_16")
    else:
        raw = path + ".raw.wav"
        sf.write(raw, x, sr, subtype="PCM_16")
        r = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", raw, "-af", f"rubberband=tempo={speed:.4f}:pitchq=quality:formant=preserved", "-c:a", "pcm_s16le", tmp], capture_output=True, text=True)
        if r.returncode:
            r = subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", raw, "-af", f"atempo={speed:.4f}", "-c:a", "pcm_s16le", tmp], capture_output=True, text=True)
        os.remove(raw)
        if r.returncode:
            raise RuntimeError("ffmpeg: " + r.stderr[-200:])
    os.replace(tmp, path)


def main(path):
    with open(path, encoding="utf-8") as f:
        task = json.load(f)
    todo = []
    for it in task["items"]:
        if os.path.exists(it["audio"]) and os.path.getsize(it["audio"]) > 0 and os.path.exists(it["words"]):
            print(f"OK {it['id']} (já existia)", flush=True)
        else:
            todo.append(it)
    if not todo:
        return 0
    import torch

    if not torch.cuda.is_available():
        print("FAIL * sem placa NVIDIA disponível para as vozes do Estúdio", flush=True)
        return 1
    add_cuda_dlls()
    vdir = task["voices"]
    with open(os.path.join(vdir, "catalog.json"), encoding="utf-8") as f:
        voice = next((v for v in json.load(f) if v["id"] == task["voice"]), None)
    if not voice:
        print(f"FAIL * voz do Estúdio desconhecida: {task['voice']}", flush=True)
        return 1
    lang = task.get("language", "pt-BR")[:2].lower()
    model = load_qwen(os.path.join(task["models"], QWEN_BASE))
    listen = Listener(task["models"])
    prompt = model.create_voice_clone_prompt(ref_audio=os.path.join(vdir, voice["id"] + ".wav"), ref_text=voice["refText"])
    # textos de tamanho parecido juntos: o lote rende mais
    pending = sorted(todo, key=lambda t: len(t["text"]))
    best = {}
    failed = 0
    for take in range(MAX_TAKES):
        nxt = []
        for a in range(0, len(pending), BATCH):
            group = pending[a : a + BATCH]
            torch.manual_seed(1000 * take + int(task.get("seed", 7)) + a)
            texts = [g["text"] for g in group]
            try:
                wavs, sr = model.generate_voice_clone(text=texts, language=[LANGS.get(lang, "Auto")] * len(group), voice_clone_prompt=prompt, max_new_tokens=speech_tokens_cap(texts))
            except torch.cuda.OutOfMemoryError:
                torch.cuda.empty_cache()
                wavs = []
                for t in texts:
                    w, sr = model.generate_voice_clone(text=t, language=LANGS.get(lang, "Auto"), voice_clone_prompt=prompt, max_new_tokens=speech_tokens_cap([t]))
                    wavs.append(w[0])
            # devolve a sobra de memória da placa: sem isso o reconhecedor cai na memória do PC e fica 10x mais lento
            torch.cuda.empty_cache()
            for g, x in zip(group, wavs):
                x = trim(np.asarray(x, dtype=np.float32), sr)
                span, err = align(g["tokens"], listen(x, sr, lang))
                cps = len(norm(g["text"])) / max(0.1, len(x) / sr)
                if cps < 6 or cps > 26:  # travou numa sílaba ou engoliu o texto
                    err = max(err, 0.2)
                if g["id"] not in best or err < best[g["id"]][0]:
                    best[g["id"]] = (err, x, sr, span)
                if best[g["id"]][0] > GOOD_ERR and take < MAX_TAKES - 1:
                    nxt.append(g)
                    continue
                err, x, sr, span = best.pop(g["id"])
                try:
                    if err > BAD_ERR:
                        raise RuntimeError(f"a fala saiu diferente do texto ({err:.0%}) em {MAX_TAKES} tentativas")
                    sp = speed_of(g.get("rate") or task.get("rate", "+0%"))
                    save(g["audio"], x, sr, sp)
                    ws = [{"text": w["text"], "start": round(w["start"] / sp, 3), "end": round(w["end"] / sp, 3)} for w in words_of(g["tokens"], span, len(x) / sr)]
                    with open(g["words"], "w", encoding="utf-8") as f:
                        json.dump(ws, f, ensure_ascii=False)
                    print(f"OK {g['id']} erro={err:.3f} tomada={take + 1}", flush=True)
                except Exception as e:  # noqa: BLE001
                    failed += 1
                    print(f"FAIL {g['id']} {type(e).__name__}: {e}", flush=True)
        pending = nxt
        if not pending:
            break
    return 1 if failed else 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main(sys.argv[1]))
