// O molde "aprende" a editar: cada vídeo pronto pode ser avaliado (👍/👎 + comentário). O Claude junta as
// avaliações com as regras que o molde já tinha e devolve uma lista curta de regras de edição — que entram
// em todo roteiro seguinte desse molde (seção "Estilo de edição deste molde").
import { z } from "zod";
import { runClaude } from "./claude";
import { getDb } from "./db";
import { getJob } from "./jobs";
import { getTemplate, updateTemplate } from "./templates";

export type Feedback = { id: number; jobId: number | null; jobTitle: string | null; rating: 1 | -1; comment: string | null; applied: boolean; createdAt: string };

export function listFeedback(templateId: number, limit = 30): Feedback[] {
  return (
    getDb()
      .prepare(
        `SELECT f.id, f.job_id AS jobId, j.title AS jobTitle, f.rating, f.comment, f.applied, f.created_at AS createdAt
           FROM template_feedback f LEFT JOIN jobs j ON j.id = f.job_id
          WHERE f.template_id = ? ORDER BY f.id DESC LIMIT ?`,
      )
      .all(templateId, limit) as (Omit<Feedback, "applied"> & { applied: number })[]
  ).map((f) => ({ ...f, applied: !!f.applied }));
}

export function addFeedback(jobId: number, rating: 1 | -1, comment: string | null): { templateId: number; feedbackId: number } {
  const job = getJob(jobId);
  if (!job) throw new Error("Vídeo não encontrado.");
  if (!job.templateId) throw new Error("Esse vídeo não tem molde (foi apagado).");
  const r = getDb()
    .prepare("INSERT INTO template_feedback (template_id, job_id, rating, comment) VALUES (?, ?, ?, ?)")
    .run(job.templateId, jobId, rating, comment?.trim() || null);
  return { templateId: job.templateId, feedbackId: Number(r.lastInsertRowid) };
}

const Learned = z.object({
  learned: z.array(z.string().trim().min(3).max(300)).max(12),
  changes: z.string().trim().max(600),
});

/** Atualiza as regras aprendidas do molde com as avaliações ainda não aplicadas. */
export async function learnFromFeedback(templateId: number): Promise<{ learned: string[]; changes: string } | null> {
  const t = getTemplate(templateId);
  if (!t) throw new Error("Molde não encontrado.");
  const pending = getDb()
    .prepare(
      `SELECT f.id, f.rating, f.comment, j.title FROM template_feedback f LEFT JOIN jobs j ON j.id = f.job_id
        WHERE f.template_id = ? AND f.applied = 0 ORDER BY f.id`,
    )
    .all(templateId) as { id: number; rating: number; comment: string | null; title: string | null }[];
  if (!pending.length) return null;

  const e = t.editStyle;
  const prompt = [
    "Você cuida do ESTILO DE EDIÇÃO de um molde de canal do YouTube produzido automaticamente (roteiro → voz → cenas animadas/fotos).",
    "Atualize a lista de regras de edição aprendidas a partir das novas avaliações do dono.",
    "",
    `Molde: ${t.name} · nicho: ${t.niche || "-"} · estilo visual: ${t.visualStyle} · ritmo: ${e.pace} de 5 · transição: ${e.transition} · zoom: ${e.zoom} · texto na tela: ${e.textMix}`,
    e.rules ? `Regras escritas pelo dono (não repita): ${e.rules}` : "",
    "",
    "## Regras aprendidas até agora",
    ...(e.learned.length ? e.learned.map((l) => `- ${l}`) : ["(nenhuma)"]),
    "",
    "## Novas avaliações",
    ...pending.map((p) => `- ${p.rating > 0 ? "👍 gostou" : "👎 não gostou"} de “${p.title ?? "vídeo"}”${p.comment ? `: ${p.comment}` : " (sem comentário)"}`),
    "",
    "## Como responder",
    "- learned: a lista COMPLETA e atualizada (no máximo 12), em português, cada regra curta, concreta e aplicável ao próximo roteiro/edição",
    "  (ex.: 'Abrir com a cena de maior ação, não com o personagem dormindo', 'Usar no máximo 1 fala em balão a cada 3 cenas').",
    "- Junte regras parecidas, remova as que as novas avaliações contradizem, mantenha o que continua valendo.",
    "- Um 👍 sem comentário reforça o que já existe; não invente regra nova só por ele.",
    "- changes: 1–2 frases dizendo o que mudou na lista.",
  ]
    .filter((l) => l !== "")
    .join("\n");

  const r = await runClaude({ prompt, schema: Learned, purpose: "edit-learning", timeoutMs: 4 * 60_000 });
  const { id: _id, createdAt: _c, updatedAt: _u, ...input } = t;
  void _id;
  void _c;
  void _u;
  updateTemplate(templateId, { ...input, editStyle: { ...e, learned: r.data.learned } });
  getDb()
    .prepare(`UPDATE template_feedback SET applied = 1 WHERE id IN (${pending.map(() => "?").join(",")})`)
    .run(...pending.map((p) => p.id));
  return r.data;
}
