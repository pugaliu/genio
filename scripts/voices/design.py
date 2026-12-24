# CRIA as vozes do Estúdio a partir das descrições (assets/voices/catalog.json) com o Qwen3-TTS VoiceDesign.
# Nenhuma voz é clone de alguém: cada uma nasce de um texto. O modelo tende ao sotaque de Portugal nas vozes graves e formais,
# então cada tomada é medida na hora e a voz sai da fila quando tem tomadas brasileiras suficientes.
# Uso: python scripts/voices/design.py <modelo> <saida> <sementes> <quantas boas por voz> [ids...]
import json, os, sys, time
import soundfile as sf, torch, torchaudio
from qwen_tts import Qwen3TTSModel
here = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, here)
from check import Accent
sys.stdout.reconfigure(encoding="utf-8")
cat = json.load(open(os.path.join(here, "..", "..", "assets", "voices", "catalog.json"), encoding="utf-8"))
model, out, seeds, want, ids = sys.argv[1], sys.argv[2], [int(x) for x in sys.argv[3].split(",")], int(sys.argv[4]), sys.argv[5:]
os.makedirs(out, exist_ok=True)
log = os.path.join(out, "sotaque.json"); notes = json.load(open(log, encoding="utf-8")) if os.path.exists(log) else {}
m = Qwen3TTSModel.from_pretrained(model, device_map="cuda:0", dtype=torch.bfloat16, attn_implementation="sdpa"); A = Accent(cuda=False)
good = lambda v: sum(n["br"] >= 0.55 for k, n in notes.items() if k.rsplit("-", 1)[0] == v["id"])
for s in seeds:
    todo = [v for v in cat if (not ids or v["id"] in ids) and good(v) < want and f"{v['id']}-{s}" not in notes]
    for a in range(0, len(todo), 4):
        g = todo[a : a + 4]; torch.manual_seed(s * 100 + a); t = time.time()
        w, sr = m.generate_voice_design(text=[v["refText"] for v in g], language=["Portuguese"] * len(g), instruct=[v["design"] for v in g], max_new_tokens=260)
        for v, x in zip(g, w):
            k = f"{v['id']}-{s}"; sf.write(os.path.join(out, k + ".wav"), x, sr)
            n, tot = A(torchaudio.functional.resample(torch.from_numpy(x).float(), sr, 16000).numpy(), v["refText"])
            notes[k] = {"br": round(n / tot, 2), "refText": v["refText"]}; print(k, f"{n}/{tot}", flush=True)
        json.dump(notes, open(log, "w", encoding="utf-8"), ensure_ascii=False, indent=1); print("lote", round(time.time() - t), "s", flush=True)
