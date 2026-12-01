// Teste dos estilos visuais sem gastar o limite do Claude: copia um job pronto (pesquisa, roteiro, voz e imagens)
// para novos jobs, um por estilo, e deixa só o render na fila (o worker renderiza).
// Rode: npm run test:styles -- --from <id> [--styles keynote,terminal]
import fs from "node:fs";
import path from "node:path";
import { createJob, getJob, jobDir, updateJob } from "../lib/jobs";
import type { VisualStyleId } from "../lib/templates";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const KEEP = ["research.json", "scenes.json", "script-parts", "audio", "narration.wav", "subtitles.json", "subtitles.srt", "timeline.json", "images", "visuals.json", "credits.json"];

const from = Number(arg("from"));
const src = getJob(from);
if (!src || !src.templateId) throw new Error(`Job ${from} não existe.`);
const styles = (arg("styles") ?? "keynote,terminal").split(",") as VisualStyleId[];
for (const style of styles) {
  const job = createJob({ templateId: src.templateId, topic: src.topic ?? "teste", targetMinutes: src.targetMinutes ?? undefined, visualStyle: style });
  // segura o job enquanto copia (o worker só pega "queued")
  updateJob(job.id, { status: "error" });
  const dir = jobDir(job.id);
  fs.mkdirSync(dir, { recursive: true });
  for (const f of KEEP) {
    const p = path.join(jobDir(from), f);
    if (fs.existsSync(p)) fs.cpSync(p, path.join(dir, f), { recursive: true });
  }
  updateJob(job.id, { status: "queued", steps_done: ["research", "script", "voice", "visuals"], title: src.title });
  console.log(`Job ${job.id}: estilo ${style}, só falta o render.`);
}
