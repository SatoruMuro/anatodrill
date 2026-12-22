import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';

type Point = { x: number; y: number };
type View = Point & { scale: number };
type Gesture = Point & { span: number; count: number };
const initial: View = { scale: 1, x: 0, y: 0 };
const steps = [1, 1.5, 2, 3, 4, 6, 8, 12];

function clamp(value: number, limit: number) {
  return Math.max(-limit, Math.min(limit, value));
}

// Image and labels share one transform. The label circles themselves stay readable at any zoom.
export function ZoomableImage({ children, target }: { children: ReactNode; target?: Point }) {
  const frame = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const previous = useRef<Gesture | null>(null);
  const suppressClick = useRef(false);
  const followTarget = useRef(true);
  const current = useRef(initial);
  const [view, setView] = useState(initial);
  const [onlyTarget, setOnlyTarget] = useState(false);

  function move(scale: number, x: number, y: number) {
    const box = frame.current!;
    const image = layer.current!;
    const next = {
      scale,
      x: clamp(x, Math.max(0, (image.offsetWidth * scale - box.clientWidth) / 2)),
      y: clamp(y, Math.max(0, (image.offsetHeight * scale - box.clientHeight) / 2)),
    };
    if (scale === 1) followTarget.current = true;
    current.current = next;
    setView(next);
  }

  function zoomTo(scale: number) {
    const { x, y, scale: before } = current.current;
    if (target && followTarget.current) {
      // Center on the visible question number, never on a hidden answer.
      move(scale, (0.5 - target.x) * layer.current!.offsetWidth * scale,
        (0.5 - target.y) * layer.current!.offsetHeight * scale);
    } else {
      move(scale, x * scale / before, y * scale / before);
    }
  }

  function gesture(point: Gesture) {
    const last = previous.current;
    previous.current = point;
    if (!last || point.count !== last.count) return;
    const { x, y, scale } = current.current;
    const next = Math.max(1, Math.min(12, last.span ? scale * point.span / last.span : scale));
    if (next === 1 && scale === 1) return;
    followTarget.current = false;
    const rect = frame.current!.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    if (last.span || Math.hypot(point.x - last.x, point.y - last.y) > 1) suppressClick.current = true;
    move(next, point.x - cx - (last.x - cx - x) * next / scale,
      point.y - cy - (last.y - cy - y) * next / scale);
  }

  useLayoutEffect(() => {
    const box = frame.current!;
    const image = layer.current!.querySelector('img')!;
    function fit() {
      if (!image.naturalWidth) return;
      box.style.setProperty('--ratio', String(image.naturalWidth / image.naturalHeight));
      const { scale, x, y } = current.current;
      if (target && followTarget.current) zoomTo(scale);
      else move(scale, x, y);
    }
    function touch(event: TouchEvent) {
      const [a, b] = event.touches;
      if (event.type === 'touchstart' && !previous.current) suppressClick.current = false;
      if (event.type !== 'touchmove') previous.current = null;
      if (!a) return;
      if (b) suppressClick.current = true;
      if (event.type === 'touchmove' && (b || current.current.scale > 1) && event.cancelable) {
        event.preventDefault();
      }
      gesture(b ? {
        x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
        span: Math.hypot(b.clientX - a.clientX, b.clientY - a.clientY), count: 2,
      } : { x: a.clientX, y: a.clientY, span: 0, count: 1 });
    }
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    image.addEventListener('load', fit);
    fit();
    const events = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const;
    for (const type of events) box.addEventListener(type, touch, { passive: type !== 'touchmove' });
    return () => {
      observer.disconnect();
      image.removeEventListener('load', fit);
      for (const type of events) box.removeEventListener(type, touch);
    };
  }, []);

  const { scale, x, y } = view;
  return (
    <div className="image-question">
      <div
        className={scale > 1 ? 'zoom-frame enlarged' : 'zoom-frame'}
        ref={frame}
        tabIndex={scale > 1 ? 0 : -1}
        role="group"
        aria-label="問題画像。拡大中はドラッグまたは矢印キーで移動"
        onKeyDown={(event) => {
          const dx = event.key === 'ArrowLeft' ? 56 : event.key === 'ArrowRight' ? -56 : 0;
          const dy = event.key === 'ArrowUp' ? 56 : event.key === 'ArrowDown' ? -56 : 0;
          if (scale > 1 && (dx || dy)) {
            event.preventDefault();
            followTarget.current = false;
            move(scale, x + dx, y + dy);
          }
        }}
        onPointerDown={(event) => {
          if (event.pointerType === 'touch' || event.button !== 0) return;
          suppressClick.current = false;
          if (scale === 1) return;
          (event.target as Element).setPointerCapture(event.pointerId);
          previous.current = { x: event.clientX, y: event.clientY, span: 0, count: 1 };
        }}
        onPointerMove={(event) => {
          if (event.pointerType !== 'touch' && previous.current && event.buttons === 1) {
            gesture({ x: event.clientX, y: event.clientY, span: 0, count: 1 });
          }
        }}
        onLostPointerCapture={(event) => {
          if (event.pointerType !== 'touch') previous.current = null;
        }}
        onDragStart={(event) => event.preventDefault()}
        onClickCapture={(event) => {
          if (suppressClick.current && event.detail) event.stopPropagation();
        }}
      >
        <div
          className={onlyTarget ? 'zoom-layer only-target' : 'zoom-layer'}
          ref={layer}
          style={{ transform: `translate(${x}px, ${y}px) scale(${scale})`, '--pin-scale': 1 / scale } as CSSProperties}
        >
          {children}
        </div>
      </div>
      <div className="zoom-tools" role="group" aria-label="画像の拡大縮小">
        <button type="button" aria-label="縮小" disabled={scale <= 1}
          onClick={() => zoomTo([...steps].reverse().find(n => n < scale) ?? 1)}>−</button>
        <output>{Number(scale.toFixed(1))}倍</output>
        <button type="button" aria-label="拡大" disabled={scale >= 12}
          onClick={() => zoomTo(steps.find(n => n > scale) ?? 12)}>＋</button>
        <button type="button" disabled={scale === 1} onClick={() => zoomTo(1)}>全体</button>
        {target && (
          <button type="button" aria-pressed={onlyTarget} onClick={() => setOnlyTarget(!onlyTarget)}>
            対象のみ
          </button>
        )}
      </div>
    </div>
  );
}
