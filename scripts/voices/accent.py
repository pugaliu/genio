# Prova de sotaque: o NARRADOR (Base) lê uma frase cheia de "ti/di/te/de" com cada voz candidata; o reconhecedor de fonemas conta
# quantos saíram à brasileira (tʃ/dʒ). Uso: python scripts/voices/accent.py <modelos> <candidatas> <saida> [ids-semente...]
import glob, json, os, sys, time
import soundfile as sf, torch
from qwen_tts import Qwen3TTSModel
here = os.path.dirname(os.path.abspath(__file__))
cat = {v["id"]: v for v in json.load(open(os.path.join(here, "..", "..", "assets", "voices", "catalog.json"), encoding="utf-8"))}
sys.path.insert(0, here)
from accent_text import TEXT
models, src, out, keys = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
os.makedirs(out, exist_ok=True)
keys = keys or sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(src, "*-1.wav")))
keys = [k for k in keys if not os.path.exists(os.path.join(out, k + ".wav"))]
m = Qwen3TTSModel.from_pretrained(os.path.join(models, "Qwen3-TTS-12Hz-1.7B-Base"), device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa")
for a in range(0, len(keys), 4):
    g = keys[a : a + 4]; t = time.time(); torch.manual_seed(5 + a)
    pr = [m.create_voice_clone_prompt(ref_audio=os.path.join(src, k + ".wav"), ref_text=cat[k.rsplit("-", 1)[0]]["refText"])[0] for k in g]
    w, sr = m.generate_voice_clone(text=[TEXT] * len(g), language=["Portuguese"] * len(g), voice_clone_prompt=pr, max_new_tokens=330)
    for k, x in zip(g, w): sf.write(os.path.join(out, k + ".wav"), x, sr)
    print(g, round(time.time() - t, 1), "s", flush=True)
