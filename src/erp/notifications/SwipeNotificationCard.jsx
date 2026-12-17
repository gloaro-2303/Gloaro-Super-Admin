import { useRef, useState } from 'react';
import { CheckCheck, Trash2 } from 'lucide-react';

const THRESHOLD = 110;

/**
 * Notification card that can be dragged (touch, pen or mouse): right marks it read, left
 * deletes it. A plain click opens it. A drag never counts as a click.
 */
export function SwipeNotificationCard({ children, onOpen, onRead, onDelete }) {
  const [dx, setDx] = useState(0);
  const [leaving, setLeaving] = useState(0); // -1 left, 1 right
  const start = useRef(null);
  const dragged = useRef(false);

  const finish = (direction) => {
    setLeaving(direction);
    setDx(direction * (window.innerWidth || 800));
    setTimeout(() => (direction > 0 ? onRead() : onDelete()), 180);
  };

  const onPointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    start.current = { x: event.clientX, y: event.clientY, id: event.pointerId, locked: null };
    dragged.current = false;
  };

  const onPointerMove = (event) => {
    const s = start.current;
    if (!s || s.id !== event.pointerId) return;
    const mx = event.clientX - s.x;
    const my = event.clientY - s.y;
    if (s.locked === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) {
      // Mostly sideways: this is a swipe. Mostly up/down: let the page scroll.
      s.locked = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (s.locked === 'x') event.currentTarget.setPointerCapture?.(event.pointerId);
    }
    if (s.locked !== 'x') return;
    dragged.current = true;
    setDx(mx);
  };

  const onPointerUp = () => {
    const s = start.current;
    start.current = null;
    if (!s || s.locked !== 'x') return;
    if (dx > THRESHOLD) finish(1);
    else if (dx < -THRESHOLD) finish(-1);
    else setDx(0);
  };

  const onClick = () => {
    if (dragged.current) {
      dragged.current = false;
      return;
    }
    onOpen();
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onOpen();
    }
  };

  const showRead = dx > 0;
  const progress = Math.min(1, Math.abs(dx) / THRESHOLD);

  return (
    <div className="relative overflow-hidden rounded-2xl">
      <div
        aria-hidden
        className={`absolute inset-0 flex items-center px-5 text-sm font-semibold text-white ${showRead ? 'justify-start bg-[#16A34A]' : 'justify-end bg-[#DC2626]'}`}
        style={{ opacity: dx === 0 ? 0 : 0.35 + progress * 0.65 }}
      >
        {showRead ? (
          <span className="flex items-center gap-2"><CheckCheck size={18} /> Mark read</span>
        ) : (
          <span className="flex items-center gap-2">Delete <Trash2 size={18} /></span>
        )}
      </div>
      <div
        role="button"
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { start.current = null; setDx(0); }}
        onClick={onClick}
        onKeyDown={onKeyDown}
        className="relative cursor-pointer select-none touch-pan-y"
        style={{
          transform: `translateX(${dx}px)`,
          transition: start.current && !leaving ? 'none' : 'transform 180ms ease',
        }}
      >
        {children}
      </div>
    </div>
  );
}
