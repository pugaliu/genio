// Estado das tarefas do navegador para a interface + limpeza de tarefas que morreram no meio.
import { getDb } from "../db";
import { getStudioTask, type StudioTask } from "./runner";
import { failOrphanUploads } from "./uploads";
import { failOrphanKits } from "../channelKit";
import { reconcilePinComments } from "../pinComment";

/** Se nenhum processo do navegador está vivo, nada pode estar "rodando": corrige o que ficou pendurado. */
export function reconcileStudio(): StudioTask | null {
  const task = getStudioTask();
  if (task) return task;
  failOrphanUploads("O processo do upload parou no meio (PC reiniciou ou erro inesperado). Confira no YouTube Studio e envie de novo se precisar.");
  reconcilePinComments();
  failOrphanKits("O processo do navegador parou no meio (PC reiniciou ou erro inesperado). Confira no YouTube Studio o que entrou e aplique de novo.");
  getDb()
    .prepare("UPDATE channels SET connect_status = 'error', connect_message = 'A janela do Chrome fechou antes de terminar. Clique em “Conectar canal” de novo.' WHERE connect_status = 'waiting_login'")
    .run();
  return null;
}
