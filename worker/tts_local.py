# Voz LOCAL (sem internet, grátis): Kokoro (kokoro-onnx) ou Piper. Um WAV por cena.
# Uso: python worker/tts_local.py <tarefas.json>
# tarefas.json = {"engine": "kokoro"|"piper", "voice": "pm_alex" | "pt_BR-faber-medium", "rate": "+0%",
#                 "models": "<pasta data/models>", "items": [{"id": "s001", "text": "...", "audio": "...wav", "words": "...json", "rate": "+5%"}]}
# "rate" por cena (opcional) = ritmo do trecho; os motores locais não mudam tom/volume.
# Pula cenas que já têm áudio + palavras (retomada). Imprime "OK <id>" ou "FAIL <id> <erro>" por cena.
# Os motores locais não dão o tempo de cada palavra: o Gênio distribui as legendas pelo tamanho do texto.
import json
import os
import sys
import wave

KOKORO_LANG = {"a": "en-us", "b": "en-gb", "e": "es", "f": "fr-fr", "h": "hi", "i": "it", "j": "ja", "p": "pt-br", "z": "cmn"}


def speed_of(rate):
    try:
        pct = int(str(rate).replace("%", "") or 0)
    except ValueError:
        pct = 0
    return max(0.5, min(2.0, 1 + pct / 100))


def done(item):
    return os.path.exists(item["audio"]) and os.path.getsize(item["audio"]) > 0 and os.path.exists(item["words"])


def make_kokoro(models, voice, speed):
    from kokoro_onnx import Kokoro
    import soundfile as sf

    k = Kokoro(os.path.join(models, "kokoro", "kokoro-v1.0.onnx"), os.path.join(models, "kokoro", "voices-v1.0.bin"))
    lang = KOKORO_LANG.get(voice[:1], "en-us")

    def synth(text, out, item_speed=None):
        samples, sr = k.create(text, voice=voice, speed=item_speed or speed, lang=lang)
        sf.write(out, samples, sr, format="WAV", subtype="PCM_16")

    return synth


def make_piper(models, voice, speed):
    from piper import PiperVoice, SynthesisConfig

    v = PiperVoice.load(os.path.join(models, "piper", voice + ".onnx"))
    cfg = SynthesisConfig(length_scale=1 / speed)

    def synth(text, out, item_speed=None):
        c = SynthesisConfig(length_scale=1 / item_speed) if item_speed and item_speed != speed else cfg
        with wave.open(out, "wb") as wf:
            v.synthesize_wav(text, wf, syn_config=c)

    return synth


def main(path):
    with open(path, encoding="utf-8") as f:
        task = json.load(f)
    items = task["items"]
    for it in items:
        if done(it):
            print(f"OK {it['id']} (já existia)", flush=True)
    todo = [it for it in items if not done(it)]
    if not todo:
        sys.exit(0)
    speed = speed_of(task.get("rate", "+0%"))
    maker = make_kokoro if task["engine"] == "kokoro" else make_piper
    synth = maker(task["models"], task["voice"], speed)
    failed = 0
    for it in todo:
        tmp = it["audio"] + ".part.wav"
        try:
            synth(it["text"], tmp, speed_of(it["rate"]) if it.get("rate") else None)
            if os.path.getsize(tmp) < 1000:
                raise RuntimeError("áudio vazio")
            os.replace(tmp, it["audio"])
            with open(it["words"], "w", encoding="utf-8") as f:
                json.dump([], f)
            print(f"OK {it['id']}", flush=True)
        except Exception as e:  # noqa: BLE001
            failed += 1
            try:
                os.remove(tmp)
            except OSError:
                pass
            print(f"FAIL {it['id']} {type(e).__name__}: {e}", flush=True)
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main(sys.argv[1])
