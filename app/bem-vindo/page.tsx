"use client";

// Boas-vindas (primeira vez que o Gênio abre): o que o app faz, conectar a IA (Claude ou ChatGPT), conferir o PC,
// chave do YouTube, conectar o canal e um tour rápido das abas. Dá para voltar aqui pelo 🧭 Guia no menu.
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { AiConnect } from "@/components/AiConnect";
import { TabIcon } from "@/components/Nav";
import { ChannelsSettings } from "@/app/config/ChannelsSettings";
import { DependencyChecks } from "@/app/config/DependencyChecks";
import { YouTubeKeySettings } from "@/app/config/YouTubeKeySettings";

const FLOW = [
  { href: "/ideias", title: "Ideias", text: "Você escreve o que procura (“cace 15 ideias de histórias de terror”) e o Gênio acha vídeos que explodiram no YouTube — os outliers." },
  { href: "/moldes", title: "Moldes", text: "Um molde por canal: voz, estilo visual, ritmo, regras do roteiro, thumbnail e produto. Já vêm 3 moldes prontos para você testar." },
  { href: "/producao", title: "Produção", text: "Cada ideia + molde vira um vídeo: roteiro, voz, imagens, edição, thumbnail e títulos — tudo sozinho, um depois do outro." },
  { href: "/upload", title: "Upload", text: "Confira o vídeo, troque título/thumbnail se quiser e agende. O Gênio posta pelo seu Chrome, no YouTube Studio." },
  { href: "/painel", title: "Painel", text: "Inscritos, views e horas de cada canal, lidos 1 vez por dia do Studio. O molde aprende com o que funciona." },
];

const TIPS = [
  "Comece com um vídeo curto: na Produção, escolha a duração de ~2 min para o primeiro teste.",
  "🌙 Produzir durante a noite: deixa a fila inteira rodando enquanto você dorme (o PC não suspende).",
  "Toda etapa pode ser refeita: na Produção, abra o vídeo e use “refazer a partir de…”.",
  "No Upload, deixe “Revisar antes de agendar” ligado no começo: o Gênio preenche tudo e você clica no último botão.",
  "Gostou ou não de um vídeo? Dê 👍/👎 com um comentário: o molde aprende e melhora os próximos.",
  "As músicas: baixe faixas grátis da Biblioteca de Áudio do YouTube e importe em Config → 🎵 Músicas por clima (sem músicas, o Gênio gera uma trilha simples).",
];

type Step = { id: string; title: string; subtitle: string };
const STEPS: Step[] = [
  { id: "inicio", title: "Bem-vindo ao Gênio", subtitle: "Do “tive uma ideia” ao vídeo agendado no YouTube, quase sem trabalho." },
  { id: "ia", title: "Conecte a sua IA", subtitle: "O Gênio usa a IA que você já assina para escrever roteiros, títulos e escolher imagens." },
  { id: "pc", title: "Confira o seu PC", subtitle: "Os programas que o Gênio usa. O instalador já deve ter colocado tudo." },
  { id: "youtube", title: "Chave do YouTube (para caçar ideias)", subtitle: "Grátis. Só lê dados públicos do YouTube — não posta nada." },
  { id: "canal", title: "Conecte o seu canal", subtitle: "Para postar e ler o Painel. Pode deixar para depois." },
  { id: "pronto", title: "Tudo pronto!", subtitle: "Algumas dicas antes de começar." },
];

