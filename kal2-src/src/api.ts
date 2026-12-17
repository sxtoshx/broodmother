export const ORIGIN = 'https://broodmother.nouten.ru';
const API = ORIGIN + '/api/food';
export const SESSION_KEY = 'bmFoodSession';
export const STANDALONE = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const APP_TAG = 'app=v2-' + (STANDALONE ? 'home' : 'tab');
const tagged = (path: string) => path + (path.includes('?') ? '&' : '?') + APP_TAG;

let session = localStorage.getItem(SESSION_KEY) || '';
let onUnauthorized: () => void = () => {};

export const currentSession = () => session;
export function keepSession(value: string) {
  session = value;
  if (value) localStorage.setItem(SESSION_KEY, value);
  else localStorage.removeItem(SESSION_KEY);
}
export const whenUnauthorized = (fn: () => void) => { onUnauthorized = fn; };

export class ApiError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

export function api<T>(path: string, body?: unknown, keepalive?: boolean): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (session) headers.authorization = 'Session ' + session;
  const init: RequestInit = { method: body === undefined ? 'GET' : 'POST', headers, keepalive: !!keepalive };
  if (body !== undefined) init.body = JSON.stringify(body);
  return fetch(API + tagged(path), init).then(
    (res) => res.json().catch(() => null).then((data: unknown) => {
      if (res.status === 401 && session) onUnauthorized();
      const failure = data && typeof data === 'object' && 'error' in data ? String((data as { error: unknown }).error) : '';
      if (!res.ok) throw new ApiError(failure || 'Сервер не ответил. Попробуй ещё раз.', res.status);
      if (!data || typeof data !== 'object') throw new ApiError('Сервер ответил что-то странное. Попробуй ещё раз.');
      return data as T;
    }),
    (err: unknown) => {
      if (err instanceof ApiError) throw err;
      throw new ApiError('Нет связи с сервером. Попробуй ещё раз.');
    },
  );
}

export const photoUrl = (path: string) => ORIGIN + path;
export const statusOf = (err: unknown) => (err instanceof ApiError ? err.status : 0);
export const messageOf = (err: unknown, fallback = 'Что-то сломалось. Попробуй ещё раз.') => (err instanceof Error && err.message ? err.message : fallback);
