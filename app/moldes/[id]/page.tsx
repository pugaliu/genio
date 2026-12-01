import { Suspense } from "react";
import { TemplateEditor } from "../_components/TemplateEditor";

export default function EditarMoldePage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Carregando…</p>}>
      <TemplateEditor />
    </Suspense>
  );
}