export default function WelcomePage() {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [aiReady, setAiReady] = useState(false);
  const onReady = useCallback((r: boolean) => setAiReady(r), []);
  const step = STEPS[i];

  async function finish() {
    await fetch("/api/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "finish" }) }).catch(() => {});
    router.push("/ideias");
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap gap-1.5" aria-label="Passos">
        {STEPS.map((s, k) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setI(k)}
            className={`h-1.5 flex-1 rounded-full transition-colors ${k <= i ? "bg-[var(--accent)]" : "bg-surface-2"}`}
            aria-label={`Passo ${k + 1}: ${s.title}`}
          />
        ))}
      </div>

      <header className="space-y-1">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          Passo {i + 1} de {STEPS.length}
        </p>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {step.id === "inicio" ? <span className="text-gradient">{step.title}</span> : step.title}
        </h1>
        <p className="text-muted">{step.subtitle}</p>
      </header>

      {step.id === "inicio" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            {FLOW.map((f, k) => (
              <div key={f.href} className="card flex gap-3 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent-ink">
                  <TabIcon href={f.href} className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold">
                    {k + 1}. {f.title}
                  </p>
                  <p className="text-sm text-muted">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="card p-4 text-sm text-muted">
            Tudo roda no seu PC e é grátis, fora a assinatura de IA que você já tem (Claude ou ChatGPT). As imagens vêm de bancos grátis
            (Wikimedia, Openverse…), a voz é gerada no PC e o vídeo é montado em código. Nada é postado sem você mandar.
          </div>
        </div>
      )}

      {step.id === "ia" && (
        <div className="space-y-3">
          <AiConnect onReady={onReady} />
          {!aiReady && <p className="text-xs text-muted">Dá para pular e voltar depois (🧭 Guia no menu), mas sem a IA o Gênio não produz vídeos.</p>}
        </div>
      )}

      {step.id === "pc" && <DependencyChecks />}

      {step.id === "youtube" && (
        <div className="space-y-4">
          <div className="card space-y-2 p-4 text-sm">
            <p className="font-semibold">Como pegar a chave (uns 5 minutos, uma vez só):</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>
                Entre em{" "}
                <a className="link" href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">
                  console.cloud.google.com
                </a>{" "}
                com a sua conta Google e crie um projeto (nome: “genio”).
              </li>
              <li>
                Abra a{" "}
                <a className="link" href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" target="_blank" rel="noreferrer">
                  YouTube Data API v3
                </a>{" "}
                e clique em <strong>Ativar</strong>.
              </li>
              <li>
                Vá em{" "}
                <a className="link" href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer">
                  Credenciais
                </a>{" "}
                → <strong>Criar credenciais</strong> → <strong>Chave de API</strong>. Se perguntar o tipo de dado, escolha <strong>Dados públicos</strong>.
              </li>
              <li>Copie a chave (começa com “AIza…”) e cole aqui embaixo.</li>
            </ol>
            <p className="text-xs text-muted">Não pede cartão. A cota grátis dá para várias caçadas por dia.</p>
          </div>
          <YouTubeKeySettings />
        </div>
      )}

      {step.id === "canal" && (
        <div className="space-y-4">
          <div className="card space-y-1 p-4 text-sm">
            <p>
              Clique em <strong>Conectar canal</strong>: abre uma janela do Google Chrome só do Gênio. Entre na conta do YouTube do canal (a senha e o código
              você digita lá, o Gênio nunca vê) e feche a janela. Depois ligue o canal a um molde em <strong>Moldes</strong>.
            </p>
            <p className="text-xs text-muted">Precisa do Google Chrome instalado. Para enviar thumbnails, o canal precisa estar verificado pelo telefone no YouTube.</p>
          </div>
          <ChannelsSettings />
        </div>
      )}

      {step.id === "pronto" && (
        <div className="space-y-4">
          <ul className="card space-y-2 p-4 text-sm">
            {TIPS.map((t) => (
              <li key={t} className="flex gap-2">
                <span>💡</span>
                <span>{t}</span>
              </li>
            ))}
          </ul>
          <div className="card p-4 text-sm">
            <p className="font-semibold">Seu primeiro vídeo:</p>
            <ol className="mt-1 list-decimal space-y-1 pl-5 text-muted">
              <li>Em Ideias, cace algumas ideias e clique em “Adicionar à fila” com um dos moldes prontos.</li>
              <li>Em Produção, escolha ~2 min e clique em “Produzir”. Leva uns 10–20 min.</li>
              <li>Em Upload, assista, ajuste o título e agende (ou só baixe o MP4).</li>
            </ol>
          </div>
        </div>
      )}

      <footer className="flex items-center justify-between gap-3 border-t border-line pt-4">
        <button className="btn btn-ghost" onClick={() => setI((k) => Math.max(0, k - 1))} disabled={i === 0}>
          ← Voltar
        </button>
        <div className="flex gap-2">
          {i < STEPS.length - 1 && step.id !== "inicio" && (
            <button className="btn btn-secondary" onClick={() => setI((k) => k + 1)}>
              Pular
            </button>
          )}
          {i < STEPS.length - 1 ? (
            <button className="btn btn-primary" onClick={() => setI((k) => k + 1)}>
              {step.id === "inicio" ? "Começar →" : "Continuar →"}
            </button>
          ) : (
            <button className="btn btn-primary btn-lg" onClick={finish}>
              Abrir o Gênio 🧞
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}
