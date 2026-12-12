import Link from "next/link";
import { AiConnect } from "@/components/AiConnect";
import { PageHeader } from "@/components/EmptyTab";
import { DependencyChecks } from "./DependencyChecks";
import { ClaudeTest } from "./ClaudeTest";
import { ProductionSettings } from "./ProductionSettings";
import { MusicLibrarySettings } from "./MusicLibrarySettings";
import { YouTubeKeySettings } from "./YouTubeKeySettings";
import { ChannelsSettings } from "./ChannelsSettings";

export default function ConfigPage() {
  return (
    <div className="space-y-8">
      <PageHeader title="Config" description="Verificação dos programas que o Gênio usa e configurações gerais." />
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">IA do Gênio</h2>
          <Link href="/bem-vindo" className="link text-sm">
            🧭 Abrir o guia de boas-vindas
          </Link>
        </div>
        <AiConnect />
      </section>
      <DependencyChecks />
      <ClaudeTest />
      <YouTubeKeySettings />
      <ProductionSettings />
      <MusicLibrarySettings />
      <ChannelsSettings />
    </div>
  );
}
