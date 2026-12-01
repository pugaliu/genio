import { PageHeader } from "@/components/EmptyTab";
import { ProductionQueue } from "./ProductionQueue";

export default function Page() {
  return (
    <div>
      <PageHeader
        title="Produção"
        description="Fila de produção: cada item é uma ideia (ou tema) + um molde. Pesquisa → roteiro → voz → imagens → render."
      />
      <ProductionQueue />
    </div>
  );
}
