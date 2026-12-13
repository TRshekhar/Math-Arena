import { io } from 'socket.io-client';
import { socketOrigin } from '../config/env';
import { refreshAccessToken, tokenStore } from './api';

/*
  The organiser's Socket.io connection (SOCKETS.md section 1).
  One connection is shared by the lobby page and the live screen, so moving from one to the other
  does not drop the contest. acquire() gets it, release() lets go; it closes a moment after the last
  screen lets go, unless another screen takes it first.
*/
let shared = null;
let users = 0;
let closeTimer = null;

function create() {
  const socket = io(socketOrigin || undefined, {
    auth: (send) => send({ token: tokenStore.get() }), // read again on every (re)connect
    reconnection: true,
  });
  // An expired token is refused at connect time: get a new one, then connect again.
  socket.on('connect_error', async (error) => {
    if (error?.message === 'TOKEN_EXPIRED' || error?.data?.code === 'TOKEN_EXPIRED') {
      if (await refreshAccessToken()) socket.connect();
    }
  });
  return socket;
}

export function acquireOrganiser() {
  clearTimeout(closeTimer);
  if (!shared) shared = create();
  users += 1;
  return shared;
}

export function releaseOrganiser() {
  users = Math.max(0, users - 1);
  if (users > 0) return;
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    if (users === 0 && shared) {
      shared.disconnect();
      shared = null;
    }
  }, 1500);
}

// Listens to many events at once. The returned function removes only these listeners.
export function listen(socket, handlers) {
  Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));
  return () => Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
}

// Sends an event and waits for the { ok, data } / { ok: false, error } reply.
export function call(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(10000).emit(event, payload, (timedOut, reply) => {
      if (timedOut) return reject(Object.assign(new Error('The server did not answer.'), { code: 'TIMEOUT' }));
      if (reply?.ok) return resolve(reply.data);
      return reject(Object.assign(new Error(reply?.error?.message || 'Request failed.'), { code: reply?.error?.code || 'ERROR' }));
    });
  });
}
