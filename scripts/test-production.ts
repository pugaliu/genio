// Teste de produção de ponta a ponta (Fase 5): cria um molde de teste e produz um vídeo de verdade.
// Rode: npm run test:production -- --minutes 2 [--style documentario|keynote|terminal] [--topic "..."] [--job <id>] [--test-music]
//   --job <id>      retoma/reprocessa um job existente em vez de criar outro
//   --test-music    gera uma faixa de teste (tom ambiente) em data/tmp/music e usa só durante o teste
// Gasta um pouco do limite do Claude Pro (pesquisa + roteiro).
import fs from "node:fs";
import path from "node:path";
import { createJob, getJob, getJobLogs, jobDir } from "../lib/jobs";
import { DATA_DIR } from "../lib/paths";
import { ffmpeg, mediaDuration, runProc } from "../lib/proc";
import { getSetting, setSetting, SETTING_KEYS } from "../lib/settings";
import { createTemplate, emptyTemplate, listTemplates, type VisualStyleId } from "../lib/templates";
import { runJob } from "../worker/pipeline";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function makeTestMusic(dir: string) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "teste-ambiente.mp3");
  if (fs.existsSync(file)) return;
  // acorde suave (lá menor) com tremolo — só para testar mixagem e ducking
  await ffmpeg([
    "-f", "lavfi", "-i", "sine=f=220:d=90",
    "-f", "lavfi", "-i", "sine=f=261.63:d=90",
    "-f", "lavfi", "-i", "sine=f=329.63:d=90",
    "-filter_complex", "[0][1][2]amix=inputs=3,tremolo=f=0.5:d=0.4,volume=2,afade=t=in:d=3,afade=t=out:st=86:d=4",
    "-c:a", "libmp3lame", "-b:a", "128k", file,
  ]);
}

async function main() {
  const minutes = Number(arg("minutes") ?? 2);
  const style = arg("style") as VisualStyleId | undefined;
  const topic = arg("topic") ?? "A história do azul ultramarino: o pigmento que valia mais que ouro";
  const existing = arg("job");

  let jobId: number;
  if (existing) {
    jobId = Number(existing);
    const j = getJob(jobId);
    if (!j) throw new Error(`Job ${jobId} não existe.`);
  } else {
    let tpl = listTemplates().find((t) => t.name === "Teste Fase 5");
    if (!tpl) {
      tpl = createTemplate({
        ...emptyTemplate(),
        name: "Teste Fase 5",
        niche: "história da arte e pinturas",
        language: "pt-BR",
        goal: "Contar histórias curiosas por trás de pinturas e materiais artísticos",
        audience: "Curiosos por arte e história, 25–55 anos",
        targetMinutes: 10,
        voiceId: "pt-BR-AntonioNeural",
        voiceRate: "+5%",
        visualStyle: "documentario",
        scriptRules: {
          hook: "Abrir com um fato surpreendente em forma de pergunta.",
          structure: "Gancho, contexto histórico, virada, curiosidades, conclusão.",
          subscribeCta: "Se você curte histórias da arte, se inscreva no canal.",
          subscribeCtaMoment: "após o 1º capítulo",
        },
        productName: "Guia de Cores dos Mestres",
        productUrl: "https://exemplo.com/guia",
        productPitch: "um e-book com as paletas dos grandes mestres",
        productMoment: "no final do vídeo",
        burnSubtitles: true,
      });
    }
    const job = createJob({ templateId: tpl.id, topic, targetMinutes: minutes, visualStyle: style ?? null });
    jobId = job.id;
  }
  console.log(`Job ${jobId} — pasta ${jobDir(jobId)}`);

  const prevMusic = getSetting(SETTING_KEYS.musicDir);
  if (process.argv.includes("--test-music")) {
    const dir = path.join(DATA_DIR, "tmp", "music");
    await makeTestMusic(dir);
    setSetting(SETTING_KEYS.musicDir, dir);
  }
  const t0 = Date.now();
  let outcome;
  try {
    // marca como "queued" (se estava com erro, retoma)
    outcome = await runJob(jobId, new AbortController().signal, (m) => console.log(m));
  } finally {
    if (process.argv.includes("--test-music")) setSetting(SETTING_KEYS.musicDir, prevMusic);
  }
  const job = getJob(jobId)!;
  console.log(`\nResultado: ${outcome} em ${Math.round((Date.now() - t0) / 1000)} s`);
  if (outcome !== "ready") {
    console.log(getJobLogs(jobId).slice(-10).map((l) => `${l.level} ${l.step ?? ""} ${l.message}`).join("\n"));
    process.exit(1);
  }
  const dur = await mediaDuration(job.videoPath!);
  const probe = await runProc("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,codec_name,width,height,r_frame_rate", "-of", "csv=p=0", job.videoPath!]);
  console.log(`Vídeo: ${job.videoPath}\nDuração: ${dur.toFixed(1)} s\nStreams:\n${probe.stdout.trim()}`);
  if (!/video,?.*1920,1080/.test(probe.stdout.replace(/h264,/, "video,")) && !probe.stdout.includes("1920,1080"))
    throw new Error("O vídeo não saiu em 1920x1080.");
  if (!probe.stdout.includes("aac")) throw new Error("O vídeo não tem áudio AAC.");
  console.log("✓ teste de produção passou");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
