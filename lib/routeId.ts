/** Lê o [id] numérico de uma rota dinâmica (null se inválido). */
export async function routeId(params: Promise<{ id: string }>): Promise<number | null> {
  const n = Number((await params).id);
  return Number.isInteger(n) && n > 0 ? n : null;
}
