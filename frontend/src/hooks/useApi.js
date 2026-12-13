import { useCallback, useEffect, useRef, useState } from 'react';
import { cached, peek, DEFAULT_TTL } from '../store/cache';

/*
  Runs an async loader when the screen opens and gives back { data, loading, error, reload }.
  Pass the values the loader depends on in `deps`.

  Pass { key } to keep the result in the shared store (store/cache.js):
    useApi(listHistory, [], { key: 'history' })
  A fresh copy is used without asking the server. An older copy is shown at once and refreshed
  quietly in the background. reload() always asks the server.
*/
export function useApi(loader, deps = [], { key, ttl = DEFAULT_TTL } = {}) {
  const [state, setState] = useState(() => {
    const hit = key ? peek(key, ttl) : null;
    return { data: hit ? hit.data : null, loading: !hit, error: '' };
  });
  const latest = useRef(0);

  const load = useCallback(
    (force = false) => {
      const run = ++latest.current;
      const hit = key ? peek(key, ttl) : null;
      if (hit && !force) {
        setState({ data: hit.data, loading: false, error: '' });
        if (hit.fresh) return;
      } else {
        setState((current) => ({ ...current, loading: true, error: '' }));
      }
      const request = key ? cached(key, loader, { ttl, force: force || Boolean(hit) }) : loader();
      request
        .then((data) => {
          if (run === latest.current) setState({ data, loading: false, error: '' });
        })
        .catch((error) => {
          if (run !== latest.current) return;
          setState((current) => ({ data: hit ? current.data : null, loading: false, error: error.message || 'Something went wrong.' }));
        });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, ...deps],
  );

  useEffect(() => {
    load();
    return () => {
      latest.current += 1; // ignore replies that arrive after the screen is gone
    };
  }, [load]);

  const reload = useCallback(() => load(true), [load]);
  return { ...state, reload };
}
