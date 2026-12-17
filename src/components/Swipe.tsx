import { useRef, useState, type ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import clsx from 'clsx';

const OPEN = 96;      // largura do botão revelado
const FULL = 190;     // arrastou até o fim → já pede para excluir

/**
 * Linha que se arrasta para a esquerda para revelar "Excluir".
 * Arrastar um pouco abre o botão; arrastar até o fim já chama a exclusão.
 */
export function SwipeToDelete({ children, onDelete, label = 'Excluir', className }: {
  children: ReactNode; onDelete: () => void | Promise<void>; label?: string; className?: string;
}) {
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const start = useRef<{ x: number; y: number; base: number; axis?: 'x' | 'y' } | null>(null);
  const moved = useRef(false);

  const close = () => setX(0);
  const fire = async () => { close(); await onDelete(); };

  return (
    <div className={clsx('relative overflow-hidden', className)}>
      <button type="button" onClick={fire} aria-label={label} tabIndex={x ? 0 : -1}
        className={clsx('absolute inset-y-0 right-0 flex items-center justify-end gap-1.5 rounded-r-2xl bg-red-500 pr-5 text-sm font-semibold text-white transition-opacity', x === 0 && !drag ? 'opacity-0' : 'opacity-100')}
        style={{ width: Math.max(OPEN, -x) }}>
        <Trash2 className="h-4 w-4" /> {label}
      </button>
      <div
        className={clsx('relative select-none [-webkit-touch-callout:none]', (drag || x !== 0) && 'bg-panel', !drag && 'transition-transform duration-300 ease-[cubic-bezier(.2,.9,.3,1.2)]')}
        style={{ transform: `translateX(${x}px)`, touchAction: 'pan-y' }}
        onPointerDown={(e) => { start.current = { x: e.clientX, y: e.clientY, base: x }; moved.current = false; }}
        onPointerMove={(e) => {
          const s = start.current; if (!s) return;
          const dx = e.clientX - s.x, dy = e.clientY - s.y;
          if (!s.axis) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
          if (s.axis !== 'x') return;
          moved.current = true; setDrag(true);
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
          setX(Math.min(0, Math.max(-FULL - 30, s.base + dx)));
        }}
        onPointerUp={() => {
          const was = start.current; start.current = null; setDrag(false);
          if (!was || was.axis !== 'x') { if (x) { close(); moved.current = true; } return; }
          if (x <= -FULL) fire();
          else setX(x < -OPEN / 2 ? -OPEN : 0);
        }}
        onPointerCancel={() => { start.current = null; setDrag(false); setX(x < -OPEN / 2 ? -OPEN : 0); }}
        onClickCapture={(e) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; } }}
      >
        {children}
      </div>
    </div>
  );
}
