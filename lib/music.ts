// Músicas de fundo: a pasta assets/music (ou a escolhida na Config) com faixas da Biblioteca de Áudio do YouTube.
import fs from "node:fs";
import path from "node:path";
import { MUSIC_DIR } from "./paths";
import { getSetting, SETTING_KEYS } from "./settings";

const MUSIC_EXT = /\.(mp3|wav|m4a|aac|ogg|flac)$/i;

export function musicDir(): string {
  return getSetting(SETTING_KEYS.musicDir) || MUSIC_DIR;
}

export function listMusic(): string[] {
  const dir = musicDir();
  try {
    return fs
      .readdirSync(dir)
      .filter((f) => MUSIC_EXT.test(f))
      .sort()
      .map((f) => path.join(dir, f));
  } catch {
    return [];
  }
}
