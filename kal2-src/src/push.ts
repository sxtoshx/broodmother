import { api, messageOf } from './api';
import { NUDGE_KEY, set, state, toast } from './store';
import type { PushState } from './types';
import { prepare, signOut, gateNote } from './auth';

let vapidKey: string | null = null;
export const setVapid = (key: string | null) => { vapidKey = key; };

const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const STANDALONE = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const keyBytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0));
const currentSubscription = () => navigator.serviceWorker.getRegistration().then((reg) => (reg ? reg.pushManager.getSubscription() : null));

export const PUSH_HINTS: Partial<Record<PushState, string>> = {
  install: 'На айфоне работают только с экрана «Домой»: Поделиться → На экран «Домой».',
  unsupported: 'Этот браузер не умеет уведомления.',
  denied: 'Разреши уведомления для КАЛорий в настройках телефона.',
};

export function checkPush(): Promise<PushSubscription | null> {
  const settle = (push: PushState, sub: PushSubscription | null) => { set({ push }); return sub; };
  if (!canPush()) return Promise.resolve(settle(IOS && !STANDALONE ? 'install' : 'unsupported', null));
  if (Notification.permission === 'denied') return Promise.resolve(settle('denied', null));
  return currentSubscription().then((sub) => settle(sub ? 'on' : 'off', sub), () => settle('off', null));
}
export const syncPush = (sub: PushSubscription | null) => { if (sub) api('/push', sub.toJSON()).catch(() => {}); };

export function enablePush(): Promise<void> {
  if (!vapidKey) {
    prepare();
    toast('Секунду, уведомления ещё грузятся.');
    return Promise.resolve();
  }
  const key = vapidKey;
  set({ push: 'busy' });
  return Notification.requestPermission().then((permission) => {
    if (permission !== 'granted') return set({ push: permission === 'denied' ? 'denied' : 'off' });
    return navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription().then((old) => old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) })))
      .then((sub) => api('/push', sub.toJSON()))
      .then(() => set({ push: 'on' }));
  }).catch((err: unknown) => {
    set({ push: 'off' });
    toast(messageOf(err, 'Не получилось включить уведомления.'));
  });
}
export function disablePush() {
  set({ push: 'busy' });
  currentSubscription().then((sub) => {
    if (!sub) return null;
    const endpoint = sub.endpoint;
    return sub.unsubscribe().then(() => api('/unpush', { endpoint }));
  }).then(() => { set({ push: 'off' }); hideNudge(); }, (err: unknown) => { set({ push: 'on' }); toast(messageOf(err)); });
}
export function hideNudge() {
  try { localStorage.setItem(NUDGE_KEY, '1'); } catch { }
  set({ nudgeHidden: true });
}
export function enableFromNudge() {
  enablePush().then(() => {
    if (state.push === 'on') toast('Уведомления включены');
    if (state.push === 'denied') toast(PUSH_HINTS.denied || '');
  });
}
export function leave() {
  const lookup = canPush() ? currentSubscription().catch(() => null) : Promise.resolve(null);
  lookup.then((sub) => {
    if (sub) {
      api('/unpush', { endpoint: sub.endpoint }, true).catch(() => {});
      sub.unsubscribe().catch(() => {});
    }
    signOut();
  });
}
export function forgetAll() {
  if (state.forgetting) return;
  set({ forgetting: true, forgetNote: '' });
  api('/forget', {}).then(() => {
    if (canPush()) currentSubscription().then((sub) => sub && sub.unsubscribe()).catch(() => {});
    set({ forgetting: false });
    signOut();
    gateNote('Все твои данные удалены.');
  }, (err: unknown) => set({ forgetting: false, forgetNote: messageOf(err) }));
}
