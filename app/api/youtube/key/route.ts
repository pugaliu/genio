// Chave da YouTube Data API v3 (Config): ver se existe, testar + salvar, remover.
import { connection } from "next/server";
import { z } from "zod";
import { setSetting, SETTING_KEYS } from "@/lib/settings";
import { DAILY_QUOTA, getApiKey, getQuotaUsed, testApiKey, YouTubeApiError } from "@/lib/youtube";

function state() {
  const key = getApiKey();
  return {
    hasKey: !!key,
    masked: key ? `${key.slice(0, 6)}…${key.slice(-4)}` : null,
    quota: { used: getQuotaUsed(), limit: DAILY_QUOTA },
  };
}

export async function GET() {
  await connection();
  return Response.json(state());
}

/** Body { key } testa e salva uma chave nova; body {} só testa a chave salva. */
export async function POST(req: Request) {
  const body = z.object({ key: z.string().trim().min(20, "Essa chave parece curta demais.").max(200).optional() }).safeParse(await req.json().catch(() => ({})));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  const key = body.data.key ?? getApiKey();
  if (!key) return Response.json({ error: "Cole a chave primeiro." }, { status: 400 });
  if (/\s/.test(key)) return Response.json({ error: "A chave não pode ter espaços. Copie de novo pelo botão de copiar do Google Cloud." }, { status: 400 });
  try {
    await testApiKey(key);
  } catch (e) {
    const msg = e instanceof YouTubeApiError ? e.message : String(e);
    return Response.json({ ...state(), error: msg }, { status: 400 });
  }
  if (body.data.key) setSetting(SETTING_KEYS.youtubeKey, key);
  return Response.json({ ...state(), ok: true });
}

export async function DELETE() {
  setSetting(SETTING_KEYS.youtubeKey, null);
  return Response.json(state());
}
