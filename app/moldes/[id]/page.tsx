"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { PageHeader } from "@/components/EmptyTab";
import type { Template } from "@/lib/templateSchema";
import { TemplateForm } from "../_components/TemplateForm";

export default function EditarMoldePage() {
  const { id } = useParams<{ id: string }>();
  const [tpl, setTpl] = useState<Template | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/templates/${id}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) setError(d.error ?? `HTTP ${r.status}`);
        else setTpl(d.template);
      })
      .catch((e) => setError(String(e)));
  }, [id]);

  if (error) return <p className="text-sm text-red-600">❌ {error}</p>;
  if (!tpl) return <p className="text-sm text-zinc-500">Carregando…</p>;

  const { id: tid, createdAt, updatedAt, ...input } = tpl;
  return (
    <div>
      <PageHeader
        title={`Molde: ${tpl.name}`}
        description={`Criado em ${new Date(createdAt.replace(" ", "T") + "Z").toLocaleString("pt-BR")} · atualizado em ${new Date(updatedAt.replace(" ", "T") + "Z").toLocaleString("pt-BR")}`}
      />
      <TemplateForm key={updatedAt} initial={input} templateId={tid} />
    </div>
  );
}
