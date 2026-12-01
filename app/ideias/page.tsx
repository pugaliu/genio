import { PageHeader } from "@/components/EmptyTab";
import { IdeasHunt } from "./IdeasHunt";

export default function Page() {
  return (
    <div>
      <PageHeader
        title="Ideias"
        description="Cace ideias outliers: vídeos que fizeram muito mais views que a média do próprio canal."
      />
      <IdeasHunt />
    </div>
  );
}
