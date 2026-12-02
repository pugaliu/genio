// O que cada etapa recebe do worker.
import fs from "node:fs";
import path from "node:path";
import type { Job, StepId } from "../lib/jobs";
import type { Template } from "../lib/templates";
import type { StyleId, VideoFormat } from "../remotion/types";

export class CancelledError extends Error {
  constructor() {
    super("Cancelado.");
    this.name = "CancelledError";
  }
}

export type StepContext = {
  job: Job;
  template: Template;
  dir: string; // data/jobs/<id>
  minutes: number; // duração-alvo efetiva
  style: StyleId;
  format: VideoFormat; // "short" = vertical, curto
  step: StepId;
  log: (message: string, level?: "info" | "warn" | "error") => void;
  progress: (fraction: number) => void; // 0..1
  /** Lança CancelledError se o dono cancelou o job (ou o worker está encerrando). */
  checkCancelled: () => void;
  signal: AbortSignal;
};

export function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, "utf8")) as T;
}

export function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file); // grava inteiro ou nada (retomada segura)
}

export const exists = (file: string) => fs.existsSync(file) && fs.statSync(file).size > 0;
