"use client";

import { PageHeader } from "@/components/EmptyTab";
import { emptyTemplate } from "@/lib/templateSchema";
import { TemplateForm } from "../_components/TemplateForm";

export default function NovoMoldePage() {
  return (
    <div>
      <PageHeader title="Novo molde (manual)" description="Preencha os campos do canal. Só o nome é obrigatório; o resto ajuda o Claude a acertar o tom." />
      <TemplateForm initial={emptyTemplate()} />
    </div>
  );
}
