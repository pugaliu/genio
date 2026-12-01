import { PageHeader } from "@/components/EmptyTab";
import { TemplateList } from "./_components/TemplateList";

export default function MoldesPage() {
  return (
    <div>
      <PageHeader
        title="Moldes"
        description="Um molde por canal: nicho, idioma, voz, estilo visual, regras de roteiro, thumbnail e produto."
      />
      <TemplateList />
    </div>
  );
}
