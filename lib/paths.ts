import path from "node:path";

// Tudo que é gerado em tempo de execução fica em data/ (fora do git).
// turbopackIgnore: sem isto o build segue estes caminhos e lê data/ inteira (vídeos de gigabytes) até faltar memória.
export const ROOT_DIR = path.resolve(/*turbopackIgnore: true*/ process.cwd());
export const DATA_DIR = path.join(ROOT_DIR, "data");
export const DB_PATH = path.join(DATA_DIR, "genio.db");
export const JOBS_DIR = path.join(DATA_DIR, "jobs");
export const BROWSER_PROFILES_DIR = path.join(DATA_DIR, "browser-profiles");
export const LOGS_DIR = path.join(DATA_DIR, "logs");
export const CLAUDE_LOGS_DIR = path.join(LOGS_DIR, "claude");
export const UPLOAD_LOGS_DIR = path.join(LOGS_DIR, "upload");
export const ASSETS_DIR = path.join(ROOT_DIR, "assets");
export const MUSIC_DIR = path.join(ASSETS_DIR, "music");
