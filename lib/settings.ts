// Configurações soltas (tabela settings: chave → valor em texto).
import { getDb } from "./db";

export const SETTING_KEYS = {
  queueRunning: "queue_running", // "1" = o worker processa a fila ("Produzir tudo")
  pexelsKey: "pexels_api_key",
  pixabayKey: "pixabay_api_key",
  musicDir: "music_dir",
  musicVolume: "music_volume", // 0..1 (padrão 0.18)
  youtubeKey: "youtube_api_key", // YouTube Data API v3 (só leitura, aba Ideias)
  youtubeQuota: "youtube_quota", // JSON { day (Pacífico), units } — consumo do dia
  ideasTemplateId: "ideas_template_id", // último molde escolhido na aba Ideias
  ideasMarket: "ideas_market", // onde caçar ideias: gringo (padrão) | brasil | mundo (lib/ideas.ts MARKETS)
  backdropsRecent: "backdrops_recent", // JSON: variações de cenário já usadas, da mais nova à mais antiga (lib/backdrops.ts)
} as const;

export function getSetting(key: string): string | null {
  const r = getDb().prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string | null } | undefined;
  return r?.value ?? null;
}

export function setSetting(key: string, value: string | null) {
  getDb()
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .run(key, value);
}
