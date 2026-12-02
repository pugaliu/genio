import { PageHeader } from "@/components/EmptyTab";
import { PainelView } from "./PainelView";

export default function Page() {
  return (
    <div>
      <PageHeader
        title="Painel"
        description="Inscritos, visualizações, horas assistidas, receita e vendas — por canal e total. Lido do YouTube Studio pelo Chrome de cada canal, 1x por dia."
      />
      <PainelView />
    </div>
  );
}
