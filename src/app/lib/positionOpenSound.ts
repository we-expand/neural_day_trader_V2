// Som tocado quando a LLM (llm-active-brain) abre uma posicao nova de verdade.
//
// Dois caminhos, escolhidos na hora de tocar:
//  - Janela do app com foco: beep curto via Web Audio API (sem asset extra).
//  - Sem foco (outra janela do navegador, outro app, ou o navegador em segundo
//    plano): aviso do sistema operacional (Notification API). O proprio sistema
//    toca o som, entao ele e ouvido mesmo com o app fora da tela. Exige
//    permissao, pedida uma vez ao ligar o toggle em Configuracoes > Geral.
//    Se a permissao nao existir, cai no beep.
//
// Preferencia do usuario persiste em localStorage, mesmo padrao dos toggles de
// TradingContext.tsx.

const STORAGE_KEY = 'neural_position_open_sound_enabled';

export function isPositionOpenSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const stored = window.localStorage.getItem(STORAGE_KEY);
  // Default ligado -- feature nova, opt-out.
  return stored === null ? true : stored === 'true';
}

export function setPositionOpenSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEY, String(enabled));
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioContext) sharedAudioContext = new Ctor();
  return sharedAudioContext;
}

function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

// Precisa vir de um clique do usuario (o navegador so mostra o pedido com gesto).
// Chamado pelo toggle em Configuracoes.
export async function requestPositionOpenNotificationPermission(): Promise<string> {
  if (!notificationsSupported()) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

// Dois tons curtos ascendentes ("ding-ding"). Volume alto o bastante pra ser
// ouvido com a janela em segundo plano ou com o som ambiente, sem ser agressivo.
function playBeep(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();

  const now = ctx.currentTime;
  const notes: Array<{ freq: number; start: number; duration: number }> = [
    { freq: 880, start: 0, duration: 0.14 },
    { freq: 1320, start: 0.11, duration: 0.22 },
  ];

  for (const note of notes) {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.value = note.freq;

    const startAt = now + note.start;
    const endAt = startAt + note.duration;
    gain.gain.setValueAtTime(0, startAt);
    gain.gain.linearRampToValueAtTime(0.5, startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, endAt);

    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(startAt);
    oscillator.stop(endAt + 0.02);
  }
}

// Retorna true se o aviso foi mostrado (o sistema toca o som).
function showOpenNotification(details?: { symbol?: string | null; message?: string }): boolean {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false;
  const symbol = details?.symbol ?? '';
  const message = (details?.message ?? '').slice(0, 140);
  try {
    const n = new Notification(`IA abriu posicao${symbol ? ` em ${symbol}` : ''}`, {
      body: message || 'Nova posicao aberta pelo LLM Brain.',
      silent: false,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch (e) {
    console.warn('[positionOpenSound] Falha ao mostrar aviso do sistema (usando beep):', e);
    return false;
  }
}

export function playPositionOpenSound(details?: { symbol?: string | null; message?: string }): void {
  if (!isPositionOpenSoundEnabled()) return;
  try {
    const focused = typeof document !== 'undefined' && document.hasFocus();
    if (!focused && showOpenNotification(details)) return;
    playBeep();
  } catch (e) {
    console.warn('[positionOpenSound] Falha ao tocar som de posicao aberta (ignorado):', e);
  }
}
