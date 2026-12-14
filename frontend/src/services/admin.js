import { api } from './api';
import { useMockApi } from '../config/env';
import { unwrap } from '../utils/apiData';

/*
  Super admin API (backend: src/routes/admin.routes.js). Every route needs a super admin; anyone else gets 403.
  Dates are YYYY-MM-DD in the dashboard timezone (IST).
*/
const get = async (path) => unwrap(await api.get(path));
const query = (params) => {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') q.set(key, value);
  });
  const text = q.toString();
  return text ? `?${text}` : '';
};

const demo = () => import('./adminDemo.js');

export const checkAdmin = async () => (useMockApi ? { superAdmin: true } : get('/admin/me'));
export const getOverview = async ({ from, to } = {}) => (useMockApi ? (await demo()).overview() : get(`/admin/overview${query({ from, to })}`));
export const getContestStats = async ({ from, to } = {}) => (useMockApi ? (await demo()).contests() : get(`/admin/contests${query({ from, to })}`));
export const listAdminUsers = async ({ search, level, page, limit } = {}) => (useMockApi ? (await demo()).users({ search, level }) : get(`/admin/users${query({ search, level, page, limit })}`));
export const getAdminUser = async (id) => (useMockApi ? (await demo()).user(id) : get(`/admin/users/${id}`));
export const setUserLevel = async (id, body) => unwrap(await api.put(`/admin/users/${id}/level`, body));
export const listLevels = async () => (useMockApi ? (await demo()).levels() : get('/admin/levels'));
export const createLevel = async (body) => unwrap(await api.post('/admin/levels', body));
export const updateLevel = async (key, body) => unwrap(await api.put(`/admin/levels/${encodeURIComponent(key)}`, body));
export const listAudit = async ({ page, limit } = {}) => (useMockApi ? { items: [], page: 1, limit: 25, total: 0, pages: 1 } : get(`/admin/audit${query({ page, limit })}`));
