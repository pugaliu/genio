// Músicas de fundo: a pasta assets/music (ou a escolhida na Config) com faixas da Biblioteca de Áudio do YouTube.
import fs from "node:fs";
import path from "node:path";
import { MUSIC_DIR } from "./paths";
import { getSetting, SETTING_KEYS } from "./settings";

const MUSIC_EXT = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;

export function musicDir(): string {
  return getSetting(SETTING_KEYS.musicDir) || MUSIC_DIR;
}

const filesIn = (dir: string): string[] => {
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => MUSIC_EXT.test(f))
      .sort()
      .map((f) => path.join(dir, f));
  } catch {
    return [];
  }
};

/**
 * Faixas da pasta. Com um clima (Fase 25), prefere a subpasta com o nome dele (ex.: assets/music/terror/);
 * sem subpasta (ou vazia), usa as faixas soltas na pasta.
 */
export function listMusic(mood?: string): string[] {
  const dir = musicDir();
  if (mood && /^[a-z]+$/.test(mood)) {
    const sub = filesIn(path.join(dir, mood));
    if (sub.length) return sub;
  }
  return filesIn(dir);
}

/** Só as faixas da subpasta do clima (Fase 21), sem cair nas soltas. */
export function moodFolderTracks(mood: string): string[] {
  return /^[a-z]+$/.test(mood) ? filesIn(path.join(musicDir(), mood)) : [];
}
