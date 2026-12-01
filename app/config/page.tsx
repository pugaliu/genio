import { PageHeader } from "@/components/EmptyTab";
import { DependencyChecks } from "./DependencyChecks";
import { ClaudeTest } from "./ClaudeTest";
import { ProductionSettings } from "./ProductionSettings";
import { YouTubeKeySettings } from "./YouTubeKeySettings";

export default function ConfigPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Config" description="Verificação dos programas que o Gênio usa e configurações gerais." />
      <DependencyChecks />
      <ClaudeTest />
      <YouTubeKeySettings />
      <ProductionSettings />
      <section className="rounded-lg border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700">
        Canais conectados (Fase 7) entram aqui numa próxima fase.
      </section>
    </div>
  );
}
