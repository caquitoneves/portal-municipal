import { spawn, type ChildProcess } from "node:child_process";

/**
 * Impede o Windows de suspender o notebook enquanto um lote roda (cerca de
 * 45 min por 10 cidades). Sem dependência nova: um PowerShell filho chama
 * SetThreadExecutionState(ES_CONTINUOUS | ES_SYSTEM_REQUIRED) e fica vivo
 * enquanto o processo do lote existir. Ao encerrar o filho, o Windows retira
 * o pedido sozinho. Em outros sistemas não faz nada.
 */
export function comandoManterAcordado(pidPai: number): string {
  return [
    "Add-Type -Namespace Mencer -Name Energia -MemberDefinition '[DllImport(\"kernel32.dll\")] public static extern uint SetThreadExecutionState(uint f);'",
    // 2147483649 = 0x80000001. No PowerShell 5.1 o literal hexadecimal vira Int32 negativo e a
    // chamada falha em silêncio; em decimal com [uint32] o Windows aceita (retorna o estado anterior).
    "[void][Mencer.Energia]::SetThreadExecutionState([uint32]2147483649)",
    `while (Get-Process -Id ${pidPai} -ErrorAction SilentlyContinue) { Start-Sleep -Seconds 30 }`,
  ].join("; ");
}

export function manterAcordado(plataforma: NodeJS.Platform = process.platform): () => void {
  if (plataforma !== "win32") return () => {};
  let filho: ChildProcess | undefined;
  try {
    filho = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", comandoManterAcordado(process.pid)],
      { stdio: "ignore", windowsHide: true },
    );
    filho.on("error", () => {});
  } catch {
    return () => {};
  }
  return () => {
    filho?.kill();
  };
}
