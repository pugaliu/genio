# Grava as vozes escolhidas em assets/voices/<id>.wav: sem silêncio nas pontas, volume igual entre elas, 24 kHz.
# Uso: python scripts/voices/pick.py <candidatas> <id-semente> [<id-semente>...]
import json, os, sys
import numpy as np, soundfile as sf
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.join(here, "..", "..")
sys.path.insert(0, os.path.join(root, "worker"))
from tts_studio import trim
dst = os.path.join(root, "assets", "voices"); src = sys.argv[1]
ids = {v["id"] for v in json.load(open(os.path.join(dst, "catalog.json"), encoding="utf-8"))}
for key in sys.argv[2:]:
    vid = key.rsplit("-", 1)[0]; assert vid in ids, vid
    x, sr = sf.read(os.path.join(src, key + ".wav"), dtype="float32"); x = trim(x, sr, 0.08)
    e = np.sqrt((x[: len(x) // 480 * 480].reshape(-1, 480) ** 2).mean(1)); loud = np.sqrt((e[e > e.max() * 0.1] ** 2).mean())
    g = min(10 ** (-20 / 20) / loud, 0.89 / abs(x).max())
    sf.write(os.path.join(dst, vid + ".wav"), x * g, sr, subtype="PCM_16"); print(key, f"{len(x)/sr:.1f}s ganho {20*np.log10(g):+.1f} dB")
