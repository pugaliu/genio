import { Suspense } from "react";
import { TemplateEditor } from "../_components/TemplateEditor";

export default function EditarMoldePage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
      <TemplateEditor />
    </Suspense>
  );
}
