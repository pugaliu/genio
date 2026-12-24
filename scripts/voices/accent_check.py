# Mede a prova de sotaque (accent.py): quantos dos 15 "ti/di/te/de" saíram à brasileira e erro de palavras.
# Os arquivos controle_* são vozes prontas do Brasil e de Portugal, para saber se a medida presta.
# Uso: python scripts/voices/accent_check.py <pasta> <modelos> <saida.json>
import glob, json, os, sys
import soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from check import wer, Accent, add_dlls
from accent_text import TEXT
sys.stdout.reconfigure(encoding="utf-8")
folder, models, out = sys.argv[1:4]
add_dlls()
import torch, torchaudio
from faster_whisper import WhisperModel
W = WhisperModel(os.path.join(models, "faster-whisper-large-v3-turbo"), device="cuda", compute_type="int8_float16"); A = Accent(cuda=False); res = {}
for p in sorted(glob.glob(os.path.join(folder, "*.wav"))):
    x, sr = sf.read(p, dtype="float32"); x = x if x.ndim == 1 else x.mean(1)
    y = torchaudio.functional.resample(torch.from_numpy(x), sr, 16000).numpy()
    txt = " ".join(s.text.strip() for s in W.transcribe(y, language="pt", beam_size=3)[0]); k = os.path.basename(p)[:-4]
    res[k] = {"br": A(y, TEXT)[0], "wer": round(wer(TEXT, txt), 3), "sec": round(len(x) / sr, 1), "txt": txt}
    r = res[k]; print(k.ljust(32), f"br={r['br']}/15 erro={r['wer']} {r['sec']}s", "" if not r["wer"] else "| " + txt, flush=True)
json.dump(res, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
