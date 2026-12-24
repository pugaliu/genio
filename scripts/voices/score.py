# Nota das candidatas (scripts/voices/design.py): erro de palavras, sotaque (fonemas), tom, clareza e distância entre vozes.
# Uso: python scripts/voices/score.py <pasta> <modelos> <saida.json>   (retoma: não mede de novo o que já está na saída)
import json, os, sys, glob, re
import numpy as np, soundfile as sf
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
from check import wer, Phones, accent, add_dlls
sys.stdout.reconfigure(encoding="utf-8")
folder, models, out = sys.argv[1:4]
cat = {v["id"]: v for v in json.load(open(os.path.join(here, "..", "..", "assets", "voices", "catalog.json"), encoding="utf-8"))}
done = json.load(open(out, encoding="utf-8")) if os.path.exists(out) else {}
add_dlls()
import torchaudio, torch
from faster_whisper import WhisperModel
W = WhisperModel(os.path.join(models, "faster-whisper-large-v3-turbo"), device="cuda", compute_type="int8_float16"); P = Phones()
def pitch(y):
    f = torchaudio.functional.detect_pitch_frequency(torch.from_numpy(y)[None], 16000, freq_low=60, freq_high=400)[0].numpy()
    n = len(f); e = np.array([np.sqrt((c ** 2).mean()) for c in np.array_split(y, n)]); f = f[e > e.max() * 0.15]
    return float(np.median(f)), float(np.std(12 * np.log2(f / np.median(f))))
for p in sorted(glob.glob(os.path.join(folder, "*.wav"))):
    k = os.path.basename(p)[:-4]; vid = k.rsplit("-", 1)[0]
    if k in done or vid not in cat: continue
    x, sr = sf.read(p, dtype="float32"); x = x if x.ndim == 1 else x.mean(1)
    y = torchaudio.functional.resample(torch.from_numpy(x), sr, 16000).numpy()
    ref = cat[vid]["refText"]; segs, info = W.transcribe(y, beam_size=3)
    txt = " ".join(s.text.strip() for s in segs); ph = P(y); f0, var = pitch(y)
    e = np.sqrt((x[: len(x) // 480 * 480].reshape(-1, 480) ** 2).mean(1)) + 1e-7
    done[k] = {"wer": round(wer(ref, txt), 3), "lang": info.language, "lp": round(info.language_probability, 2), **accent(ph), "f0": round(f0), "var": round(var, 1),
               "sec": round(len(x) / sr, 1), "cps": round(len(re.sub(r"\W", "", ref)) / (len(x) / sr), 1), "snr": round(20 * np.log10(np.percentile(e, 90) / np.percentile(e, 5))), "peak": round(float(abs(x).max()), 2), "txt": txt, "ph": " ".join(ph)}
    d = done[k]; print(k.ljust(11), *[f"{a}={d[a]}" for a in ("wer", "lang", "palatal", "sh_final", "f0", "var", "sec", "cps", "snr", "peak")], "" if d["wer"] == 0 else "| " + txt, flush=True)
    json.dump(done, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
