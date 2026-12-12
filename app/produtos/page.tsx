import { PageHeader } from "@/components/EmptyTab";
import { ProdutosView } from "./ProdutosView";

export default function Page() {
  return (
    <div>
      <PageHeader
        title="Produtos"
        description="Infoprodutos para vender nos vídeos: o Claude sugere ideias para o molde, faz o sumário para você aprovar e escreve capítulo por capítulo (o progresso fica salvo se o limite do Pro acabar). No fim: PDF diagramado, capa, mockup e texto de vendas para a Kiwify."
      />
      <ProdutosView />
    </div>
  );
}
