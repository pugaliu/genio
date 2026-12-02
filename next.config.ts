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
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
