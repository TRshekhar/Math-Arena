import { useEffect, useRef } from 'react';
import { googleClientId } from '../../config/env';

const SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let scriptPromise = null;
let initialized = false;
let handler = null; // the latest onCredential, so Google is only initialised once

function loadScript() {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => {
        scriptPromise = null;
        reject(new Error('Google sign-in could not load. Check your connection and any ad blocker.'));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

/*
  Google's own sign-in button. It opens Google's pop-up and hands back a signed ID token
  ("credential"). Your backend must verify that token. Needs VITE_GOOGLE_CLIENT_ID.
  text: 'continue_with' | 'signin_with' | 'signup_with'
*/
export default function GoogleButton({ onCredential, onError, text = 'continue_with' }) {
  const boxRef = useRef(null);

  useEffect(() => {
    handler = onCredential;
  }, [onCredential]);

  useEffect(() => {
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !boxRef.current) return;
        const id = window.google.accounts.id;
        if (!initialized) {
          id.initialize({
            client_id: googleClientId,
            callback: (response) => handler?.(response.credential),
          });
          initialized = true;
        }
        id.renderButton(boxRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text,
          width: Math.min(400, boxRef.current.clientWidth || 320),
        });
      })
      .catch((error) => onError?.(error.message));
    return () => {
      cancelled = true;
    };
    // onError is read once on mount on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  return <div ref={boxRef} className="flex min-h-[44px] w-full justify-center" />;
}
