"use client";

// Escolher a IA do Gênio (Claude ou ChatGPT), instalar o programa dela, fazer login e testar.
import { useCallback, useEffect, useState } from "react";

type Provider = "claude" | "codex";
type AiState = { installed: boolean; loggedIn: boolean; detail: string; version?: string };

const OPTIONS: { id: Provider; name: string; emoji: string; plan: string; cli: string; text: string }[] = [
  {
    id: "claude",
    name: "Claude",
    emoji: "🟠",
    plan: "Claude Pro ou Max",
    cli: "Claude Code",
    text: "Usa o Claude Code, o programa oficial da Anthropic, logado com a sua assinatura do Claude.",
  },
  {
    id: "codex",
    name: "ChatGPT",
    emoji: "🟢",
    plan: "ChatGPT Plus ou Pro",
    cli: "Codex CLI",
    text: "Usa o Codex CLI, o programa oficial da OpenAI, logado com a sua conta do ChatGPT.",
  },
];

export function AiConnect({ onReady }: { onReady?: (ready: boolean) => void }) {
  const [provider, setProvider] = useState<Provider | null>(null);
  const [chosen, setChosen] = useState(false);
  const [ai, setAi] = useState<AiState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [titles, setTitles] = useState<string[] | null>(null);

  const load = useCallback(
    () =>
      fetch("/api/setup", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: { provider: Provider; chosen: boolean; ai: AiState }) => {
          setProvider(d.provider);
          setChosen(d.chosen);
          setAi(d.ai);
        })
        .catch(() => {}),
    [],
  );

  async function recheck() {
    setBusy("check");
    await load();
    setBusy(null);
  }

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    onReady?.(!!(chosen && ai?.installed && ai.loggedIn));
  }, [chosen, ai, onReady]);

  async function post(action: string, extra: object = {}) {
    setBusy(action);
    setMsg(null);
    try {
      const r = await fetch("/api/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
      const d = await r.json();
      if (d.ai) setAi(d.ai);
      if (!r.ok) setMsg({ ok: false, text: d.error ?? `Erro ${r.status}` });
      return { ok: r.ok, d };
    } catch (e) {
      setMsg({ ok: false, text: String(e) });
      return { ok: false, d: null };
    } finally {
      setBusy(null);
    }
  }

  async function choose(p: Provider) {
    setProvider(p);
    setChosen(true);
    setAi(null);
    setTitles(null);
    await post("provider", { provider: p });
  }

  async function install() {
    const r = await post("install");
    if (r.ok) setMsg({ ok: true, text: "Instalado! Agora faça o login." });
  }

  async function login() {
    const r = await post("login");
    if (r.ok)
      setMsg({
        ok: true,
        text: "Abri uma janela azul do PowerShell. Siga o que ela pede (o navegador abre para você entrar na sua conta). Quando terminar, clique em “Já fiz o login”.",
      });
  }

  async function test() {
    setTitles(null);
    const r = await post("test");
    if (r.ok) {
      setTitles(r.d.titles);
      setMsg({ ok: true, text: `Funcionou! A IA respondeu em ${Math.round(r.d.durationMs / 1000)} s.` });
    }
  }

  const opt = OPTIONS.find((o) => o.id === provider);

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        {OPTIONS.map((o) => {
          const active = chosen && provider === o.id;
          return (
            <button
              key={o.id}
              type="button"
              onClick={() => choose(o.id)}
              disabled={!!busy && busy !== "check"}
              className={`card card-hover p-4 text-left transition ${active ? "ring-2 ring-[var(--accent)]" : ""}`}
            >
              <div className="flex items-center gap-2 text-base font-semibold">
                <span className="text-xl">{o.emoji}</span> {o.name}
                {active && <span className="badge badge-ok ml-auto">escolhido</span>}
              </div>
              <p className="mt-1 text-sm text-muted">{o.text}</p>
              <p className="mt-2 text-xs text-muted">
                Precisa de: <strong>{o.plan}</strong>. Nada de chave de API (não cobra à parte).
              </p>
            </button>
          );
        })}
      </div>

      {chosen && opt && (
        <div className="card space-y-3 p-4">
          <ol className="space-y-3 text-sm">
            <li className="flex flex-wrap items-center gap-3">
              <span className={`badge ${ai?.installed ? "badge-ok" : "badge-muted"}`}>1</span>
              <span className="flex-1">
                Instalar o <strong>{opt.cli}</strong>
                {ai?.installed && ai.version ? <span className="text-muted"> — versão {ai.version}</span> : null}
              </span>
              {ai && !ai.installed && (
                <button className="btn btn-primary btn-sm" onClick={install} disabled={!!busy}>
                  {busy === "install" ? "Instalando… (1–3 min)" : "Instalar"}
                </button>
              )}
              {ai?.installed && <span className="text-emerald-600">✓</span>}
            </li>
            <li className="flex flex-wrap items-center gap-3">
              <span className={`badge ${ai?.loggedIn ? "badge-ok" : "badge-muted"}`}>2</span>
              <span className="flex-1">
                Entrar na sua conta {opt.name === "ChatGPT" ? "do ChatGPT" : "do Claude"} <span className="text-muted">({opt.plan})</span>
              </span>
              {ai?.installed && !ai.loggedIn && (
                <>
                  <button className="btn btn-primary btn-sm" onClick={login} disabled={!!busy}>
                    Fazer login
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={recheck} disabled={!!busy}>
                    {busy === "check" ? "Conferindo…" : "Já fiz o login"}
                  </button>
                </>
              )}
              {ai?.loggedIn && <span className="text-emerald-600">✓</span>}
            </li>
            <li className="flex flex-wrap items-center gap-3">
              <span className={`badge ${titles ? "badge-ok" : "badge-muted"}`}>3</span>
              <span className="flex-1">Testar (1 pergunta rápida para a IA)</span>
              {ai?.loggedIn && (
                <button className="btn btn-secondary btn-sm" onClick={test} disabled={!!busy}>
                  {busy === "test" ? "Perguntando… (até 1 min)" : "Testar"}
                </button>
              )}
            </li>
          </ol>
          {!ai && <p className="text-sm text-muted">Conferindo o que já está instalado…</p>}
          {ai && <p className="text-xs text-muted">Situação: {ai.detail}</p>}
          {msg && <p className={`text-sm ${msg.ok ? "text-emerald-600" : "text-red-600"}`}>{msg.text}</p>}
          {titles && (
            <ul className="list-disc pl-5 text-sm">
              {titles.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">
            Cada vídeo usa algumas perguntas à IA (roteiro, títulos, thumbnails…). Se o limite da sua assinatura acabar, o Gênio pausa sozinho e continua
            quando o limite voltar — nunca gasta à toa.
          </p>
        </div>
      )}
    </div>
  );
}
