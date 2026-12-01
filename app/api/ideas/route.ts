// Aba Ideias: estado (chave, cota, buscas recentes, moldes), caçar ideias e apagar uma busca do cache.
import { connection, type NextRequest } from "next/server";
import { z } from "zod";
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { deleteSearch, getSearch, huntIdeas, listRecentSearches } from "@/lib/ideas";
import { getSetting, setSetting, SETTING_KEYS } from "@/lib/settings";
import { listTemplates } from "@/lib/templates";
import { DAILY_QUOTA, getApiKey, getQuotaUsed, YouTubeApiError } from "@/lib/youtube";

function state() {
  const templates = listTemplates().map((t) => ({ id: t.id, name: t.name }));
  const saved = Number(getSetting(SETTING_KEYS.ideasTemplateId));
  return {
    hasKey: !!getApiKey(),
    quota: { used: getQuotaUsed(), limit: DAILY_QUOTA },
    recent: listRecentSearches(),
    templates,
    templateId: templates.some((t) => t.id === saved) ? saved : (templates[0]?.id ?? null),
  };
}

export async function GET(req: NextRequest) {
  await connection();
  const searchId = Number(req.nextUrl.searchParams.get("searchId"));
  const result = Number.isInteger(searchId) && searchId > 0 ? getSearch(searchId) : null;
  return Response.json({ ...state(), result });
}

const HuntBody = z.object({ text: z.string().trim().min(3, "Escreva o que você quer caçar.").max(500), refresh: z.boolean().optional() });

export async function POST(req: Request) {
  const body = HuntBody.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  try {
    const result = await huntIdeas(body.data.text, { refresh: body.data.refresh });
    return Response.json({ ...state(), result });
  } catch (e) {
    const quota = { used: getQuotaUsed(), limit: DAILY_QUOTA };
    if (e instanceof ClaudeLimitError)
      return Response.json({ error: e.message, limited: true, pausedUntil: e.pausedUntil.toISOString(), quota }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: `Claude: ${e.message}`, quota }, { status: 502 });
    if (e instanceof YouTubeApiError) return Response.json({ error: e.message, reason: e.reason, quota }, { status: e.reason === "noKey" ? 400 : 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e), quota }, { status: 500 });
  }
}

/** Lembra o molde escolhido para "Adicionar à fila". */
export async function PATCH(req: Request) {
  const body = z.object({ templateId: z.number().int().positive() }).safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: "Pedido inválido." }, { status: 400 });
  setSetting(SETTING_KEYS.ideasTemplateId, String(body.data.templateId));
  return Response.json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("searchId"));
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Busca inválida." }, { status: 400 });
  deleteSearch(id);
  return Response.json(state());
}
