import { useEffect, useRef, useState } from 'react';
import { Eraser, Undo2 } from 'lucide-react';

interface Point {
  x: number;
  y: number;
}

interface Stroke {
  points: Point[];
  width: number;
}

interface HandwritingPadProps {
  resetKey: string;
  rows?: number;
  onChange?: (hasInk: boolean) => void;
}

const ROW_HEIGHT = 38;

export function HandwritingPad({ resetKey, rows = 4, onChange }: HandwritingPadProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const [penSize, setPenSize] = useState<number>(2.5);
  const [isEmpty, setIsEmpty] = useState(true);

  const paint = () => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(240, wrap.clientWidth);
    const height = ROW_HEIGHT * rows;

    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const isDark = document.documentElement.classList.contains('dark');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // 纸面底色与横格
    ctx.fillStyle = isDark ? '#1C1C1E' : '#FCFBF8';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(29,29,31,0.09)';
    ctx.lineWidth = 1;
    for (let y = ROW_HEIGHT; y < height; y += ROW_HEIGHT) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
      ctx.stroke();
    }

    // 左侧装订线
    ctx.strokeStyle = isDark ? 'rgba(255,69,58,0.22)' : 'rgba(215,0,21,0.16)';
    ctx.beginPath();
    ctx.moveTo(28.5, 0);
    ctx.lineTo(28.5, height);
    ctx.stroke();

    // 平滑二次贝塞尔笔迹
    ctx.strokeStyle = isDark ? '#F5F5F7' : '#1D1D1F';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (const stroke of strokesRef.current) {
      const pts = stroke.points;
      if (!pts.length) continue;
      ctx.lineWidth = stroke.width;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 1) {
        ctx.lineTo(pts[0].x + 0.15, pts[0].y + 0.15);
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const midX = (pts[i].x + pts[i + 1].x) / 2;
          const midY = (pts[i].y + pts[i + 1].y) / 2;
          ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
      }
      ctx.stroke();
    }
  };

  useEffect(() => {
    strokesRef.current = [];
    activeStrokeRef.current = null;
    setIsEmpty(true);
    onChange?.(false);
    paint();

    const ro = new ResizeObserver(() => paint());
    if (wrapRef.current) ro.observe(wrapRef.current);

    const mo = new MutationObserver(() => paint());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    return () => {
      ro.disconnect();
      mo.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetKey, rows]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handleDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const stroke: Stroke = { points: [getPoint(e)], width: penSize };
    activeStrokeRef.current = stroke;
    strokesRef.current.push(stroke);
    if (isEmpty) {
      setIsEmpty(false);
      onChange?.(true);
    }
    paint();
  };

  const handleMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(getPoint(e));
    paint();
  };

  const handleUp = () => {
    activeStrokeRef.current = null;
    paint();
  };

  const handleUndo = () => {
    strokesRef.current.pop();
    const nowEmpty = strokesRef.current.length === 0;
    setIsEmpty(nowEmpty);
    onChange?.(!nowEmpty);
    paint();
  };

  const handleClear = () => {
    strokesRef.current = [];
    setIsEmpty(true);
    onChange?.(false);
    paint();
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div
          className="inline-flex items-center gap-0.5 rounded-[10px] p-0.5 bg-[var(--surface-grouped)]"
          role="group"
          aria-label="笔触粗细"
        >
          {[
            { label: '细笔', v: 1.8 },
            { label: '标准', v: 2.5 },
            { label: '粗笔', v: 4.2 },
          ].map((opt) => (
            <button
              key={opt.label}
              type="button"
              onClick={() => setPenSize(opt.v)}
              className={`px-3 py-1 text-xs font-medium rounded-[8px] transition-colors whitespace-nowrap shrink-0 apple-focus ${
                penSize === opt.v
                  ? 'bg-[var(--surface-primary)] text-[var(--label-primary)] shadow-[var(--shadow-control)]'
                  : 'text-[var(--label-secondary)] hover:text-[var(--label-primary)]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={isEmpty}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] text-[var(--label-primary)] disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0 apple-focus"
          >
            <Undo2 className="w-3.5 h-3.5" />
            撤销
          </button>
          <button
            type="button"
            onClick={handleClear}
            disabled={isEmpty}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[8px] bg-[var(--surface-primary)] border border-[var(--separator-hairline)] text-[var(--label-primary)] disabled:opacity-40 transition-opacity whitespace-nowrap shrink-0 apple-focus"
          >
            <Eraser className="w-3.5 h-3.5" />
            清空
          </button>
        </div>
      </div>

      <div
        ref={wrapRef}
        className="overflow-hidden rounded-[12px] border border-[var(--separator-hairline)] touch-none select-none"
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handleDown}
          onPointerMove={handleMove}
          onPointerUp={handleUp}
          onPointerLeave={handleUp}
          onPointerCancel={handleUp}
          className="block cursor-crosshair"
        />
      </div>
    </div>
  );
}
