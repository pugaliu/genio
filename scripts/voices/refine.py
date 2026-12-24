# REFINA a referência: o narrador (Base) repete a frase da própria voz 4 vezes; a tomada mais brasileira vira a nova referência.
# Uso: python scripts/voices/refine.py <modelos> <pasta> <saida> <id-semente>...   → <saida>/<id>-<semente>r.wav (r = refinada)
import json, os, sys, time
import soundfile as sf, torch, torchaudio
from qwen_tts import Qwen3TTSModel
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
from check import Accent
sys.stdout.reconfigure(encoding="utf-8")
cat = {v["id"]: v for v in json.load(open(os.path.join(here, "..", "..", "assets", "voices", "catalog.json"), encoding="utf-8"))}
models, src, out, keys = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
os.makedirs(out, exist_ok=True)
m = Qwen3TTSModel.from_pretrained(os.path.join(models, "Qwen3-TTS-12Hz-1.7B-Base"), device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa"); A = Accent(cuda=False)
for k in keys:
    v = cat[k.rsplit("-", 1)[0]]; t = time.time(); torch.manual_seed(31)
    p = m.create_voice_clone_prompt(ref_audio=os.path.join(src, k + ".wav"), ref_text=v["refText"])[0]
    w, sr = m.generate_voice_clone(text=[v["refText"]] * 4, language=["Portuguese"] * 4, voice_clone_prompt=[p] * 4, max_new_tokens=260)
    s = [A(torchaudio.functional.resample(torch.from_numpy(x).float(), sr, 16000).numpy(), v["refText"]) for x in w]
    b = max(range(4), key=lambda i: s[i][0]); sf.write(os.path.join(out, k + "r.wav"), w[b], sr)
    print(k, [f"{a}/{n}" for a, n in s], round(time.time() - t), "s", flush=True)
