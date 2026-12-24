// Botão "Excluir vídeo" da Produção e do Upload: confirma, exclui de vez e mostra o motivo se não der.
export async function deleteVideo(jobId: number, title: string | null, setBusy: (b: boolean) => void, onDone: () => void) {
  if (!confirm(`Excluir “${title ?? `vídeo #${jobId}`}”?\n\nO vídeo, a capa e os textos saem do Gênio e do computador. Não dá para desfazer.`)) return;
  setBusy(true);
  try {
    const r = await fetch(`/api/jobs/${jobId}`, { method: "DELETE" });
    if (!r.ok && r.status !== 404) alert((await r.json().catch(() => null))?.error ?? "Não consegui excluir o vídeo.");
  } catch {
    alert("Não consegui falar com o Gênio. Tente de novo.");
  } finally {
    setBusy(false);
    onDone();
  }
}
