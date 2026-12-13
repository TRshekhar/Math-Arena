import { useCallback, useState } from 'react';

// useState that remembers its value in localStorage. Safe when storage is blocked.
export function usePersistentState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? { ...initial, ...JSON.parse(raw) } : initial;
    } catch {
      return initial;
    }
  });

  const update = useCallback(
    (patch) => {
      setValue((current) => {
        const next = { ...current, ...patch };
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {
          /* storage unavailable: keep the value in memory only */
        }
        return next;
      });
    },
    [key],
  );

  return [value, update];
}
