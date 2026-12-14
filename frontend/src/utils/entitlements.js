/*
  What the signed-in user's access level allows. The server sends `entitlements` with the user.
  When it sends nothing (an older server), everything stays allowed, so no screen is locked by mistake.
*/
export function canUse(entitlements, feature) {
  if (!entitlements || !entitlements.features) return true;
  return entitlements.features[feature] !== false;
}

export const limitOf = (entitlements, key) => entitlements?.limits?.[key] ?? null;
export const levelName = (entitlements) => entitlements?.level?.name || '';
