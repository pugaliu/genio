"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Ícones de traço (estilo Lucide), desenhados à mão para não depender de biblioteca.
const ICONS: Record<string, React.ReactNode> = {
  "/ideias": <path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7V17h8v-2.3A7 7 0 0 0 12 2Z" />,
  "/moldes": (
    <>
      <path d="m12 2 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 17l9 5 9-5" />
    </>
  ),
  "/producao": (
    <>
      <rect x="2" y="6" width="14" height="12" rx="2" />
      <path d="m16 10 6-3v10l-6-3" />
    </>
  ),
  "/upload": <path d="M12 16V4m0 0-5 5m5-5 5 5M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />,
  "/produtos": (
    <>
      <path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6.5A2.5 2.5 0 0 0 4 21.5v-2Z" />
      <path d="M8 7h7M8 11h5" />
    </>
  ),
  "/painel": <path d="M4 20V10m6 10V4m6 16v-7m4 7H2" />,
  "/config": (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
    </>
  ),
};

export function TabIcon({ href, className = "h-4 w-4" }: { href: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {ICONS[href]}
    </svg>
  );
}

export const TABS = [
  { href: "/ideias", label: "Ideias" },
  { href: "/moldes", label: "Moldes" },
  { href: "/producao", label: "Produção" },
  { href: "/upload", label: "Upload" },
  { href: "/produtos", label: "Produtos" },
  { href: "/painel", label: "Painel" },
  { href: "/config", label: "Config" },
] as const;

function useNightBadge() {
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
  return night;
}

/** Abas no topo (telas médias e grandes). */
export function Nav() {
  const pathname = usePathname();
  const night = useNightBadge();
  return (
    <nav className="hidden items-center gap-1 md:flex" aria-label="Abas">
      {TABS.map((t) => {
        const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={`relative flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-surface-2 hover:text-foreground"
            }`}
          >
            <TabIcon href={t.href} />
            {t.label}
            {t.href === "/producao" && night && (
              <span className="ml-0.5" title={night === "🌙" ? "Modo noturno ligado" : "Resumo da noite para ler"}>
                {night}
              </span>
            )}
          </Link>
        );
      })}
      <Link
        href="/bem-vindo"
        title="Guia: como usar o Gênio e conectar a IA"
        aria-current={pathname === "/bem-vindo" ? "page" : undefined}
        className={`rounded-lg px-2.5 py-2 text-sm transition-colors ${pathname === "/bem-vindo" ? "bg-accent-soft" : "hover:bg-surface-2"}`}
      >
        🧭
      </Link>
    </nav>
  );
}

/** Barra de abas embaixo (celular), estilo app. */
export function MobileNav() {
  const pathname = usePathname();
  const night = useNightBadge();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      aria-label="Abas"
    >
      <div className="mx-auto grid max-w-xl grid-cols-7">
        {TABS.map((t) => {
          const active = pathname === t.href || pathname.startsWith(`${t.href}/`);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[10.5px] font-medium ${active ? "text-accent-ink" : "text-muted"}`}
            >
              <span className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${active ? "bg-accent-soft" : ""}`}>
                <TabIcon href={t.href} className="h-[18px] w-[18px]" />
              </span>
              {t.label}
              {t.href === "/producao" && night && <span className="absolute right-2 top-1 text-[10px]">{night}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
