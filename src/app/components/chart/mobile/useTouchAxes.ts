import { useEffect, type RefObject } from 'react';

/**
 * Esticar os eixos com o dedo. A klinecharts 9.8.10 só implementa isso com MOUSE:
 * no toque, os eixos não fazem nada (ver Event.prototype.touchStartEvent/touchMoveEvent
 * em node_modules/klinecharts). Usa API interna (`getDrawPaneById`, `setRange`) --
 * a versão está fixada no package.json; revisar ao atualizar a lib.
 *
 * - Régua de preço: arrastar para cima amplia, para baixo comprime. Toque duplo volta ao automático.
 * - Régua de tempo: arrastar para a direita alarga os candles, para a esquerda aproxima mais candles.
 * - Corpo do gráfico: depois de esticar o preço, arrastar na vertical move a escala.
 */
export function useTouchAxes(containerRef: RefObject<HTMLDivElement | null>, chartRef: RefObject<any>) {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    type Gesture =
      | { kind: 'price'; axis: any; y: number; from: number; to: number }
      | { kind: 'time'; x: number; barSpace: number; offsetRight: number }
      | { kind: 'pan'; axis: any; y: number; from: number; to: number; height: number }
      | { kind: 'draw'; overlay: any; paneId: string; moved: boolean };

    // 📱 2026-12-04 (Cleber: "na Expansão de Fibonacci, ao tocar na bolinha de cima e arrastar, ela não vai para a direita"):
    // com um desenho em andamento, a klinecharts só move o ponto pendente com MOUSE (mouseMoveEvent). No toque, arrastar
    // virava rolagem do gráfico e o ponto ficava preso. Aqui o arraste leva o ponto pendente junto do dedo e, ao soltar,
    // fixa o ponto (mesmo efeito do clique), avançando o desenho ou concluindo-o.
    const progressOverlay = (chart: any): { overlay: any; paneId: string } | null => {
      try {
        const info = chart.getChartStore().getOverlayStore().getProgressInstanceInfo();
        const overlay = info?.instance;
        if (!overlay || !overlay.isDrawing() || overlay.isStart()) return null;
        return { overlay, paneId: info.paneId };
      } catch { return null; }
    };
    const fingerToPoint = (chart: any, paneId: string, x: number, y: number) => {
      const main = chart.getDom(paneId, 'main');
      if (!main) return null;
      const r = main.getBoundingClientRect();
      const res = chart.convertFromPixel([{ x: x - r.left, y: y - r.top }], { paneId });
      const pt = Array.isArray(res) ? res[0] : res;
      return pt && typeof pt.value === 'number' ? pt : null;
    };

    let gesture: Gesture | null = null;
    let lastAxisTap = { time: 0, paneId: '' };

    const inside = (el: Element | null | undefined, x: number, y: number) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    };

    const applyRange = (axis: any, from: number, to: number) => {
      const realFrom = axis.convertToRealValue(from);
      const realTo = axis.convertToRealValue(to);
      axis.setRange({ from, to, range: to - from, realFrom, realTo, realRange: realTo - realFrom });
      chartRef.current?.adjustPaneViewport(false, true, true, true);
    };

    const onStart = (e: TouchEvent) => {
      gesture = null;
      const chart = chartRef.current;
      if (!chart || e.touches.length !== 1) return;
      const { clientX: x, clientY: y } = e.touches[0];

      const prog = progressOverlay(chart);
      if (prog && inside(chart.getDom(prog.paneId, 'main'), x, y)) {
        gesture = { kind: 'draw', overlay: prog.overlay, paneId: prog.paneId, moved: false };
        return; // o toque simples continua com a lib (marca o ponto como antes)
      }

      if (inside(chart.getDom('x_axis_pane'), x, y)) {
        const offsetRight = chart.getChartStore().getTimeScaleStore().getOffsetRightDistance();
        gesture = { kind: 'time', x, barSpace: chart.getBarSpace(), offsetRight };
        e.stopPropagation();
        return;
      }

      for (const pane of chart.getAllDrawPanes()) {
        const paneId: string = pane.getId();
        if (paneId === 'x_axis_pane') continue;
        const axis = pane.getAxisComponent();
        const range = axis.getRange?.();
        if (!range) continue;

        if (inside(chart.getDom(paneId, 'yAxis'), x, y)) {
          const now = Date.now();
          if (now - lastAxisTap.time < 300 && lastAxisTap.paneId === paneId) {
            axis.setAutoCalcTickFlag(true);
            chart.adjustPaneViewport(false, true, true, true);
          } else {
            gesture = { kind: 'price', axis, y, from: range.from, to: range.to };
          }
          lastAxisTap = { time: now, paneId };
          e.stopPropagation();
          return;
        }

        const main = chart.getDom(paneId, 'main');
        if (paneId === 'candle_pane' && !axis.getAutoCalcTickFlag() && inside(main, x, y)) {
          // Sem stopPropagation: o arraste horizontal continua sendo da própria lib.
          gesture = { kind: 'pan', axis, y, from: range.from, to: range.to, height: main.clientHeight };
          return;
        }
      }
    };

    const onMove = (e: TouchEvent) => {
      const chart = chartRef.current;
      if (!gesture || !chart) return;
      if (e.touches.length !== 1) { gesture = null; return; }
      const { clientX: x, clientY: y } = e.touches[0];
      e.preventDefault();

      if (gesture.kind === 'draw') {
        const pt = fingerToPoint(chart, gesture.paneId, x, y);
        if (pt) {
          gesture.overlay.eventMoveForDrawing(pt);
          gesture.moved = true;
          chart.updatePane?.(1);
        }
        e.stopPropagation(); // não deixa a lib rolar o gráfico
        return;
      }

      if (gesture.kind === 'time') {
        chart.setBarSpace(gesture.barSpace * Math.exp((x - gesture.x) / 200));
        // Mantém a margem direita em pixels: sem isso ela cresce junto e empurra os candles para fora.
        chart.setOffsetRightDistance(gesture.offsetRight);
        e.stopPropagation();
        return;
      }

      const { from, to } = gesture;
      if (gesture.kind === 'price') {
        const half = ((to - from) * Math.exp((y - gesture.y) / 180)) / 2;
        const middle = (from + to) / 2;
        applyRange(gesture.axis, middle - half, middle + half);
        e.stopPropagation();
      } else {
        const shift = ((to - from) * (y - gesture.y)) / Math.max(1, gesture.height);
        applyRange(gesture.axis, from + shift, to + shift);
      }
    };

    const onEnd = (e: TouchEvent) => {
      const g = gesture;
      gesture = null;
      if (!g || g.kind !== 'draw' || !g.moved) return;
      const chart = chartRef.current;
      if (!chart) return;
      e.stopPropagation(); // arraste já tratado: a lib não deve ver isto como toque
      try {
        const overlay = g.overlay;
        overlay.nextStep();
        if (!overlay.isDrawing()) {
          chart.getChartStore().getOverlayStore().progressInstanceComplete();
          overlay.onDrawEnd?.({ overlay, figureKey: '', figureIndex: overlay.points.length - 1 });
        }
        chart.updatePane?.(1);
      } catch (err) {
        console.warn('[useTouchAxes] não foi possível fixar o ponto do desenho:', err);
      }
    };

    container.addEventListener('touchstart', onStart, { capture: true, passive: true });
    container.addEventListener('touchmove', onMove, { capture: true, passive: false });
    container.addEventListener('touchend', onEnd, { capture: true });
    container.addEventListener('touchcancel', onEnd, { capture: true });
    return () => {
      container.removeEventListener('touchstart', onStart, { capture: true });
      container.removeEventListener('touchmove', onMove, { capture: true });
      container.removeEventListener('touchend', onEnd, { capture: true });
      container.removeEventListener('touchcancel', onEnd, { capture: true });
    };
  }, [containerRef, chartRef]);
}
