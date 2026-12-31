// Som no proprio Mac quando o motor abre uma posicao de verdade.
//
// Toca direto pelo processo do motor (afplay, nativo do macOS), entao nao
// depende de nenhuma aba do navegador estar aberta nem de estar em foco.
//
// Configuracao (llm-active-brain/.env):
//   MT5_POSITION_OPEN_SOUND=false          desliga (default: ligado no macOS)
//   MT5_POSITION_OPEN_SOUND_FILE=<arquivo> som a tocar (default: Glass.aiff)
//   MT5_POSITION_OPEN_SOUND_VOLUME=1       volume do afplay (0 a 1; default 1)
//
// Falha de som NUNCA derruba o motor nem bloqueia a abertura: o processo roda
// em segundo plano e qualquer erro vira so um aviso no log.

import { spawn } from "node:child_process";

const DEFAULT_SOUND_FILE = "/System/Library/Sounds/Glass.aiff";

export function playPositionOpenSound(): void {
  if (process.platform !== "darwin") return;
  if ((process.env.MT5_POSITION_OPEN_SOUND ?? "true").toLowerCase() === "false") return;

  const file = process.env.MT5_POSITION_OPEN_SOUND_FILE || DEFAULT_SOUND_FILE;
  const volume = process.env.MT5_POSITION_OPEN_SOUND_VOLUME || "1";

  try {
    const child = spawn("afplay", ["-v", volume, file], { stdio: "ignore", detached: true });
    child.on("error", (e) => console.warn(`[positionSound] afplay falhou (ignorado): ${e.message}`));
    child.unref();
  } catch (e) {
    console.warn(`[positionSound] Falha ao tocar som de posicao aberta (ignorado):`, e);
  }
}
