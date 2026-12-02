// Vendas (campo manual): registrar uma venda.
import { z } from "zod";
import { addSale } from "@/lib/analytics";

const Body = z.object({
  channelId: z.number().int().positive().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida."),
  quantity: z.number().int().min(1, "Quantidade mínima: 1.").max(100000),
  amount: z.number().min(0, "Valor não pode ser negativo.").max(1e9),
  note: z.string().trim().max(300).nullable().optional(),
});

export async function POST(req: Request) {
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) return Response.json({ error: body.error.issues[0]?.message ?? "Pedido inválido." }, { status: 400 });
  return Response.json({ sale: addSale(body.data) }, { status: 201 });
}
