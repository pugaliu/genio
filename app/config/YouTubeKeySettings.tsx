"use client";

import { useEffect, useState } from "react";

type KeyState = { hasKey: boolean; masked: string | null; quota: { used: number; limit: number }; ok?: boolean; error?: string };

const input = "w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 font-mono text-sm dark:border-zinc-700 dark:bg-zinc-900";
const btn = "rounded-md bg-zinc-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900";
const btnGhost = "rounded-md border border-zinc-300 px-3 py-1.5 text-sm disabled:opacity-50 dark:border-zinc-700";
const link = "text-blue-600 underline dark:text-blue-400";

export function YouTubeKeySettings() {
  const [s, setS] = useState<KeyState | null>(null);
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/youtube/key", { cache: "no-store" })
      .then((r) => r.json())
      .then(setS)
      .catch(() => {});
  }, []);

  async function send(method: "POST" | "DELETE", body?: object) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/youtube/key", { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const data = (await res.json()) as KeyState;
      if (data.hasKey !== undefined) setS(data);
      if (!res.ok) setMsg({ ok: false, text: data.error ?? `HTTP ${res.status}` });
      else if (method === "DELETE") setMsg({ ok: true, text: "Chave removida." });
      else {
        setMsg({ ok: true, text: "Chave funcionando ✓ (o teste gastou 1 unidade da cota)." });
        setKey("");
      }
    } finally {
      setBusy(false);
    }
  }

  if (!s) return null;

  return (
    <section className="rounded-lg border border-zinc-200 p-6 dark:border-zinc-800">
      <h2 className="text-lg font-semibold">YouTube Data API (aba Ideias)</h2>
      <p className="mt-1 text-sm text-zinc-500">
        Chave grátis, só de leitura, usada apenas para caçar ideias. O upload <strong>não</strong> usa a API (é pelo seu Chrome).
      </p>

      <div className="mt-3 text-sm">
        {s.hasKey ? (
          <span className="text-green-600">● Chave salva: <code>{s.masked}</code></span>
        ) : (
          <span className="text-amber-600">● Nenhuma chave salva — a aba Ideias não funciona sem ela.</span>
        )}
        <span className="ml-3 text-zinc-500">
          Cota usada hoje: {s.quota.used.toLocaleString("pt-BR")} / {s.quota.limit.toLocaleString("pt-BR")} unidades (cada caçada ≈ 100–300)
        </span>
      </div>

      <form
        className="mt-4 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          send("POST", { key });
        }}
      >
        <label className="min-w-72 flex-1 text-sm">
          <span className="font-medium">{s.hasKey ? "Trocar a chave" : "Cole a chave aqui"}</span>
          <input className={input} value={key} onChange={(e) => setKey(e.target.value)} placeholder="AIza…" autoComplete="off" spellCheck={false} />
        </label>
        <button className={btn} disabled={busy || key.trim().length < 20}>{busy ? "Testando…" : "Testar e salvar"}</button>
        {s.hasKey && (
          <>
            <button type="button" className={btnGhost} disabled={busy} onClick={() => send("POST", {})}>Testar a salva</button>
            <button type="button" className={btnGhost} disabled={busy} onClick={() => send("DELETE")}>Remover</button>
          </>
        )}
      </form>
      {msg && <p className={`mt-2 text-sm ${msg.ok ? "text-green-600" : "text-red-600"}`}>{msg.text}</p>}

      <details className="mt-4 text-sm" open={!s.hasKey}>
        <summary className="cursor-pointer font-medium">Como conseguir a chave (grátis, ~5 minutos)</summary>
        <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-zinc-700 dark:text-zinc-300">
          <li>
            Abra o <a className={link} href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">Google Cloud → Novo projeto</a> e entre com sua conta Google.
            Se aparecer “Teste gratuito / Ativar”, <strong>ignore</strong> — não precisa de cartão.
          </li>
          <li>Nome do projeto: <code>genio</code> → <strong>Criar</strong>. Espere o aviso e confira que o projeto “genio” está selecionado no topo.</li>
          <li>
            Abra a <a className={link} href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">página da YouTube Data API v3</a> e clique em <strong>Ativar</strong>.
          </li>
          <li>
            Vá em <a className={link} href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">APIs e serviços → Credenciais</a> → <strong>+ Criar credenciais</strong> → <strong>Chave de API</strong>.
          </li>
          <li>
            Proteja a chave: em <strong>Restrições de API</strong> escolha “Restringir chave” e marque só <strong>YouTube Data API v3</strong>. Em “Restrições de aplicativo” deixe <strong>Nenhuma</strong>. Salve.
          </li>
          <li>Copie a chave (começa com <code>AIza</code>), cole acima e clique em <strong>Testar e salvar</strong>.</li>
        </ol>
        <p className="mt-2 text-xs text-zinc-500">
          A chave fica só no seu PC (data/genio.db). Não compartilhe. Se vazar, apague-a em Credenciais e crie outra.
        </p>
      </details>
    </section>
  );
}
