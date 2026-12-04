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
      <DependencyChecks />
      <ClaudeTest />
      <YouTubeKeySettings />
      <ProductionSettings />
      <MusicLibrarySettings />
      <ChannelsSettings />
    </div>
  );
}
