import { PageHeader } from "@/components/EmptyTab";
import { UploadList } from "./UploadList";

export default function Page() {
  return (
    <div>
      <PageHeader
        title="Upload"
        description="Vídeos prontos: revise título, descrição, tags e thumbnail e agende no YouTube Studio pelo seu Chrome."
      />
      <UploadList />
    </div>
  );
}
