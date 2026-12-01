// Botão de teste da Config: pede ao Claude 3 títulos para um tema.
import { z } from "zod";
import { runClaude, ClaudeError, ClaudeLimitError } from "@/lib/claude";

const Body = z.object({ topic: z.string().trim().min(2, "Escreva um tema.").max(300) });
const Titles = z.object({ titles: z.array(z.string().trim().min(3)).length(3) });

export async function POST(request: Request) {
  const body = Body.safeParse(await request.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });

  try {
    const r = await runClaude({
      prompt: [
        "Crie exatamente 3 títulos de vídeo longo para YouTube sobre o tema abaixo.",
        "Títulos chamativos, honestos (sem clickbait enganoso), com no máximo 70 caracteres cada,",
        "no mesmo idioma em que o tema foi escrito.",
        "",
        `Tema: ${body.data.topic}`,
      ].join("\n"),
      schema: Titles,
      purpose: "config-test",
    });
    return Response.json({ titles: r.data.titles, durationMs: r.durationMs, attempts: r.attempts, model: r.model });
  } catch (e) {
    if (e instanceof ClaudeLimitError)
      return Response.json({ error: e.message, limited: true, pausedUntil: e.pausedUntil.toISOString() }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: String(e) }, { status: 500 });
  }
}
