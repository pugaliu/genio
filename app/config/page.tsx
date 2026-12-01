import { PageHeader } from "@/components/EmptyTab";
import { DependencyChecks } from "./DependencyChecks";
import { ClaudeTest } from "./ClaudeTest";
import { ProductionSettings } from "./ProductionSettings";

export default function ConfigPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Config" description="Verificação dos programas que o Gênio usa e configurações gerais." />
      <DependencyChecks />
      <ClaudeTest />
      <ProductionSettings />
      <section className="rounded-lg border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700">
        Chave da YouTube Data API (Fase 3) e canais conectados (Fase 7) entram
        aqui nas próximas fases.
      </section>
    </div>
  );
}
