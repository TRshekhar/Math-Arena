import { api } from './api';
import { useMockApi } from '../config/env';
import { toItem } from '../utils/apiData';
import { loadSession } from './auth';
import { mutating } from '../store/cache';

const PATH = '/profile';

// GET /api/profile -> the user's details plus stats: { contestsHosted, contestsOpen }.
export async function getProfile() {
  if (useMockApi) return loadSession();
  return toItem(await api.get(PATH), ['user', 'profile']);
}

// PATCH /api/profile. Send only what changed, for example { name } or { avatarUrl }.
async function updateProfileRaw(patch) {
  if (useMockApi) return { ...loadSession(), ...patch };
  return toItem(await api.patch(PATH, patch), ['user', 'profile']);
}

export const updateProfile = mutating(updateProfileRaw, 'profile');
