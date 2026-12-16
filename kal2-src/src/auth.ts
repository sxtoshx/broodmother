import { api, currentSession, keepSession, messageOf, whenUnauthorized } from './api';
import { checkPush, setVapid } from './push';
import { refreshHome, resetTurns, flushEdit, openLink } from './data';
import { closeSheetsThen, finishToast, set, state } from './store';
import type { SessionState } from './types';

const LOGIN_SCRIPT = 'https://oauth.telegram.org/js/telegram-login.js?6';
const CHANNEL = '«Добрянка RolePlay»';
const BOT_CODE = /^\d{6}$/;
const LOGIN_UNAVAILABLE = 'Вход через Telegram не загрузился. Попробуй другую сеть или браузер.';

interface TelegramLogin {
  auth: (options: { client_id: number; scope: string[] }, done: (data: { id_token?: string; error?: string } | null) => void) => void;
}
declare global {
  interface Window { Telegram?: { Login?: TelegramLogin } }
}

let clientId: number | null = null;
let scriptReady: Promise<void> | null = null;
let scriptFailed = false;
let botSecret = '';
let pendingLink = '';

export const holdLink = (hash: string) => { pendingLink = hash; };
const telegram = () => (typeof window.Telegram?.Login?.auth === 'function' ? window.Telegram.Login : null);

function loadScript(): Promise<void> {
  if (telegram()) return Promise.resolve();
  if (scriptReady) return scriptReady;
  scriptReady = new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    const finish = (ok: boolean) => {
      clearTimeout(timer);
      s.onload = s.onerror = null;
      if (ok) {
        scriptFailed = false;
        resolve();
      } else {
        s.remove();
        scriptReady = null;
        scriptFailed = true;
        reject(new Error(LOGIN_UNAVAILABLE));
      }
    };
    const timer = setTimeout(() => finish(false), 10000);
    s.src = LOGIN_SCRIPT;
    s.async = true;
    s.onload = () => finish(!!telegram());
    s.onerror = () => finish(false);
    document.head.appendChild(s);
  });
  return scriptReady;
}

interface Config { client_id: number; vapid?: string; bot?: string }
export function prepare(): Promise<boolean> {
  if (!clientId) api<Config>('/config').then((c) => {
    clientId = c.client_id;
    setVapid(c.vapid || null);
    if (c.bot) set({ bot: c.bot });
  }, () => {});
  return loadScript().then(() => true, () => false);
}

const welcome = () => 'Фоткаешь еду, нейросеть считает калории. Только для подписчиков ' + CHANNEL + '.';
const showGate = (text: string, recheck: boolean) => set({ phase: 'gate', gate: { text, recheck, note: '' } });
export const gateNote = (note: string) => set((s) => ({ gate: { ...s.gate, note } }));

function applyState(s: SessionState) {
  if (s.eligible === 'ok') {
    const me = { id: s.id, name: s.name || 'кто-то', avatar: s.avatar || '' };
    set((st) => ({ phase: 'app', me, who: { ...st.who, [me.id]: { name: me.name, avatar: me.avatar } } }));
    refreshHome();
    checkPush();
    if (pendingLink) {
      const link = pendingLink;
      pendingLink = '';
      setTimeout(() => openLink(link), 0);
    }
    return;
  }
  if (s.eligible === 'not_subscribed') return showGate((s.name || 'Эй') + ', сначала подпишись на ' + CHANNEL + '.', true);
  if (s.eligible === 'telegram_down') return showGate('Telegram не ответил, подписку проверить не вышло.', true);
  showGate('Калории пока не подключены.', false);
}
export function check() {
  if (!currentSession()) return showGate(welcome(), false);
  api<SessionState>('/me').then(applyState, (err) => { if (currentSession()) showGate(messageOf(err), true); });
}
export function signOut() {
  finishToast();
  flushEdit();
  keepSession('');
  resetTurns();
  closeSheetsThen(() => history.replaceState(null, '', location.pathname + location.search));
  set({ me: null, home: null, known: {}, hidden: {}, pending: null, people: {}, board: null, story: null, editing: null, inbox: null, settings: null, unread: null, phase: 'gate', gate: { text: welcome(), recheck: false, note: '' } });
}
whenUnauthorized(signOut);

function enter(s: SessionState) {
  if (s.session) keepSession(s.session);
  applyState(s);
}
export function login() {
  const tg = telegram();
  if (!tg || !clientId) {
    gateNote(scriptFailed ? LOGIN_UNAVAILABLE : 'Готовим вход через Telegram…');
    prepare().then((ready) => {
      if (state.phase !== 'gate' || currentSession()) return;
      gateNote(ready ? (clientId ? 'Telegram загрузился, нажми ещё раз.' : 'Вход ещё не готов. Попробуй через пару секунд.') : LOGIN_UNAVAILABLE);
    });
    return;
  }
  tg.auth({ client_id: Number(clientId), scope: ['profile'] }, (data) => {
    if (!data || data.error || !data.id_token) return gateNote(data && data.error ? 'Вход не удался: ' + data.error : 'Вход отменён.');
    api<SessionState>('/login', { id_token: data.id_token }).then(enter, (err) => gateNote(messageOf(err)));
  });
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export async function openBotLogin() {
  if (botSecret) return;
  botSecret = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(botSecret))));
  set((st) => ({ botLink: 'tg://resolve?domain=' + st.bot + '&start=kal_' + challenge, gate: { ...st.gate, note: '' } }));
}
export function enterBotCode(raw: string) {
  const code = raw.replace(/\D/g, '');
  if (!BOT_CODE.test(code)) return gateNote('В коде шесть цифр.');
  if (state.botBusy) return;
  set({ botBusy: true });
  api<SessionState>('/bot/login', { secret: botSecret, code }).then((s) => {
    botSecret = '';
    set({ botLink: '', botBusy: false });
    enter(s);
  }, (err) => {
    set({ botBusy: false });
    gateNote(messageOf(err));
  });
}
