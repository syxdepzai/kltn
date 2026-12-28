import { useEffect, useRef } from 'react';
import { useThemeStore } from '../../store/themeStore';

interface ArchitecturalGridProps {
  className?: string;
}

interface PeakConfig {
  bx: number;
  by: number;
  amp: number;
  sigma: number;
  ax: number;
  ay: number;
  fx: number;
  fy: number;
  px: number;
  py: number;
}

interface GridTrace {
  axis: 'x' | 'y';
  lineIndex: number;
  pos: number;
  speed: number;
  length: number;
  dir: 1 | -1;
  accent: boolean;
}

interface TrailCell {
  col: number;
  row: number;
  intensity: number;
}

const CELL = 56;
const MAJOR_EVERY = 4;
const HEADER_HEIGHT = 56;
const FIELD_STEP = 22;
const TRACE_COUNT = 5;
const CONTOUR_LEVELS = [-0.15, 0.05, 0.25, 0.45, 0.65, 0.85, 1.05, 1.25, 1.45];

const PEAKS: PeakConfig[] = [
  { bx: 0.14, by: 0.26, amp: 1.32, sigma: 215, ax: 0.045, ay: 0.06, fx: 0.11, fy: 0.08, px: 0.2, py: 1.1 },
  { bx: 0.86, by: 0.34, amp: 1.38, sigma: 230, ax: 0.04, ay: 0.07, fx: 0.09, fy: 0.12, px: 2.1, py: 0.4 },
  { bx: 0.2, by: 0.78, amp: 1.24, sigma: 200, ax: 0.05, ay: 0.045, fx: 0.13, fy: 0.09, px: 4.0, py: 2.7 },
  { bx: 0.8, by: 0.76, amp: 1.28, sigma: 210, ax: 0.045, ay: 0.055, fx: 0.1, fy: 0.11, px: 1.3, py: 3.8 },
];

