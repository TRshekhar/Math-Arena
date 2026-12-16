import { api } from './api';
import { useMockApi } from '../config/env';
import { unwrap } from '../utils/apiData';

/*
  Super admin reports (API.md section 10). Every route needs a user whose role is super_admin; anyone else gets 403.
  Dates are YYYY-MM-DD, bucketed in Asia/Kolkata. Reports are cached on the server for about a minute, except /live.
  `from` and `to` are optional: the server defaults to the last 30 days.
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

// In demo mode (no backend) the screens show sample numbers.
const demo = () => import('./adminDemo.js');

export const getGrowth = async ({ from, to } = {}) => (useMockApi ? (await demo()).growth(from, to) : get(`/admin/growth${query({ from, to })}`));
export const getFunnel = async ({ from, to, source } = {}) => (useMockApi ? (await demo()).funnel(from, to, source) : get(`/admin/funnel${query({ from, to, source })}`));
export const getSources = async ({ from, to } = {}) => (useMockApi ? (await demo()).sources(from, to) : get(`/admin/sources${query({ from, to })}`));
export const getContestants = async ({ from, to } = {}) => (useMockApi ? (await demo()).contestants(from, to) : get(`/admin/contestants${query({ from, to })}`));
export const getHealth = async ({ from, to } = {}) => (useMockApi ? (await demo()).health(from, to) : get(`/admin/health${query({ from, to })}`));
export const getErrors = async ({ from, to, kind, limit } = {}) => (useMockApi ? (await demo()).errors(from, to, kind) : get(`/admin/errors${query({ from, to, kind, limit })}`));
export const getLive = async () => (useMockApi ? (await demo()).live() : get('/admin/live'));
