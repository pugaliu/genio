// Qual IA o Gênio usa como motor: o Claude Code (assinatura Claude Pro/Max) ou o Codex CLI (assinatura ChatGPT Plus/Pro).
// As duas rodam em modo "headless" no PC, com o login da assinatura de quem usa — nunca com chave de API paga.
// A escolha fica em settings (ai_provider); quem nunca escolheu usa o Claude (como sempre foi).
import { getSetting, setSetting } from "./settings";

export type AiProvider = "claude" | "codex";

export const AI_PROVIDERS: Record<
  AiProvider,
  { id: AiProvider; label: string; plan: string; cli: string; npmPackage: string; loginCommand: string; site: string }
> = {
  claude: {
    id: "claude",
    label: "Claude",
    plan: "assinatura Claude Pro ou Max",
    cli: "Claude Code",
    npmPackage: "@anthropic-ai/claude-code",
    loginCommand: "claude",
    site: "https://claude.ai",
  },
  codex: {
    id: "codex",
    label: "ChatGPT",
    plan: "assinatura ChatGPT Plus ou Pro",
    cli: "Codex CLI",
    npmPackage: "@openai/codex",
    loginCommand: "codex login",
    site: "https://chatgpt.com",
  },
};

export const AI_PROVIDER_KEY = "ai_provider";
export const CODEX_MODEL_KEY = "codex_model"; // vazio = o modelo padrão da conta no Codex

export function getAiProvider(): AiProvider {
  return getSetting(AI_PROVIDER_KEY) === "codex" ? "codex" : "claude";
}

export function setAiProvider(p: AiProvider) {
  setSetting(AI_PROVIDER_KEY, p);
}

/** Nome curto da IA em uso, para as mensagens ("Limite do ChatGPT atingido…"). */
export function aiLabel(p: AiProvider = getAiProvider()): string {
  return AI_PROVIDERS[p].label;
}
