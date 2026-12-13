import { useEffect, useState } from 'react';

// Milliseconds left until `endsAt` (server time), redrawn every frame so a countdown moves smoothly.
// `offset` is serverNow - Date.now(). While `frozen` the number stops where it is.
export function useRemaining(endsAt, offset = 0, frozen = false) {
  const [left, setLeft] = useState(() => Math.max(0, (endsAt ?? 0) - (Date.now() + offset)));
  useEffect(() => {
    if (endsAt == null) return undefined;
    if (frozen) return undefined;
    let frame;
    const tick = () => {
      setLeft(Math.max(0, endsAt - (Date.now() + offset)));
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [endsAt, offset, frozen]);
  return endsAt == null ? 0 : left;
}
