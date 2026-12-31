import { useEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';

/**
 * Lupa para acertar pontos de desenho (Fibonacci, tendência, etc.).
 *
 * Quando uma ferramenta de desenho está ativa, uma caixinha segue o cursor
 * sobre o gráfico e mostra a região ampliada embaixo dele, com uma mira no
 * centro. Ela copia os canvases reais do gráfico (candles + desenhos já feitos),
 * então vê exatamente o que o usuário vê, só que maior.
 *
 * Só leitura: não intercepta clique (pointer-events: none) e não altera o gráfico.
 *
 * 2026-12-17 (Cleber: "a lupa que eu quero enxergar o início do candle, bem o início do candle"):
 *  - aparece também ao ARRASTAR um ponto de desenho já feito (forceVisible) e no toque do celular;
 *  - zoom maior (5x);
 *  - marca, por cima da imagem ampliada, as linhas de ABERTURA (início do candle, destacada), máxima,
 *    mínima e fechamento do candle sob o cursor, com o preço exato numa faixa embaixo da lupa.
 *    Os valores vêm do candle real do gráfico (inspect), nunca estimados pela imagem.
 */

const LOUPE_SIZE = 150; // px na tela
const ZOOM = 5; // fator de ampliação
const OFFSET = 28; // distância do cursor para a caixinha não cobrir o ponto

const TOUCH_OFFSET = 70; // no toque, a lupa sobe mais para o dedo não cobrir

/** Candle sob o cursor, lido do dado real do gráfico. `levelY` = posição (clientY) de cada nível na tela. */
export interface LoupeInspect {
  open: number;
  high: number;
  low: number;
  close: number;
  price: number;
  decimals: number;
  levelY: { open?: number; high?: number; low?: number; close?: number };
}

interface Props {
  targetRef: RefObject<HTMLElement | null>;
  enabled: boolean;
  /** Mostra a lupa mesmo sem ferramenta ativa (ex.: arrastando o ponto de um desenho já feito). */
  forceVisible?: boolean;
  inspect?: (clientX: number, clientY: number) => LoupeInspect | null;
}

const LEVELS: Array<{ key: keyof LoupeInspect['levelY']; label: string; color: string; width: number }> = [
  { key: 'open', label: 'ABERTURA', color: 'rgba(0, 229, 255, 0.95)', width: 2 },
  { key: 'high', label: 'MÁX', color: 'rgba(120, 255, 120, 0.8)', width: 1 },
  { key: 'low', label: 'MÍN', color: 'rgba(255, 120, 120, 0.8)', width: 1 },
  { key: 'close', label: 'FECH', color: 'rgba(255, 255, 255, 0.7)', width: 1 },
];

export function DrawingLoupe({ targetRef, enabled: enabledProp, forceVisible = false, inspect }: Props) {
  const enabled = enabledProp || forceVisible;
  const [pos, setPos] = useState<{ x: number; y: number; touch?: boolean } | null>(null);
  const [info, setInfo] = useState<LoupeInspect | null>(null);
  const inspectRef = useRef(inspect);
  inspectRef.current = inspect;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const frameRef = useRef<number | null>(null);
  const drawRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const target = targetRef.current;
    if (!enabled || !target) {
      setPos(null);
      pointerRef.current = null;
      return;
    }

    const draw = () => {
      frameRef.current = null;
      const p = pointerRef.current;
      const canvas = canvasRef.current;
      if (!p || !canvas) return;

      const dpr = window.devicePixelRatio || 1;
      const size = LOUPE_SIZE * dpr;
      if (canvas.width !== size) {
        canvas.width = size;
        canvas.height = size;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, size, size);

      // Copia cada canvas do gráfico que está sob o cursor, na ordem de desenho.
      const sources = Array.from(target.querySelectorAll('canvas')) as HTMLCanvasElement[];
      for (const src of sources) {
        const rect = src.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (p.x < rect.left || p.x > rect.right || p.y < rect.top || p.y > rect.bottom) continue;
        const sx = src.width / rect.width;
        const sy = src.height / rect.height;
        const cx = (p.x - rect.left) * sx; // centro da mira no canvas de origem
        const cy = (p.y - rect.top) * sy;
        const halfW = ((LOUPE_SIZE / ZOOM) / 2) * sx;
        const halfH = ((LOUPE_SIZE / ZOOM) / 2) * sy;
        try {
          ctx.drawImage(src, cx - halfW, cy - halfH, halfW * 2, halfH * 2, 0, 0, size, size);
        } catch {
          // canvas ainda sem conteúdo utilizável: ignora esta camada
        }
      }

      // Níveis do candle sob o cursor (dado real): abertura destacada.
      const c = size / 2;
      const insp = inspectRef.current?.(p.x, p.y) ?? null;
      if (insp) {
        ctx.save();
        ctx.font = `${Math.round(9 * dpr)}px sans-serif`;
        for (const lv of LEVELS) {
          const ly = insp.levelY[lv.key];
          if (ly == null || !Number.isFinite(ly)) continue;
          const y = c + (ly - p.y) * ZOOM * dpr;
          if (y < 0 || y > size) continue;
          ctx.strokeStyle = lv.color;
          ctx.lineWidth = lv.width * dpr;
          ctx.setLineDash(lv.key === 'open' ? [] : [4 * dpr, 3 * dpr]);
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(size, y);
          ctx.stroke();
          ctx.fillStyle = lv.color;
          ctx.fillText(lv.label, 14 * dpr, y - 3 * dpr);
        }
        ctx.restore();
      }
      setInfo(insp);

      // Mira no centro.
      ctx.strokeStyle = 'rgba(255, 210, 0, 0.95)';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.beginPath();
      ctx.moveTo(c, 0); ctx.lineTo(c, size);
      ctx.moveTo(0, c); ctx.lineTo(size, c);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(c, c, 6 * dpr, 0, Math.PI * 2);
      ctx.stroke();
    };

    drawRef.current = draw;
    const schedule = () => {
      if (frameRef.current == null) frameRef.current = requestAnimationFrame(draw);
    };

    const onMove = (ev: MouseEvent) => {
      pointerRef.current = { x: ev.clientX, y: ev.clientY };
      setPos({ x: ev.clientX, y: ev.clientY });
      schedule();
    };
    const onLeave = () => {
      pointerRef.current = null;
      setPos(null);
    };
    const onTouch = (ev: TouchEvent) => {
      const t = ev.touches[0];
      if (!t) return;
      pointerRef.current = { x: t.clientX, y: t.clientY };
      setPos({ x: t.clientX, y: t.clientY, touch: true });
      schedule();
    };

    target.addEventListener('mousemove', onMove);
    target.addEventListener('mouseleave', onLeave);
    target.addEventListener('touchstart', onTouch, { passive: true });
    target.addEventListener('touchmove', onTouch, { passive: true });
    target.addEventListener('touchend', onLeave);
    target.addEventListener('touchcancel', onLeave);
    return () => {
      target.removeEventListener('mousemove', onMove);
      target.removeEventListener('mouseleave', onLeave);
      target.removeEventListener('touchstart', onTouch);
      target.removeEventListener('touchmove', onTouch);
      target.removeEventListener('touchend', onLeave);
      target.removeEventListener('touchcancel', onLeave);
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
      drawRef.current = null;
    };
  }, [enabled, targetRef]);

  // A caixinha só existe depois do primeiro movimento: quando ela monta o canvas,
  // desenha o quadro atual (o desenho agendado no mousemove pode ter rodado antes).
  useEffect(() => {
    if (!pos || !enabled) return;
    const id = requestAnimationFrame(() => drawRef.current?.());
    return () => cancelAnimationFrame(id);
  }, [pos, enabled]);

  if (!enabled || !pos) return null;

  // Posiciona acima e à direita do cursor; inverte se sair da tela.
  const STRIP_H = info ? 34 : 0;
  const vOffset = pos.touch ? TOUCH_OFFSET : OFFSET;
  let left = pos.x + OFFSET;
  let top = pos.y - LOUPE_SIZE - STRIP_H - vOffset;
  if (left + LOUPE_SIZE > window.innerWidth) left = pos.x - LOUPE_SIZE - OFFSET;
  if (left < 0) left = 4;
  if (top < 0) top = pos.y + vOffset;
  const fmt = (v: number) => (info ? v.toFixed(info.decimals) : String(v));

  return createPortal(
    <>
    <div
      style={{
        position: 'fixed',
        left,
        top,
        width: LOUPE_SIZE,
        height: LOUPE_SIZE,
        borderRadius: '50%',
        overflow: 'hidden',
        border: '2px solid rgba(255, 210, 0, 0.9)',
        boxShadow: '0 4px 16px rgba(0,0,0,0.6)',
        pointerEvents: 'none',
        zIndex: 300,
        background: '#000',
      }}
      aria-hidden="true"
    >
      <LoupeCanvas canvasRef={canvasRef} />
    </div>
    {info && (
      <div
        style={{
          position: 'fixed',
          left: left - 30,
          top: top + LOUPE_SIZE + 4,
          width: LOUPE_SIZE + 60,
          pointerEvents: 'none',
          zIndex: 300,
          background: 'rgba(0,0,0,0.85)',
          border: '1px solid rgba(255, 210, 0, 0.6)',
          borderRadius: 6,
          padding: '2px 6px',
          fontSize: 10,
          lineHeight: '14px',
          color: '#ddd',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
          textAlign: 'center',
        }}
        aria-hidden="true"
      >
        <div><span style={{ color: 'rgb(0,229,255)', fontWeight: 700 }}>Abertura {fmt(info.open)}</span> · Cursor {fmt(info.price)}</div>
        <div>Máx {fmt(info.high)} · Mín {fmt(info.low)} · Fech {fmt(info.close)}</div>
      </div>
    )}
    </>,
    document.body,
  );
}

/** Canvas da lupa; o redesenho é disparado pelo efeito que observa a posição. */
function LoupeCanvas({ canvasRef }: { canvasRef: RefObject<HTMLCanvasElement | null> }) {
  return (
    <canvas
      ref={canvasRef}
      style={{ width: LOUPE_SIZE, height: LOUPE_SIZE, display: 'block' }}
    />
  );
}
