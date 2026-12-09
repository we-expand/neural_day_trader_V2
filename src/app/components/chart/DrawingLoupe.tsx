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
 */

const LOUPE_SIZE = 150; // px na tela
const ZOOM = 4; // fator de ampliação
const OFFSET = 28; // distância do cursor para a caixinha não cobrir o ponto

interface Props {
  targetRef: RefObject<HTMLElement | null>;
  enabled: boolean;
}

export function DrawingLoupe({ targetRef, enabled }: Props) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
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

      // Mira no centro.
      const c = size / 2;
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

    target.addEventListener('mousemove', onMove);
    target.addEventListener('mouseleave', onLeave);
    return () => {
      target.removeEventListener('mousemove', onMove);
      target.removeEventListener('mouseleave', onLeave);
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
  let left = pos.x + OFFSET;
  let top = pos.y - LOUPE_SIZE - OFFSET;
  if (left + LOUPE_SIZE > window.innerWidth) left = pos.x - LOUPE_SIZE - OFFSET;
  if (top < 0) top = pos.y + OFFSET;

  return createPortal(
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
    </div>,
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
