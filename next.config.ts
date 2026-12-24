import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // better-sqlite3 é nativo: não empacotar
  serverExternalPackages: ["better-sqlite3", "@remotion/bundler", "@remotion/renderer"],
  // data/ tem banco, perfis do Chrome e logs gerados em tempo de execução: nunca empacotar/rastrear.
  outputFileTracingExcludes: { "*": ["./data/**/*"] },
  cacheComponents: true,
  // o indicador "N" do modo dev cobria a barra de abas do celular
  devIndicators: false,
  partialPrefetching: true,
  turbopack: {
    rules: {
      // não deixa a compilação ler data/ (consumia a memória toda do PC)
      "*.ts": {
        condition: { all: [{ not: "foreign" }, { content: /from "node:(fs|path)"/ }] },
        loaders: ["./scripts/hide-node-fs.cjs"],
      },
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
