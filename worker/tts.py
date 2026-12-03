# Gera a narração com edge-tts (grátis): um MP3 por cena + tempos de cada palavra (para as legendas).
# Uso: python worker/tts.py <tarefas.json>
# tarefas.json = {"voice": "pt-BR-AntonioNeural", "rate": "+0%", "items": [{"id": "s001", "text": "...", "mp3": "...", "words": "...",
#                 "rate": "+5%", "pitch": "+2Hz", "volume": "+5%"}]}   (rate/pitch/volume por cena = ritmo do trecho; opcionais)
# Pula cenas que já têm MP3 + palavras (retomada). Imprime "OK <id>" ou "FAIL <id> <erro>" por cena.
import asyncio
import json
import os
import sys

import edge_tts

CONCURRENCY = 4
RETRIES = 4


async def synth(item, voice, rate):
    rate = item.get("rate") or rate
    extra = {k: item[k] for k in ("pitch", "volume") if item.get(k) and item[k] not in ("+0Hz", "+0%")}
    tmp = item["mp3"] + ".part"
    last_err = None
    for attempt in range(1, RETRIES + 1):
        try:
            com = edge_tts.Communicate(item["text"], voice, rate=rate, boundary="WordBoundary", **extra)
            words = []
            with open(tmp, "wb") as f:
                async for chunk in com.stream():
                    if chunk["type"] == "audio":
                        f.write(chunk["data"])
                    elif chunk["type"] == "WordBoundary":
                        # offset/duration vêm em unidades de 100 ns
                        words.append(
                            {
                                "text": chunk["text"],
                                "start": chunk["offset"] / 1e7,
                                "end": (chunk["offset"] + chunk["duration"]) / 1e7,
                            }
                        )
            if os.path.getsize(tmp) == 0:
                raise RuntimeError("áudio vazio")
            os.replace(tmp, item["mp3"])
            with open(item["words"], "w", encoding="utf-8") as f:
                json.dump(words, f, ensure_ascii=False)
            return None
        except Exception as e:  # noqa: BLE001
            last_err = f"{type(e).__name__}: {e}"
            await asyncio.sleep(2 * attempt)
    try:
        os.remove(tmp)
    except OSError:
        pass
    return last_err


async def main(path):
    with open(path, encoding="utf-8") as f:
        task = json.load(f)
    sem = asyncio.Semaphore(CONCURRENCY)
    failed = 0

    async def run(item):
        nonlocal failed
        if os.path.exists(item["mp3"]) and os.path.getsize(item["mp3"]) > 0 and os.path.exists(item["words"]):
            print(f"OK {item['id']} (já existia)", flush=True)
            return
        async with sem:
            err = await synth(item, task["voice"], task["rate"])
        if err:
            failed += 1
            print(f"FAIL {item['id']} {err}", flush=True)
        else:
            print(f"OK {item['id']}", flush=True)

    await asyncio.gather(*(run(i) for i in task["items"]))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    asyncio.run(main(sys.argv[1]))