function interp(a: number, b: number, level: number): number {
  const denom = b - a;
  if (Math.abs(denom) < 1e-6) return 0.5;
  const t = (level - a) / denom;
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

export function ArchitecturalGrid({ className = '' }: ArchitecturalGridProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const theme = useThemeStore((s) => s.theme);

  useEffect(() => {
    const isDark = theme === 'dark';
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = isDark
      ? {
          minorGrid: 'rgba(148, 163, 184, 0.08)',
          majorGrid: 'rgba(148, 163, 184, 0.14)',
          crosshair: 'rgba(148, 163, 184, 0.30)',
          peakGlow0: 'rgba(59, 130, 246, 0.08)',
          peakGlow1: 'rgba(59, 130, 246, 0.03)',
          peakGlow2: 'rgba(59, 130, 246, 0)',
          contourAccent: 'rgba(59, 130, 246, 0.42)',
          contourSlate: 'rgba(148, 163, 184, 0.20)',
          contourBase: 'rgba(148, 163, 184, 0.11)',
          summitRing: 'rgba(59, 130, 246, 0.38)',
          summitDot: 'rgba(59, 130, 246, 0.7)',
          summitCross: 'rgba(148, 163, 184, 0.30)',
          traceAccentRgb: '59, 130, 246',
          traceBaseRgb: '226, 232, 240',
          trailFillRgb: '59, 130, 246',
          trailStrokeRgb: '148, 163, 184',
          cursorTick: 'rgba(59, 130, 246, 0.55)',
        }
      : {
          minorGrid: 'rgba(15, 23, 42, 0.075)',
          majorGrid: 'rgba(15, 23, 42, 0.125)',
          crosshair: 'rgba(15, 23, 42, 0.32)',
          peakGlow0: 'rgba(37, 99, 235, 0.055)',
          peakGlow1: 'rgba(37, 99, 235, 0.022)',
          peakGlow2: 'rgba(37, 99, 235, 0)',
          contourAccent: 'rgba(37, 99, 235, 0.34)',
          contourSlate: 'rgba(15, 23, 42, 0.24)',
          contourBase: 'rgba(15, 23, 42, 0.13)',
          summitRing: 'rgba(37, 99, 235, 0.3)',
          summitDot: 'rgba(37, 99, 235, 0.58)',
          summitCross: 'rgba(15, 23, 42, 0.25)',
          traceAccentRgb: '37, 99, 235',
          traceBaseRgb: '15, 23, 42',
          trailFillRgb: '37, 99, 235',
          trailStrokeRgb: '15, 23, 42',
          cursorTick: 'rgba(37, 99, 235, 0.45)',
        };

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let animId = 0;
    let width = 0;
    let height = 0;
    let originX = 0;
    const originY = HEADER_HEIGHT;
    let centerCol = 0;

    let fCols = 0;
    let fRows = 0;
    let field = new Float32Array(0);
    const peakCoords: Array<{ x: number; y: number; sigma: number }> = PEAKS.map(() => ({
      x: 0,
      y: 0,
      sigma: 200,
    }));

    let traces: GridTrace[] = [];
    const trailCells = new Map<string, TrailCell>();

    const mouse = { x: -9999, y: -9999, active: false };
    const smoothMouse = { x: 0, y: 0 };
    let mouseStrength = 0;

    const getVisibleColRange = () => {
      const minCol = Math.floor((0 - originX) / CELL);
      const maxCol = Math.ceil((width - originX) / CELL);
      return { minCol, maxCol };
    };

    const getVisibleRowRange = () => {
      const minRow = Math.floor((0 - originY) / CELL);
      const maxRow = Math.ceil((height - originY) / CELL);
      return { minRow, maxRow };
    };

    const spawnTrace = (initialSpread = false): GridTrace => {
      const axis: 'x' | 'y' = Math.random() < 0.5 ? 'x' : 'y';
      const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
      const length = 110 + Math.random() * 65;
      const speed = 58 + Math.random() * 37;
      const accent = Math.random() < 0.55;

      if (axis === 'x') {
        const { minRow, maxRow } = getVisibleRowRange();
        const firstVisible = Math.max(0, minRow);
        const lastVisible = Math.max(firstVisible, maxRow);
        const lineIndex = firstVisible + Math.floor(Math.random() * (lastVisible - firstVisible + 1));
        const pos = initialSpread
          ? Math.random() * Math.max(1, width)
          : dir === 1
          ? -length - Math.random() * 140
          : width + Math.random() * 140;
        return { axis, lineIndex, pos, speed, length, dir, accent };
      }

      const { minCol, maxCol } = getVisibleColRange();
      const lineIndex = minCol + 1 + Math.floor(Math.random() * Math.max(1, maxCol - minCol - 1));
      const pos = initialSpread
        ? Math.random() * Math.max(1, height)
        : dir === 1
        ? -length - Math.random() * 140
        : height + Math.random() * 140;
      return { axis, lineIndex, pos, speed, length, dir, accent };
    };

    const drawBaseGrid = () => {
      const { minCol, maxCol } = getVisibleColRange();
      const { minRow, maxRow } = getVisibleRowRange();

      // Minor 1px coordinate grid
      ctx.beginPath();
      for (let c = minCol; c <= maxCol; c++) {
        if (((c - centerCol) % MAJOR_EVERY + MAJOR_EVERY) % MAJOR_EVERY === 0) continue;
        const sx = Math.floor(originX + c * CELL) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
      }
      for (let r = minRow; r <= maxRow; r++) {
        if ((r % MAJOR_EVERY + MAJOR_EVERY) % MAJOR_EVERY === 0) continue;
        const sy = Math.floor(originY + r * CELL) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
      }
      ctx.strokeStyle = palette.minorGrid;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Major 224px coordinate grid
      ctx.beginPath();
      for (let c = minCol; c <= maxCol; c++) {
        if (((c - centerCol) % MAJOR_EVERY + MAJOR_EVERY) % MAJOR_EVERY !== 0) continue;
        const sx = Math.floor(originX + c * CELL) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, height);
      }
      for (let r = minRow; r <= maxRow; r++) {
        if ((r % MAJOR_EVERY + MAJOR_EVERY) % MAJOR_EVERY !== 0) continue;
        const sy = Math.floor(originY + r * CELL) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(width, sy);
      }
      ctx.strokeStyle = palette.majorGrid;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Major intersection registration crosshairs (+)
      const arm = 4.5;
      ctx.beginPath();
      for (let c = minCol; c <= maxCol; c++) {
        if (((c - centerCol) % MAJOR_EVERY + MAJOR_EVERY) % MAJOR_EVERY !== 0) continue;
        const sx = Math.floor(originX + c * CELL) + 0.5;
        for (let r = minRow; r <= maxRow; r++) {
          if ((r % MAJOR_EVERY + MAJOR_EVERY) % MAJOR_EVERY !== 0) continue;
          const sy = Math.floor(originY + r * CELL) + 0.5;
          ctx.moveTo(sx - arm, sy);
          ctx.lineTo(sx + arm, sy);
          ctx.moveTo(sx, sy - arm);
          ctx.lineTo(sx, sy + arm);
        }
      }
      ctx.strokeStyle = palette.crosshair;
      ctx.lineWidth = 1;
      ctx.stroke();
    };

    const drawTopographicField = (t: number) => {
      if (fCols < 2 || fRows < 2) return;

      for (let i = 0; i < PEAKS.length; i++) {
        const pk = PEAKS[i];
        peakCoords[i].x = (pk.bx + pk.ax * Math.sin(t * pk.fx + pk.px)) * width;
        peakCoords[i].y = (pk.by + pk.ay * Math.cos(t * pk.fy + pk.py)) * height;
        peakCoords[i].sigma = pk.sigma;
      }

      // Soft cartographic elevation tint under the 4 drifting peaks
      for (let i = 0; i < peakCoords.length; i++) {
        const pc = peakCoords[i];
        const rad = pc.sigma * 1.45;
        const grad = ctx.createRadialGradient(pc.x, pc.y, 0, pc.x, pc.y, rad);
        grad.addColorStop(0, palette.peakGlow0);
        grad.addColorStop(0.55, palette.peakGlow1);
        grad.addColorStop(1, palette.peakGlow2);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(pc.x, pc.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }

      const cursorSigmaSq2 = 2 * 155 * 155;
      const activeCursorAmp = 0.78 * mouseStrength;

      for (let fr = 0; fr < fRows; fr++) {
        const py = fr * FIELD_STEP;
        const rowOffset = fr * fCols;
        for (let fc = 0; fc < fCols; fc++) {
          const px = fc * FIELD_STEP;

          let val =
            0.22 * Math.sin(0.0045 * px + 0.0032 * py + 0.35 * t) +
            0.16 * Math.cos(0.0035 * px - 0.005 * py - 0.25 * t);

          for (let i = 0; i < PEAKS.length; i++) {
            const pc = peakCoords[i];
            const dx = px - pc.x;
            const dy = py - pc.y;
            const sSq2 = 2 * pc.sigma * pc.sigma;
            val += PEAKS[i].amp * Math.exp(-(dx * dx + dy * dy) / sSq2);
          }

          if (activeCursorAmp > 0.005) {
            const mdx = px - smoothMouse.x;
            const mdy = py - smoothMouse.y;
            val += activeCursorAmp * Math.exp(-(mdx * mdx + mdy * mdy) / cursorSigmaSq2);
          }

          field[rowOffset + fc] = val;
        }
      }

      // Marching squares over 9 elevation levels
      for (let li = 0; li < CONTOUR_LEVELS.length; li++) {
        const level = CONTOUR_LEVELS[li];
        const isAccentIndex = li === 4 || li === 7; // 0.65, 1.25
        const isSlateIndex = li === 2 || li === 5;  // 0.25, 0.85

        ctx.beginPath();
        for (let fr = 0; fr < fRows - 1; fr++) {
          const y0 = fr * FIELD_STEP;
          const y1 = y0 + FIELD_STEP;
          const row0 = fr * fCols;
          const row1 = (fr + 1) * fCols;

          for (let fc = 0; fc < fCols - 1; fc++) {
            const v0 = field[row0 + fc];
            const v1 = field[row0 + fc + 1];
            const v2 = field[row1 + fc + 1];
            const v3 = field[row1 + fc];

            const mask =
              (v0 >= level ? 8 : 0) |
              (v1 >= level ? 4 : 0) |
              (v2 >= level ? 2 : 0) |
              (v3 >= level ? 1 : 0);

            if (mask === 0 || mask === 15) continue;

            const x0 = fc * FIELD_STEP;
            const x1 = x0 + FIELD_STEP;

            const topX = x0 + interp(v0, v1, level) * FIELD_STEP;
            const rightY = y0 + interp(v1, v2, level) * FIELD_STEP;
            const botX = x0 + interp(v3, v2, level) * FIELD_STEP;
            const leftY = y0 + interp(v0, v3, level) * FIELD_STEP;

            switch (mask) {
              case 1:
              case 14:
                ctx.moveTo(x0, leftY);
                ctx.lineTo(botX, y1);
                break;
              case 2:
              case 13:
                ctx.moveTo(botX, y1);
                ctx.lineTo(x1, rightY);
                break;
              case 4:
              case 11:
                ctx.moveTo(topX, y0);
                ctx.lineTo(x1, rightY);
                break;
              case 8:
              case 7:
                ctx.moveTo(topX, y0);
                ctx.lineTo(x0, leftY);
                break;
              case 3:
              case 12:
                ctx.moveTo(x0, leftY);
                ctx.lineTo(x1, rightY);
                break;
              case 6:
              case 9:
                ctx.moveTo(topX, y0);
                ctx.lineTo(botX, y1);
                break;
              case 5: {
                const avg = (v0 + v1 + v2 + v3) * 0.25;
                if (avg >= level) {
                  ctx.moveTo(topX, y0);
                  ctx.lineTo(x0, leftY);
                  ctx.moveTo(botX, y1);
                  ctx.lineTo(x1, rightY);
                } else {
                  ctx.moveTo(topX, y0);
                  ctx.lineTo(x1, rightY);
                  ctx.moveTo(x0, leftY);
                  ctx.lineTo(botX, y1);
                }
                break;
              }
              case 10: {
                const avg = (v0 + v1 + v2 + v3) * 0.25;
                if (avg >= level) {
                  ctx.moveTo(topX, y0);
                  ctx.lineTo(x1, rightY);
                  ctx.moveTo(x0, leftY);
                  ctx.lineTo(botX, y1);
                } else {
                  ctx.moveTo(topX, y0);
                  ctx.lineTo(x0, leftY);
                  ctx.moveTo(botX, y1);
                  ctx.lineTo(x1, rightY);
                }
                break;
              }
            }
          }
        }

        if (isAccentIndex) {
          ctx.lineWidth = 1.35;
          ctx.strokeStyle = palette.contourAccent;
        } else if (isSlateIndex) {
          ctx.lineWidth = 1.35;
          ctx.strokeStyle = palette.contourSlate;
        } else {
          ctx.lineWidth = 1.0;
          ctx.strokeStyle = palette.contourBase;
        }
        ctx.stroke();
      }

      // Cartographic summit markers at peak centers
      for (let i = 0; i < peakCoords.length; i++) {
        const pc = peakCoords[i];

        ctx.beginPath();
        ctx.arc(pc.x, pc.y, 11, 0, Math.PI * 2);
        ctx.strokeStyle = palette.summitRing;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pc.x, pc.y, 2.2, 0, Math.PI * 2);
        ctx.fillStyle = palette.summitDot;
        ctx.fill();

        const inner = 13;
        const outer = 16.5;
        ctx.beginPath();
        ctx.moveTo(pc.x - outer, pc.y);
        ctx.lineTo(pc.x - inner, pc.y);
        ctx.moveTo(pc.x + inner, pc.y);
        ctx.lineTo(pc.x + outer, pc.y);
        ctx.moveTo(pc.x, pc.y - outer);
        ctx.lineTo(pc.x, pc.y - inner);
        ctx.moveTo(pc.x, pc.y + inner);
        ctx.lineTo(pc.x, pc.y + outer);
        ctx.strokeStyle = palette.summitCross;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, width, height);
      drawBaseGrid();
      drawTopographicField(0);
    };

    const setup = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.parentElement?.clientWidth || window.innerWidth;
      height = canvas.parentElement?.clientHeight || window.innerHeight;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      originX = ((width / 2) % CELL) - CELL;
      centerCol = Math.round((width / 2 - originX) / CELL);

      fCols = Math.ceil(width / FIELD_STEP) + 2;
      fRows = Math.ceil(height / FIELD_STEP) + 2;
      field = new Float32Array(fCols * fRows);

      if (!mouse.active) {
        smoothMouse.x = width * 0.5;
        smoothMouse.y = height * 0.5;
      }

      traces = Array.from({ length: TRACE_COUNT }, () => spawnTrace(true));

      if (reducedMotion) {
        drawStaticFrame();
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = e.clientX - rect.left;
      const ny = e.clientY - rect.top;
      if (!mouse.active) {
        smoothMouse.x = nx;
        smoothMouse.y = ny;
      }
      mouse.x = nx;
      mouse.y = ny;
      mouse.active = true;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
      mouse.x = -9999;
      mouse.y = -9999;
    };

    setup();
    window.addEventListener('resize', setup);

    if (reducedMotion) {
      return () => {
        window.removeEventListener('resize', setup);
      };
    }

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('blur', handleMouseLeave);

    let lastTime = performance.now();
    let elapsed = 0;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastTime = performance.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const render = (now: number) => {
      animId = requestAnimationFrame(render);
      if (document.hidden) {
        lastTime = now;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      // Damped mouse position & elevation strength for organic contour wrapping
      const targetStrength = mouse.active ? 1 : 0;
      mouseStrength += (targetStrength - mouseStrength) * Math.min(1, dt * 5);
      if (mouse.active) {
        const lerpPos = Math.min(1, dt * 8);
        smoothMouse.x += (mouse.x - smoothMouse.x) * lerpPos;
        smoothMouse.y += (mouse.y - smoothMouse.y) * lerpPos;
      }

      ctx.clearRect(0, 0, width, height);

      // 1. Base architectural coordinate grid & registration crosshairs
      drawBaseGrid();

      // 2. Sculptural topographic contour field (marching squares)
      drawTopographicField(elapsed);

      // 3. Precision directional telemetry traces gliding along grid axes
      for (let i = 0; i < traces.length; i++) {
        const tr = traces[i];
        tr.pos += tr.speed * tr.dir * dt;

        const outOfBounds =
          tr.axis === 'x'
            ? (tr.dir === 1 && tr.pos > width) || (tr.dir === -1 && tr.pos + tr.length < 0)
            : (tr.dir === 1 && tr.pos > height) || (tr.dir === -1 && tr.pos + tr.length < 0);

        if (outOfBounds) {
          traces[i] = spawnTrace(false);
          continue;
        }

        const peak = tr.accent ? 0.42 : 0.28;
        const headAlpha = tr.accent ? 0.68 : 0.45;
        const rgb = tr.accent ? palette.traceAccentRgb : palette.traceBaseRgb;

        if (tr.axis === 'x') {
          const sy = Math.floor(originY + tr.lineIndex * CELL) + 0.5;
          const x0 = tr.pos;
          const x1 = tr.pos + tr.length;
          const grad = ctx.createLinearGradient(x0, sy, x1, sy);
          if (tr.dir === 1) {
            grad.addColorStop(0, `rgba(${rgb}, 0)`);
            grad.addColorStop(0.75, `rgba(${rgb}, ${peak * 0.72})`);
            grad.addColorStop(1, `rgba(${rgb}, ${peak})`);
          } else {
            grad.addColorStop(0, `rgba(${rgb}, ${peak})`);
            grad.addColorStop(0.25, `rgba(${rgb}, ${peak * 0.72})`);
            grad.addColorStop(1, `rgba(${rgb}, 0)`);
          }
          ctx.beginPath();
          ctx.moveTo(x0, sy);
          ctx.lineTo(x1, sy);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          const headX = tr.dir === 1 ? x1 : x0;
          ctx.beginPath();
          ctx.arc(headX, sy, 2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${headAlpha})`;
          ctx.fill();
        } else {
          const sx = Math.floor(originX + tr.lineIndex * CELL) + 0.5;
          const y0 = tr.pos;
          const y1 = tr.pos + tr.length;
          const grad = ctx.createLinearGradient(sx, y0, sx, y1);
          if (tr.dir === 1) {
            grad.addColorStop(0, `rgba(${rgb}, 0)`);
            grad.addColorStop(0.75, `rgba(${rgb}, ${peak * 0.72})`);
            grad.addColorStop(1, `rgba(${rgb}, ${peak})`);
          } else {
            grad.addColorStop(0, `rgba(${rgb}, ${peak})`);
            grad.addColorStop(0.25, `rgba(${rgb}, ${peak * 0.72})`);
            grad.addColorStop(1, `rgba(${rgb}, 0)`);
          }
          ctx.beginPath();
          ctx.moveTo(sx, y0);
          ctx.lineTo(sx, y1);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          const headY = tr.dir === 1 ? y1 : y0;
          ctx.beginPath();
          ctx.arc(sx, headY, 2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, ${headAlpha})`;
          ctx.fill();
        }
      }

      // 4. Tactile drafting-board cursor cell trail + nearest intersection alignment ticks
      let activeKey: string | null = null;
      if (mouse.active && mouse.y >= originY) {
        const col = Math.floor((mouse.x - originX) / CELL);
        const row = Math.floor((mouse.y - originY) / CELL);
        activeKey = `${col}:${row}`;
        const existing = trailCells.get(activeKey);
        if (existing) {
          existing.intensity = Math.min(1, existing.intensity + dt * 9);
        } else {
          trailCells.set(activeKey, { col, row, intensity: 0.78 });
        }
      }

      const decayFactor = Math.pow(0.08, dt);
      for (const [key, cell] of trailCells.entries()) {
        if (key !== activeKey) {
          cell.intensity *= decayFactor;
          if (cell.intensity < 0.015) {
            trailCells.delete(key);
            continue;
          }
        }
        const x = Math.floor(originX + cell.col * CELL);
        const y = Math.floor(originY + cell.row * CELL);
        ctx.fillStyle = `rgba(${palette.trailFillRgb}, ${0.06 * cell.intensity})`;
        ctx.fillRect(x + 1, y + 1, CELL - 1, CELL - 1);

        ctx.strokeStyle = `rgba(${palette.trailStrokeRgb}, ${0.18 * cell.intensity})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, CELL, CELL);
      }

      if (mouse.active) {
        const nearestCol = Math.round((mouse.x - originX) / CELL);
        const nearestRow = Math.round((mouse.y - originY) / CELL);
        const nx = Math.floor(originX + nearestCol * CELL) + 0.5;
        const ny = Math.floor(originY + nearestRow * CELL) + 0.5;
        const tickArm = 5;
        ctx.beginPath();
        ctx.moveTo(nx - tickArm, ny);
        ctx.lineTo(nx + tickArm, ny);
        ctx.moveTo(nx, ny - tickArm);
        ctx.lineTo(nx, ny + tickArm);
        ctx.strokeStyle = palette.cursorTick;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', setup);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('blur', handleMouseLeave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none block w-full h-full ${className}`}
      aria-hidden="true"
    />
  );
}
