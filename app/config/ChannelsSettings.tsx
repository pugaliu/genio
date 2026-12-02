"use client";

import { useCallback, useEffect, useState } from "react";
import type { Channel } from "@/lib/channels";
import type { StudioTask } from "@/lib/studio/runner";

const input = "rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm dark:border-zinc-700 dark:bg-zinc-900";
const btn = "rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";
const btnGhost = "rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700";

async function send(url: string, method: string, body?: unknown) {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error ?? `Erro ${r.status}`);
  return data;
}

export function ChannelsSettings() {
  const [channels, setChannels] = useState<Channel[] | null>(null);
  const [task, setTask] = useState<StudioTask | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch("/api/channels", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { channels: Channel[]; task: StudioTask | null }) => {
        setChannels(d.channels);
        setTask(d.task);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [load]);

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    setErr(null);
    try {
      await fn();
      load();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  if (!channels) return null;

  return (
    <section className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">Canais do YouTube</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Cada canal tem um perfil próprio do Google Chrome. Em “Conectar canal” o Gênio abre o Chrome no YouTube Studio:
        <strong> você</strong> faz o login (senha e verificação em 2 etapas só você digita), escolhe o canal certo e <strong>fecha a janela</strong>. O Gênio nunca guarda senha.
      </p>

      {channels.length > 0 && (
        <ul className="mt-4 divide-y divide-zinc-200 rounded-md border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {channels.map((c) => {
            const connecting = c.connectStatus === "waiting_login" && task?.kind === "connect" && task.targetId === c.id;
            return (
              <li key={c.id} className="flex flex-wrap items-center gap-3 p-3 text-sm">
                <div className="min-w-56 flex-1">
                  <p className="font-medium">{c.name}</p>
                  <p className="text-xs text-zinc-500">
                    {c.ytChannelId ? (
                      <>
                        <span className="text-green-600">● conectado</span> —{" "}
                        <a className="underline" href={`https://www.youtube.com/channel/${c.ytChannelId}`} target="_blank" rel="noreferrer">
                          {c.ytChannelName ?? c.ytChannelId}
                        </a>
                      </>
                    ) : (
                      <span className="text-amber-600">● não conectado</span>
                    )}
                    {c.templateName ? ` · molde: ${c.templateName}` : " · sem molde ligado (escolha o canal no molde)"}
                  </p>
                  {connecting && <p className="mt-1 text-xs text-blue-600">⏳ {c.connectMessage}</p>}
                  {c.connectStatus === "error" && c.connectMessage && <p className="mt-1 text-xs text-red-600">{c.connectMessage}</p>}
                  {c.dailyUploadBlockedUntil && new Date(c.dailyUploadBlockedUntil) > new Date() && (
                    <p className="mt-1 text-xs text-amber-600">Limite diário do YouTube: uploads parados até {new Date(c.dailyUploadBlockedUntil).toLocaleString("pt-BR")}.</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs" title="Usado em “próximo horário livre” da fila de upload (horário do PC).">
                  <span className="text-zinc-500">Agenda:</span>
                  <input
                    type="time"
                    step={900}
                    className={`${input} w-28 py-1`}
                    defaultValue={c.uploadTime}
                    disabled={busy}
                    onBlur={(e) => e.target.value && e.target.value !== c.uploadTime && act(() => send(`/api/channels/${c.id}`, "PATCH", { uploadTime: e.target.value }))}
                  />
                  <span className="text-zinc-500">a cada</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    className={`${input} w-16 py-1`}
                    defaultValue={c.uploadEveryDays}
                    disabled={busy}
                    onBlur={(e) => {
                      const n = Number(e.target.value);
                      if (n !== c.uploadEveryDays && n >= 1 && n <= 30) act(() => send(`/api/channels/${c.id}`, "PATCH", { uploadEveryDays: n }));
                    }}
                  />
                  <span className="text-zinc-500">dia(s)</span>
                </div>
                <label className="flex items-center gap-1.5 text-xs" title="O Gênio preenche tudo e espera você clicar no último botão (Programar/Salvar) na janela do Chrome.">
                  <input
                    type="checkbox"
                    checked={c.reviewBeforeSchedule}
                    disabled={busy}
                    onChange={(e) => act(() => send(`/api/channels/${c.id}`, "PATCH", { reviewBeforeSchedule: e.target.checked }))}
                  />
                  Revisar antes de agendar
                </label>
                <button className={btn} disabled={busy || !!task} onClick={() => act(() => send(`/api/channels/${c.id}/connect`, "POST"))}>
                  {connecting ? "Chrome aberto…" : c.ytChannelId ? "Reconectar / trocar" : "Conectar canal"}
                </button>
                <button
                  className={btnGhost}
                  disabled={busy || connecting}
                  onClick={() => {
                    if (confirm(`Apagar o canal “${c.name}” do Gênio? O login salvo no perfil do Chrome dele também é apagado. Nada muda no YouTube.`))
                      act(() => send(`/api/channels/${c.id}`, "DELETE"));
                  }}
                >
                  Apagar
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          act(async () => {
            await send("/api/channels", "POST", { name });
            setName("");
          });
        }}
      >
        <label className="text-sm">
          <span className="block font-medium">Novo canal</span>
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} placeholder="ex.: Canal de teste" maxLength={80} />
        </label>
        <button className={btnGhost} disabled={busy || name.trim().length < 2}>+ Adicionar canal</button>
        {task && <span className="text-xs text-zinc-500">{task.kind === "connect" ? "Uma janela de “Conectar canal” está aberta." : "Um upload está em andamento."}</span>}
      </form>
      {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      <p className="mt-3 text-xs text-zinc-500">
        Conta com vários canais? Depois do login, no Studio clique na sua foto → “Trocar de conta/canal”, escolha o canal e só então feche a janela: o Gênio guarda o último canal que estava aberto.
      </p>
    </section>
  );
}
