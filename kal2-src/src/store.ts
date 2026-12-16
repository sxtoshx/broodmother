import { useSyncExternalStore } from 'react';
import type {
  BoardData, CommentData, Editing, Home, InboxData, Me, Meal, PersonData, Phase, PushState, Saying, SettingsData, StoryState, ToastState, Who,
} from './types';
import { currentSession } from './api';

export const NUDGE_KEY = 'kalPushNudge';
export const ONBOARDED_KEY = 'kalOnboarded';
export type Sheet = 'edit' | 'ask' | 'say' | 'forget' | 'story';

export interface State {
  phase: Phase;
  gate: { text: string; recheck: boolean; note: string };
  me: Me | null;
  home: Home | null;
  known: Record<number, Meal>;
  who: Record<number, Who>;
  hidden: Record<number, true>;
  pending: { preview: string; count: number } | null;
  people: Record<number, PersonData | null>;
  board: BoardData | null;
  period: 'week' | 'all';
  story: StoryState | null;
  toast: ToastState | null;
  loadingMore: boolean;
  picking: number | null;
  threads: Record<number, { list: CommentData[] }>;
  saying: Saying | null;
  incoming: number[];
  unread: number | null;
  inbox: InboxData | null;
  highlight: number | null;
  settings: SettingsData | null;
  push: PushState;
  nudgeHidden: boolean;
  forgetting: boolean;
  forgetNote: string;
  bot: string;
  botLink: string;
  botBusy: boolean;
  editing: Editing | null;
  sheets: Sheet[];
  onboarded: boolean;
}

export let state: State = {
  phase: currentSession() ? 'app' : 'boot',
  gate: { text: '', recheck: false, note: '' },
  me: null, home: null, known: {}, who: {}, hidden: {}, pending: null,
  people: {}, board: null, period: 'week',
  story: null, toast: null, loadingMore: false, picking: null, threads: {}, saying: null, incoming: [], unread: null, inbox: null, highlight: null,
  settings: null, push: 'checking', nudgeHidden: localStorage.getItem(NUDGE_KEY) === '1', forgetting: false, forgetNote: '',
  bot: '', botLink: '', botBusy: false, editing: null, sheets: [],
  onboarded: localStorage.getItem(ONBOARDED_KEY) === '1',
};

const listeners = new Set<() => void>();
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
};
export const useApp = () => useSyncExternalStore(subscribe, () => state);

export const nav = {
  push: (path: string) => { location.hash = '#' + path; },
  root: (path: string) => { location.hash = '#' + path; },
  back: () => { history.back(); },
};
export const currentPath = () => (location.hash.startsWith('#/') ? location.hash.slice(1) : '/feed');
export type Tab = 'feed' | 'top' | 'inbox' | 'me';
export const TABS: Tab[] = ['feed', 'top', 'inbox', 'me'];
export const currentTab = (): Tab => {
  const head = currentPath().split('/')[1] as Tab;
  return TABS.includes(head) ? head : 'feed';
};
export const postPath = (id: number) => '/' + currentTab() + '/p/' + id;
export const personPath = (id: number) => (state.me && id === state.me.id && currentTab() === 'me' ? '/me' : '/' + currentTab() + '/u/' + id);

interface SheetMark { kalSheet?: number }
const sheetDepth = () => ((history.state as SheetMark | null)?.kalSheet) || 0;
let afterPop: (() => void)[] = [];
let leaving = false;

export function openSheet(kind: Sheet) {
  if (state.sheets.includes(kind)) return;
  const sheets = state.sheets.concat(kind);
  history.pushState({ ...(history.state as object | null), kalSheet: sheets.length }, '', location.href);
  set({ sheets });
}
function dropSheets(removed: Sheet[]) {
  if (removed.includes('story')) set({ story: null });
  if (removed.includes('say')) set({ saying: null });
  sheetHooks.forEach((fn) => fn(removed));
}
const sheetHooks = new Set<(removed: Sheet[]) => void>();
export const onSheetsDropped = (fn: (removed: Sheet[]) => void) => { sheetHooks.add(fn); };
function popSheets(depth: number) {
  if (state.sheets.length <= depth) return;
  const removed = state.sheets.slice(depth);
  set({ sheets: state.sheets.slice(0, depth) });
  dropSheets(removed);
}
export function closeSheet(kind: Sheet) {
  if (leaving || state.sheets[state.sheets.length - 1] !== kind) return;
  if (sheetDepth() === state.sheets.length) {
    leaving = true;
    history.back();
  } else popSheets(state.sheets.length - 1);
}
export function closeSheetsThen(fn?: () => void) {
  if (leaving) {
    afterPop.push(() => closeSheetsThen(fn));
    return;
  }
  const count = state.sheets.length;
  if (!count) { if (fn) fn(); return; }
  if (sheetDepth() === count) {
    if (fn) afterPop.push(fn);
    leaving = true;
    history.go(-count);
  } else {
    popSheets(0);
    if (fn) fn();
  }
}
export function forgetStaleSheets() {
  const mark = history.state as (SheetMark & Record<string, unknown>) | null;
  if (!mark || !mark.kalSheet) return;
  const rest: Record<string, unknown> = { ...mark };
  delete rest.kalSheet;
  history.replaceState(rest, '', location.href);
}
export function onPopState() {
  leaving = false;
  popSheets(Math.min(sheetDepth(), state.sheets.length));
  const next = afterPop;
  afterPop = [];
  if (next.length) setTimeout(() => next.forEach((fn) => fn()), 0);
}
export const sheetOpen = (s: State, kind: Sheet) => s.sheets.includes(kind);

let toastTimers: { expire?: () => void; timer: number; tick: number } | null = null;
let toastKey = 0;
export function toast(text: string, action?: string, ms?: number, onAction?: () => void, onExpire?: () => void) {
  finishToast();
  const duration = ms || 4000;
  const timers: { expire?: () => void; timer: number; tick: number } = { expire: onExpire, timer: 0, tick: 0 };
  toastTimers = timers;
  const press = () => {
    if (toastTimers !== timers) return;
    clearTimeout(timers.timer);
    clearInterval(timers.tick);
    toastTimers = null;
    set({ toast: null });
    if (onAction) onAction();
  };
  toastKey += 1;
  set({ toast: { text, action: action || '', left: Math.round(duration / 1000), press: action ? press : null, key: toastKey } });
  if (action) timers.tick = window.setInterval(() => set((s) => (s.toast ? { toast: { ...s.toast, left: Math.max(0, s.toast.left - 1) } } : {})), 1000);
  timers.timer = window.setTimeout(finishToast, duration);
}
export function finishToast() {
  const timers = toastTimers;
  if (!timers) return;
  toastTimers = null;
  clearTimeout(timers.timer);
  clearInterval(timers.tick);
  set({ toast: null });
  if (timers.expire) timers.expire();
}

export const isMayor = (id: number) => !!(state.home && state.home.mayor && state.home.mayor.id === id);
export const isMyName = (name: string) => !!state.me && name === state.me.name;
export const visibleIds = (ids: number[]) => ids.filter((id) => !state.hidden[id] && state.known[id]);
