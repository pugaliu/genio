// Configurações de produção: chaves opcionais de imagens (Pexels/Pixabay), pasta e volume da música de fundo.
import fs from "node:fs";
import { connection, NextResponse } from "next/server";
import { musicDir } from "@/lib/music";
import { musicLibrary } from "@/lib/musicImport";
import { MUSIC_DIR } from "@/lib/paths";
import { getSetting, setSetting, SETTING_KEYS } from "@/lib/settings";

function current() {
  return {
    pexelsKey: getSetting(SETTING_KEYS.pexelsKey) ?? "",
    pixabayKey: getSetting(SETTING_KEYS.pixabayKey) ?? "",
    musicDir: getSetting(SETTING_KEYS.musicDir) ?? "",
    defaultMusicDir: MUSIC_DIR,
    effectiveMusicDir: musicDir(),
    musicTracks: (() => {
      const lib = musicLibrary();
      return lib.loose.length + lib.moods.reduce((a, m) => a + m.tracks.length, 0);
    })(),
    musicVolume: Number(getSetting(SETTING_KEYS.musicVolume) ?? "0.18") || 0.18,
  };
}

export async function GET() {
  await connection();
  return NextResponse.json(current());
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Partial<{ pexelsKey: string; pixabayKey: string; musicDir: string; musicVolume: number }>;
  if (typeof body.musicDir === "string") {
    const dir = body.musicDir.trim();
    if (dir && !(fs.existsSync(dir) && fs.statSync(dir).isDirectory()))
      return NextResponse.json({ error: "Essa pasta de músicas não existe." }, { status: 400 });
    setSetting(SETTING_KEYS.musicDir, dir || null);
  }
  if (typeof body.pexelsKey === "string") setSetting(SETTING_KEYS.pexelsKey, body.pexelsKey.trim() || null);
  if (typeof body.pixabayKey === "string") setSetting(SETTING_KEYS.pixabayKey, body.pixabayKey.trim() || null);
  if (body.musicVolume != null) {
    const v = Number(body.musicVolume);
    if (!(v >= 0 && v <= 1)) return NextResponse.json({ error: "Volume deve ficar entre 0 e 1." }, { status: 400 });
    setSetting(SETTING_KEYS.musicVolume, String(v));
  }
  return NextResponse.json(current());
}
