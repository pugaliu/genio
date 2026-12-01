// "Conectar canal": abre um Chrome NORMAL (sem automação) com o perfil do canal no YouTube Studio.
// O DONO faz login (senha e 2FA só ele digita), escolhe o canal certo no Studio e FECHA a janela.
// O Gênio só observa o endereço das abas (porta de depuração local) e guarda o último canal visto.
import { getChannel, profileDir, setConnectState, setConnected } from "../channels";
import { log, pause } from "./browser";
import { fetchChannelName, openPlainChrome } from "./chrome";
import { CHANNEL_ID_IN_URL, STUDIO_URL } from "./selectors";

const MAX_WAIT_MS = 30 * 60_000;

export async function connectChannel(channelId: number): Promise<void> {
  const ch = getChannel(channelId);
  if (!ch) throw new Error(`Canal ${channelId} não existe.`);
  setConnectState(ch.id, "waiting_login", "Abrindo o Chrome… Faça login, escolha o canal certo no Studio e feche a janela.");
  log(`Conectar canal "${ch.name}" (perfil ${ch.slug})`);

  const chrome = await openPlainChrome(profileDir(ch.slug), STUDIO_URL);
  let lastId: string | null = null;
  let lastName: string | null = null;
  let everAnswered = false;
  let misses = 0;
  const started = Date.now();

  while (Date.now() - started < MAX_WAIT_MS) {
    await pause(1000);
    const urls = await chrome.tabUrls();
    if (urls === null) {
      // sem resposta: ou ainda abrindo, ou a janela foi fechada
      if (chrome.exited() && (everAnswered || Date.now() - started > 8000)) break;
      if (everAnswered && ++misses >= 3) break;
      if (!everAnswered && Date.now() - started > 30_000) break;
      continue;
    }
    everAnswered = true;
    misses = 0;
    if (urls.length === 0) break; // todas as abas fechadas
    for (const u of urls) {
      const m = CHANNEL_ID_IN_URL.exec(u);
      if (m && m[1] !== lastId) {
        const id: string = m[1];
        lastId = id;
        lastName = null;
        log(`  canal ativo no Studio: ${id}`);
        setConnectState(ch.id, "waiting_login", `Canal ativo no Studio: ${id}. Se é o canal certo, feche a janela do Chrome.`);
        void fetchChannelName(id).then((name) => {
          if (lastId !== id || !name) return;
          lastName = name;
          setConnectState(ch.id, "waiting_login", `Canal ativo no Studio: “${name}”. Se é o canal certo, feche a janela do Chrome.`);
        });
      }
    }
  }
  if (!chrome.exited()) chrome.proc.kill();

  if (!everAnswered) {
    setConnectState(ch.id, "error", "Não consegui abrir o Chrome com este perfil. Se já existe uma janela do Chrome deste canal aberta, feche-a e tente de novo.");
    log("  Chrome não respondeu (perfil já aberto?)");
    return;
  }
  if (!lastId) {
    setConnectState(ch.id, "error", "A janela foi fechada antes de abrir o YouTube Studio logado. Clique em “Conectar canal” de novo.");
    log("  sem canal (janela fechada antes do login ou tempo esgotado)");
    return;
  }
  if (!lastName) lastName = await fetchChannelName(lastId);
  setConnected(ch.id, lastId, lastName);
  log(`  conectado: ${lastName ?? "?"} (${lastId})`);
}
