# Tamanho aparente do trato vocal (cm) pelos formantes: homens ≈ 16,5–18, mulheres ≈ 14–16. Pega voz "masculina" que saiu feminina.
# Uso: python scripts/voices/tract.py <wav>...
import os, sys
import numpy as np, soundfile as sf, torch, torchaudio
def tract(p):
    x, sr = sf.read(p, dtype="float32"); x = x if x.ndim == 1 else x.mean(1)
    y = torchaudio.functional.resample(torch.from_numpy(x), sr, 11000).numpy(); y = np.append(y[0], y[1:] - 0.97 * y[:-1])
    n, L = 330, []; e = np.array([np.sum(y[i:i + n] ** 2) for i in range(0, len(y) - n, 165)]); th = np.percentile(e, 60)
    for j, i in enumerate(range(0, len(y) - n, 165)):
        if e[j] < th: continue
        w = y[i:i + n] * np.hamming(n); r = np.correlate(w, w, "full")[n - 1:n + 12]
        R = np.array([[r[abs(a - b)] for b in range(12)] for a in range(12)]) + np.eye(12) * r[0] * 1e-6
        z = np.roots(np.r_[1, -np.linalg.solve(R, r[1:13])]); z = z[z.imag > 0]
        f = np.angle(z) * 11000 / 2 / np.pi; b = -np.log(abs(z)) * 11000 / np.pi; f = np.sort(f[(f > 200) & (b < 400)])
        if len(f) >= 4: L.append(np.mean([(2 * k + 1) * 35000 / 4 / f[k] for k in range(1, 4)]))
    return float(np.median(L))
for p in sys.argv[1:]: print(os.path.basename(p)[:-4].ljust(34), round(tract(p), 1), flush=True)
