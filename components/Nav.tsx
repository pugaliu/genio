"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export const TABS = [
  { href: "/ideias", label: "Ideias" },
  { href: "/moldes", label: "Moldes" },
  { href: "/producao", label: "Produção" },
  { href: "/upload", label: "Upload" },
  { href: "/painel", label: "Painel" },
  { href: "/config", label: "Config" },
] as const;

export function Nav() {
  const pathname = usePathname();
  // 🌙 = modo noturno ligado; ☀️ = resumo da noite ainda não lido (aba Produção)
  const [night, setNight] = useState<"" | "🌙" | "☀️">("");
  useEffect(() => {
    const load = () =>
      fetch("/api/night", { cache: "no-store" })
        .then((r) => r.json())
        .then((d: { active: unknown; last: { seenAt: string | null; summary: unknown } | null }) =>
          setNight(d.active ? "🌙" : d.last?.summary && !d.last.seenAt ? "☀️" : ""),
        )
        .catch(() => {});
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <nav className="flex gap-1 overflow-x-auto">
      {TABS.map((t) => {
        const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
        return (
          <Link
            key={t.href}
            href={t.href}
            className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
              active
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-600 hover:bg-zinc-200 dark:text-zinc-400 dark:hover:bg-zinc-800"
            }`}
          >
            {t.label}
            {t.href === "/producao" && night && (
              <span className="ml-1" title={night === "🌙" ? "Modo noturno ligado" : "Resumo da noite para ler"}>
                {night}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
