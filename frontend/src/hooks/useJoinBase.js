import { useEffect, useState } from 'react';
import { apiUrl, joinBase } from '../config/env';

const KEY = 'bb_join_base';
const isLocal = (url) => {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
  } catch {
    return true;
  }
};
const clean = (value) => String(value || '').trim().replace(/\/+$/, '');
const read = () => {
  try {
    return clean(localStorage.getItem(KEY));
  } catch {
    return '';
  }
};

/*
  The address players open to reach the join page (the backend serves /join/<code>).

  Order: an address the organiser typed on this screen, then VITE_JOIN_BASE_URL, then, when the backend is
  only reached as "localhost", the computer's network address that the backend reports at /api/public/lan.
  Phones cannot open "localhost", so that last step is what makes the QR codes work on the same Wi-Fi.
*/
export function useJoinBase() {
  const [custom, setCustom] = useState(read);
  const [detected, setDetected] = useState('');
  const explicit = Boolean(import.meta.env.VITE_JOIN_BASE_URL);
  const fallback = joinBase || window.location.origin;

  useEffect(() => {
    if (custom || explicit || !isLocal(fallback) || !apiUrl) return undefined;
    let alive = true;
    fetch(`${apiUrl}/api/public/lan`)
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => alive && json?.data?.url && setDetected(clean(json.data.url)))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [custom, explicit, fallback]);

  const save = (value) => {
    const next = clean(value);
    try {
      if (next) localStorage.setItem(KEY, next);
      else localStorage.removeItem(KEY);
    } catch {
      /* storage unavailable */
    }
    setCustom(next);
  };

  const base = custom || (explicit ? fallback : detected || fallback);
  return { base, custom, save, onlyLocal: isLocal(base) };
}
