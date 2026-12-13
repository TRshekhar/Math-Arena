const jwt = require('jsonwebtoken');
const { env } = require('../config/env');

const ISSUER = 'brainblitz';
const sign = (payload, secret, expiresIn) => jwt.sign(payload, secret, { expiresIn, issuer: ISSUER });

function verify(token, secret, typ) {
  const payload = jwt.verify(token, secret, { issuer: ISSUER });
  // The `typ` claim stops one kind of token being used as another.
  if (payload.typ !== typ) throw new jwt.JsonWebTokenError('wrong token type');
  return payload;
}

// ---- REST access / refresh -------------------------------------------------
const signAccessToken = (user) =>
  sign({ typ: 'access', sub: String(user.user_id), email: user.email }, env.JWT_ACCESS_SECRET, env.JWT_ACCESS_EXPIRES_IN);

const signRefreshToken = (user) =>
  sign(
    { typ: 'refresh', sub: String(user.user_id), tv: user.token_version },
    env.JWT_REFRESH_SECRET,
    env.JWT_REFRESH_EXPIRES_IN,
  );

function verifyAccessToken(token) {
  const p = verify(token, env.JWT_ACCESS_SECRET, 'access');
  return { id: Number(p.sub), email: p.email };
}

function verifyRefreshToken(token) {
  const p = verify(token, env.JWT_REFRESH_SECRET, 'refresh');
  return { id: Number(p.sub), tokenVersion: p.tv };
}

// ---- Player reconnect token (issued when the organizer lets a player in) ----
const signPlayerToken = ({ cid, pid }) =>
  sign({ typ: 'player', cid, pid }, env.JWT_ACCESS_SECRET, env.PLAYER_TOKEN_EXPIRES_IN);

function verifyPlayerToken(token) {
  const p = verify(token, env.JWT_ACCESS_SECRET, 'player');
  return { cid: p.cid, pid: p.pid };
}

// ---- Public link to the final results page ---------------------------------
const signResultsToken = (cid) => sign({ typ: 'results', cid }, env.RESULTS_TOKEN_SECRET, env.RESULTS_TOKEN_EXPIRES_IN);

function verifyResultsToken(token) {
  return { cid: verify(token, env.RESULTS_TOKEN_SECRET, 'results').cid };
}

module.exports = { signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken, signPlayerToken, verifyPlayerToken, signResultsToken, verifyResultsToken };
