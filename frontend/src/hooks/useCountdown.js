import { useCallback, useEffect, useState } from 'react';

// Counts down once per second. Used by the landing preview and, later, the Arena.
export function useCountdown(total) {
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(true);

  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setLeft((value) => Math.max(value - 1, 0)), 1000);
    return () => clearInterval(id);
  }, [running]);

  const reset = useCallback(() => {
    setLeft(total);
    setRunning(true);
  }, [total]);

  const stop = useCallback(() => setRunning(false), []);

  return { left, running, reset, stop };
}
