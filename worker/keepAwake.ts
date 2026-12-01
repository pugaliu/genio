// Impede o Windows de suspender (dormir) enquanto o modo noturno está ligado.
// Abre um PowerShell escondido que chama SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED) e fica esperando;
// ao fechar esse processo, o Windows volta ao normal. A tela pode apagar normalmente (só o PC não dorme).
// Não muda nenhuma configuração de energia do sistema.
import { spawn, type ChildProcess } from "node:child_process";

const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "Add-Type -Namespace Genio -Name Power -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint esFlags);'",
  // 0x80000001 = ES_CONTINUOUS | ES_SYSTEM_REQUIRED
  "$r = [Genio.Power]::SetThreadExecutionState([uint32]2147483649)",
  "if ($r -eq 0) { exit 3 }",
  "Write-Output 'genio-keep-awake-ok'",
  // sai sozinho se o worker morrer (o pai some) — confere a cada 30 s
  "$parent = [int]$args[0]",
  "while ($true) { Start-Sleep -Seconds 30; if (-not (Get-Process -Id $parent -ErrorAction SilentlyContinue)) { exit 0 } }",
].join("; ");

let child: ChildProcess | null = null;

export function isKeepingAwake(): boolean {
  return !!child && child.exitCode === null && !child.killed;
}

/** Liga (idempotente). Em sistemas que não são Windows, não faz nada. */
export function keepAwake(log: (m: string) => void = () => {}): void {
  if (process.platform !== "win32" || isKeepingAwake()) return;
  const encoded = Buffer.from(`& { ${SCRIPT} } ${process.pid}`, "utf16le").toString("base64");
  const p = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded], {
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child = p;
  let said = false;
  p.stdout?.on("data", (b: Buffer) => {
    if (!said && b.toString().includes("genio-keep-awake-ok")) {
      said = true;
      log("Modo noturno: o PC não vai entrar em suspensão enquanto a fila roda.");
    }
  });
  p.stderr?.on("data", () => {});
  p.on("error", (e) => {
    log(`Não consegui impedir a suspensão do PC (${e.message}). Deixe o PC sem dormir nas opções de energia.`);
    if (child === p) child = null;
  });
  p.on("exit", (code) => {
    if (child === p) child = null;
    if (code && code !== 0) log(`Aviso: o bloqueio de suspensão terminou (código ${code}).`);
  });
}

/** Desliga (o Windows volta a poder suspender). */
export function allowSleep(log: (m: string) => void = () => {}): void {
  if (!child) return;
  const p = child;
  child = null;
  try {
    p.kill();
    log("Modo noturno encerrado: o PC pode voltar a suspender normalmente.");
  } catch {
    /* já saiu */
  }
}
