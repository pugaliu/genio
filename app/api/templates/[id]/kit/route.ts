// Kit do canal (Fase 15): ler, montar com o Claude, editar, trocar a foto de fundo, aprovar e aplicar no Studio.
// POST { action: "generate", hint? } | { action: "save", spec } | { action: "photo", index } | { action: "photo-upload", image }
//      | { action: "photo-remove" } | { action: "approve" } | { action: "apply" }
import { connection } from "next/server";
import { z } from "zod";
import {
  applyBlocker,
  approveKit,
  ChannelKitSpecSchema,
  generateKit,
  getKit,
  pickPhoto,
  removePhoto,
  renderKitFiles,
  saveKitSpec,
  setCustomPhoto,
  setKitApply,
} from "@/lib/channelKit";
import { getChannel } from "@/lib/channels";
import { ClaudeError, ClaudeLimitError } from "@/lib/claude";
import { routeId } from "@/lib/routeId";
import { busyMessage, startStudioTask } from "@/lib/studio/runner";
import { reconcileStudio } from "@/lib/studio/state";
import { getTemplate } from "@/lib/templates";

export const maxDuration = 600;
type Ctx = { params: Promise<{ id: string }> };

function view(id: number) {
  const t = getTemplate(id)!;
  const ch = t.channelId ? getChannel(t.channelId) : null;
  const task = reconcileStudio();
  return {
    kit: getKit(id),
    template: { id: t.id, name: t.name, language: t.language, productUrl: t.productUrl },
    channel: ch ? { id: ch.id, name: ch.name, ytChannelId: ch.ytChannelId, ytChannelName: ch.ytChannelName, review: ch.reviewBeforeSchedule } : null,
    blocker: applyBlocker(id),
    busy: task ? (task.kind === "kit" && task.targetId === id ? null : busyMessage(task)) : null,
  };
}

export async function GET(_req: Request, { params }: Ctx) {
  await connection();
  const id = await routeId(params);
  if (!id || !getTemplate(id)) return Response.json({ error: "Molde não encontrado." }, { status: 404 });
  return Response.json(view(id));
}

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("generate"), hint: z.string().trim().max(1500).default("") }),
  z.object({ action: z.literal("save"), spec: ChannelKitSpecSchema }),
  z.object({ action: z.literal("photo"), index: z.number().int().min(0).max(100) }),
  z.object({
    action: z.literal("photo-upload"),
    image: z.string().regex(/^data:image\/(png|jpe?g|webp);base64,/, "Envie uma imagem PNG, JPG ou WEBP.").max(30_000_000, "Imagem grande demais."),
  }),
  z.object({ action: z.literal("photo-remove") }),
  z.object({ action: z.literal("approve") }),
  z.object({ action: z.literal("apply") }),
]);

export async function POST(req: Request, { params }: Ctx) {
  const id = await routeId(params);
  if (!id || !getTemplate(id)) return Response.json({ error: "Molde não encontrado." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return Response.json({ error: i ? `${i.message}${i.path.length ? ` (${i.path.join(".")})` : ""}` : "Pedido inválido." }, { status: 400 });
  }
  const b = parsed.data;
  const needsKit = () => {
    if (!getKit(id)) throw new Error("Monte o kit primeiro (botão “Montar canal”).");
  };
  try {
    let extra: Record<string, unknown> = {};
    switch (b.action) {
      case "generate":
        await generateKit(id, { hint: b.hint || undefined });
        await renderKitFiles(id);
        break;
      case "save":
        needsKit();
        saveKitSpec(id, b.spec);
        await renderKitFiles(id);
        break;
      case "photo":
        needsKit();
        extra = { photo: await pickPhoto(id, b.index) };
        saveKitSpec(id, { ...getKit(id)!.spec, banner: { ...getKit(id)!.spec.banner, photo: true } });
        await renderKitFiles(id);
        break;
      case "photo-upload": {
        needsKit();
        const m = /^data:image\/(png|jpe?g|webp);base64,([\s\S]+)$/.exec(b.image)!;
        await setCustomPhoto(id, Buffer.from(m[2], "base64"), `foto.${m[1] === "jpeg" ? "jpg" : m[1]}`);
        saveKitSpec(id, { ...getKit(id)!.spec, banner: { ...getKit(id)!.spec.banner, photo: true } });
        await renderKitFiles(id);
        break;
      }
      case "photo-remove":
        needsKit();
        removePhoto(id);
        saveKitSpec(id, getKit(id)!.spec);
        await renderKitFiles(id);
        break;
      case "approve":
        approveKit(id);
        break;
      case "apply": {
        reconcileStudio();
        const blocker = applyBlocker(id);
        if (blocker) return Response.json({ error: blocker }, { status: 409 });
        const r = startStudioTask("kit", id);
        if (!r.ok) return Response.json({ error: r.error }, { status: 409 });
        setKitApply(id, { status: "running", message: "Abrindo o Chrome do canal…" });
        break;
      }
    }
    return Response.json({ ...view(id), ...extra });
  } catch (e) {
    if (e instanceof ClaudeLimitError) return Response.json({ error: e.message, limited: true, pausedUntil: e.pausedUntil.toISOString() }, { status: 429 });
    if (e instanceof ClaudeError) return Response.json({ error: e.message }, { status: 502 });
    return Response.json({ error: e instanceof Error ? e.message : String(e), ...(getTemplate(id) ? view(id) : {}) }, { status: 400 });
  }
}
