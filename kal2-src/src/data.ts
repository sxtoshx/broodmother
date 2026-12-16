import { api, messageOf, statusOf } from './api';
import { dayKey, kcalText, middle, plates, RUBRICS } from './format';
import {
  closeSheet, closeSheetsThen, currentPath, finishToast, isMyName, nav, onSheetsDropped, openSheet, personPath, postPath, set, state, toast, visibleIds,
} from './store';
import type {
  BoardData, CommentData, DayStats, FreshPerson, Home, InboxItem, Mayor, Meal, Part, PersonData, Pin, ReactionKind, Rubric, StoryPerson, Who,
} from './types';
import { check } from './auth';

const SEEN_KEY = 'kalSeen';
const SIDE = 1024;
const UNDO_POST_MS = 10000, UNDO_DELETE_MS = 5000, EDIT_DEBOUNCE_MS = 350;
export const TOP_PX = 40;
const UNREADABLE = 'Не получилось открыть фото. Попробуй другое.';
export const MAX_SHOTS = 4;
export const PORTIONS: [number, string][] = [[0.5, '½'], [1, '1'], [1.5, '1½'], [2, '2']];

let homeTurn = 0;
let refreshedAt = 0;
let editTimer = 0, editInflight = false;
let outbox: { id: number; parts: Part[] } | null = null;
const personTurns: Record<number, number> = {}, reactTurns: Record<number, number> = {}, threadTurns: Record<number, number> = {};

export const feedScroll = { top: 0, toTop: () => {} };
export const resetTurns = () => { homeTurn += 1; };
export const lastRefresh = () => refreshedAt;

const lostAccess = (err: unknown) => { if (statusOf(err) === 403) check(); };

function merge(known: Record<number, Meal>, who: Record<number, Who>, meal: Meal) {
  known[meal.id] = { ...known[meal.id], ...meal };
  who[meal.author] = { name: meal.name, avatar: meal.avatar };
  return meal.id;
}
export function remember(meals: Meal | Meal[]) {
  const known = { ...state.known }, who = { ...state.who };
  const ids = ([] as Meal[]).concat(meals).map((m) => merge(known, who, m));
  set({ known, who });
  return ids;
}
const atTop = () => feedScroll.top < TOP_PX && currentPath() === '/feed';
const newestFirst = (a: number, b: number) => b - a;
export function showIncoming() {
  if (!state.incoming.length || !state.home) return;
  set((s) => ({ incoming: [], home: s.home && { ...s.home, meals: s.incoming.concat(s.home.meals.filter((id) => !s.incoming.includes(id))).sort(newestFirst) } }));
}
export const maybeShowIncoming = () => { if (state.incoming.length && atTop()) showIncoming(); };
const appBadge = (n: number) => {
  if (!('setAppBadge' in navigator)) return;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => {});
};
export function noteUnread(n: unknown) {
  if (typeof n !== 'number') return;
  if (n !== state.unread) set({ unread: n });
  appBadge(n);
}

interface FeedAnswer {
  meals: Meal[];
  more: boolean;
  days: DayStats[];
  fresh?: { id: number; name: string; avatar: string; streak: number | null; meals: Meal[] }[];
  pins?: Record<Rubric, { start: number; end: number; meal: Meal | null } | null>;
  mayor?: Mayor | null;
  unread?: number;
}
export function refreshHome(live?: boolean) {
  const turn = ++homeTurn;
  return api<FeedAnswer>('/feed').then((data) => {
    if (turn !== homeTurn) return;
    noteUnread(data.unread);
    const known = { ...state.known }, who = { ...state.who };
    const keep = (m: Meal) => merge(known, who, m);
    let meals = data.meals.map(keep), days = data.days, more = data.more;
    const freshList: FreshPerson[] = (data.fresh || []).map((p) => {
      who[p.id] = { name: p.name, avatar: p.avatar };
      return { id: p.id, name: p.name, avatar: p.avatar, streak: p.streak, meals: p.meals.map(keep) };
    });
    const pins = {} as Record<Rubric, Pin | null>;
    RUBRICS.forEach((r) => {
      const pin = data.pins && data.pins[r.kind];
      pins[r.kind] = pin ? { start: pin.start, end: pin.end, meal: pin.meal ? keep(pin.meal) : null } : null;
    });
    if (data.mayor) who[data.mayor.id] = { name: data.mayor.name, avatar: data.mayor.avatar };
    const old = state.home;
    if (live && old && meals.length && !atTop()) {
      const oldest = meals[meals.length - 1], fresh = meals;
      const added = fresh.filter((id) => !old.meals.includes(id));
      const keys = days.map((d) => d.start);
      refreshedAt = Date.now();
      set((st) => ({
        known, who,
        incoming: st.incoming.filter((id) => fresh.includes(id)).concat(added.filter((id) => !st.incoming.includes(id))).sort(newestFirst),
        home: { meals: old.meals.filter((id) => id < oldest || fresh.includes(id)), days: days.concat(old.days.filter((d) => !keys.includes(d.start))), more: old.more, fresh: freshList, pins, mayor: data.mayor || null },
      }));
      return;
    }
    if (old && old.meals.length > meals.length && meals.length) {
      const oldest = meals[meals.length - 1], keys = days.map((d) => d.start);
      const older = old.meals.filter((id) => id < oldest);
      if (older.length) {
        meals = meals.concat(older);
        days = days.concat(old.days.filter((d) => !keys.includes(d.start)));
        more = old.more;
      }
    }
    refreshedAt = Date.now();
    set({ known, who, incoming: [], home: { meals, days, more, fresh: freshList, pins, mayor: data.mayor || null } });
  }, lostAccess);
}
export function loadMore(): Promise<void> {
  const home = state.home;
  if (!home || state.loadingMore || !home.more) return Promise.resolve();
  const turn = ++homeTurn;
  set({ loadingMore: true });
  return api<FeedAnswer>('/feed?before=' + home.meals[home.meals.length - 1]).then((data) => {
    set({ loadingMore: false });
    if (turn !== homeTurn) return;
    const ids = remember(data.meals), keys = data.days.map((d) => d.start);
    set((s) => ({ home: s.home && { ...s.home, meals: s.home.meals.concat(ids), days: s.home.days.filter((d) => !keys.includes(d.start)).concat(data.days), more: data.more } }));
  }, (err) => { set({ loadingMore: false }); toast(messageOf(err)); });
}

type PersonAnswer = Omit<PersonData, 'meals'> & { meals: Meal[] };
export function loadPerson(id: number) {
  const turn = (personTurns[id] || 0) + 1;
  personTurns[id] = turn;
  api<PersonAnswer>('/person?id=' + id).then((p) => {
    if (personTurns[id] !== turn) return;
    const ids = remember(p.meals);
    set((s) => ({ people: { ...s.people, [id]: { ...p, meals: ids } }, who: { ...s.who, [id]: { name: p.name, avatar: p.avatar } } }));
  }, (err) => {
    if (personTurns[id] !== turn) return;
    set((s) => ({ people: { ...s.people, [id]: { ...(s.people[id] as PersonData), error: messageOf(err) } } }));
    lostAccess(err);
  });
}
export function loadBoard() {
  api<BoardData>('/top').then((data) => {
    const who = { ...state.who };
    data.week.concat(data.all).forEach((r) => { who[r.id] = { name: r.name, avatar: r.avatar }; });
    set({ board: data, who });
  }, lostAccess);
}
export function afterChange() {
  refreshHome();
  const person = /\/u\/(\d+)$/.exec(currentPath());
  if (person) loadPerson(Number(person[1]));
  if (currentPath() === '/me' && state.me) loadPerson(state.me.id);
  if (state.board) loadBoard();
}

export function openPerson(id: number) {
  if (state.people[id] && state.people[id]?.error) set((s) => ({ people: { ...s.people, [id]: null } }));
  closeSheetsThen(() => {
    if (personPath(id) === currentPath()) return;
    nav.push(personPath(id));
  });
}
export function openPost(id: number) {
  set({ picking: null });
  closeSheetsThen(() => {
    if (postPath(id) !== currentPath()) nav.push(postPath(id));
  });
}
export function ensurePost(id: number): Promise<void> {
  if (state.known[id]) return Promise.resolve();
  return api<Meal>('/post?id=' + id).then((meal) => { remember(meal); });
}
export function goTab(path: '/feed' | '/top' | '/inbox' | '/me') {
  closeSheetsThen(() => { if (currentPath() !== path) nav.root(path); });
}
const LINKS: [RegExp, (m: RegExpExecArray) => string][] = [
  [/^#p(\d+)$/, (m) => '/feed/p/' + m[1]],
  [/^#board$/, () => '/top'],
  [/^#inbox$/, () => '/inbox'],
];
export const routeOfLink = (hash: string) => {
  for (const [re, to] of LINKS) {
    const m = re.exec(hash);
    if (m) return to(m);
  }
  return '';
};
export function openLink(hash: string) {
  const route = routeOfLink(hash);
  if (route) closeSheetsThen(() => (route.includes('/p/') ? nav.push(route) : nav.root(route)));
}

interface InboxAnswer { items: InboxItem[]; unread: number }
export function loadInbox(live?: boolean) {
  return api<InboxAnswer>('/inbox').then((r) => {
    const who = { ...state.who };
    r.items.forEach((i) => { if (i.author && i.name) who[i.author] = { name: i.name, avatar: i.avatar || '' }; });
    const kept = live && state.inbox ? state.inbox.fresh : [];
    const fresh = kept.concat(r.items.filter((i) => i.unread && !kept.includes(i.id)).map((i) => i.id));
    set({ who, inbox: { items: r.items, fresh } });
    noteUnread(r.unread);
    if (r.items.length && r.unread) api<{ unread: number }>('/inbox/seen', { at: r.items[0].at }).then((seen) => noteUnread(seen.unread), () => {});
  }, (err) => {
    set((s) => ({ inbox: { items: [], fresh: [], ...s.inbox, error: messageOf(err) } }));
    lostAccess(err);
  });
}
export function openInboxItem(item: InboxItem) {
  if (item.kind === 'mayor') return goTab('/top');
  set({ highlight: item.comment || null });
  if (item.meal) openPost(item.meal);
}

export function sharePost(id: number) {
  const url = location.origin + location.pathname + '#p' + id;
  if (navigator.share) {
    navigator.share({ url }).catch(() => {});
    return;
  }
  Promise.resolve().then(() => navigator.clipboard.writeText(url)).then(() => toast('Ссылка скопирована'), () => toast('Не получилось скопировать ссылку'));
}

interface LikeAnswer { id: number; likes: number; liked: boolean; reaction: ReactionKind | null; kinds: Meal['kinds']; likers: string[] }
export function react(id: number, kind: ReactionKind | null) {
  const meal = state.known[id];
  const was = (meal && meal.reaction) || null;
  if (!meal || meal.mine || was === kind || !state.me) return;
  const before = { likes: meal.likes, liked: meal.liked, reaction: was, kinds: meal.kinds, likers: meal.likers };
  const turn = (reactTurns[id] || 0) + 1;
  reactTurns[id] = turn;
  const kinds = { ...meal.kinds };
  if (was) kinds[was] = (kinds[was] || 0) - 1;
  if (was && !kinds[was]) delete kinds[was];
  if (kind) kinds[kind] = (kinds[kind] || 0) + 1;
  const others = (meal.likers || []).filter((n) => !isMyName(n));
  const likers = !kind ? others : was ? meal.likers : [state.me.name].concat(others).slice(0, 2);
  remember({ ...meal, reaction: kind, liked: !!kind, likes: meal.likes + (kind ? 1 : 0) - (was ? 1 : 0), kinds, likers });
  api<LikeAnswer>('/like', { id, kind }).then((r) => {
    if (reactTurns[id] === turn) remember({ ...state.known[id], ...r });
  }, (err) => {
    if (reactTurns[id] !== turn) return;
    remember({ ...state.known[id], ...before });
    toast(messageOf(err));
  });
}

function keepThread(id: number, list: CommentData[]) {
  set((s) => {
    const meal = s.known[id];
    const known = meal && meal.comments !== list.length ? { ...s.known, [id]: { ...meal, comments: list.length } } : s.known;
    return { known, threads: { ...s.threads, [id]: { ...s.threads[id], list } } };
  });
}
export function loadThread(id: number) {
  const turn = (threadTurns[id] || 0) + 1;
  threadTurns[id] = turn;
  api<{ comments: CommentData[] }>('/comments?meal=' + id).then((r) => { if (threadTurns[id] === turn) keepThread(id, r.comments); }, () => {});
}
export function openSay(meal: number, replyTo?: { id: number; author: number; name: string }) {
  const start = replyTo ? '@' + replyTo.name + ' ' : '';
  const picked = replyTo ? [{ id: replyTo.author, name: replyTo.name }] : [];
  set({ saying: { meal, replyTo: replyTo || null, busy: false, note: '', start, text: start, caret: start.length, picked } });
  openSheet('say');
}
export function sendComment(text: string) {
  const say = state.saying;
  if (!say || say.busy) return;
  if (!text) return set({ saying: { ...say, note: 'Напиши хоть что-нибудь.' } });
  set({ saying: { ...say, busy: true, note: '' } });
  const mentions = say.picked.filter((p) => text.includes('@' + p.name)).map((p) => p.id);
  api<{ comments: CommentData[] }>('/comment', { meal: say.meal, text, parent: say.replyTo ? say.replyTo.id : null, mentions }).then((r) => {
    keepThread(say.meal, r.comments);
    closeSheet('say');
  }, (err) => {
    set((s) => (s.saying ? { saying: { ...s.saying, busy: false, note: messageOf(err) } } : {}));
    lostAccess(err);
  });
}
export function removeComment(id: number, meal: number) {
  api<{ comments: CommentData[] }>('/uncomment', { id }).then((r) => { keepThread(meal, r.comments); toast('Комментарий удалён'); }, (err) => toast(messageOf(err)));
}

const partsOf = (meal: Meal) => (meal.detail ? meal.detail.items.map((i) => ({ base: i.base, grams: i.grams })) : []);
export const stepOf = (grams: number) => Math.max(5, Math.round(grams / 10 / 5) * 5);
export function openEdit(id: number) {
  const meal = state.known[id];
  if (!meal || !meal.detail) return;
  set({ editing: { id, parts: partsOf(meal), note: '', busy: false, waiting: false, askNote: '' } });
  openSheet('edit');
}
export function portionOf(base: { grams: number }[], parts: Part[]) {
  const hit = PORTIONS.find((p) => parts.length === base.length && parts.every((part) => part.grams === Math.max(1, Math.round(base[part.base].grams * p[0]))));
  return hit ? hit[0] : null;
}
export function setParts(parts: Part[]) {
  const e = state.editing;
  if (!e || e.busy) return;
  const sorted = parts.slice().sort((a, b) => a.base - b.base);
  outbox = { id: e.id, parts: sorted };
  clearTimeout(editTimer);
  editTimer = window.setTimeout(() => { editTimer = 0; sendEdit(); }, EDIT_DEBOUNCE_MS);
  set({ editing: { ...e, parts: sorted, note: '', waiting: true } });
}
function sendEdit(keepalive?: boolean) {
  if (editInflight || !outbox) return;
  const { id, parts } = outbox;
  outbox = null;
  editInflight = true;
  const settled = () => {
    editInflight = false;
    if (outbox && !editTimer) sendEdit(keepalive);
  };
  api<{ post: Meal }>('/edit', { id, parts }, keepalive).then((r) => {
    remember(r.post);
    const cur = state.editing;
    if (cur && cur.id === id && !outbox) set({ editing: { ...cur, parts: partsOf(state.known[id]), waiting: false } });
    settled();
  }, (err) => {
    const cur = state.editing;
    if (!cur || cur.id !== id) toast(messageOf(err));
    else set({ editing: { ...cur, parts: outbox ? cur.parts : partsOf(state.known[id]), note: messageOf(err), waiting: !!outbox } });
    settled();
  });
}
export function flushEdit(keepalive?: boolean) {
  clearTimeout(editTimer);
  editTimer = 0;
  sendEdit(keepalive);
}
onSheetsDropped((removed) => {
  if (removed.includes('edit')) { flushEdit(); set({ editing: null }); }
});
export function openAsk() {
  const e = state.editing;
  if (!e || e.busy) return;
  set({ editing: { ...e, askNote: '' } });
  openSheet('ask');
}
export function recount(text: string) {
  const e = state.editing;
  if (!e || e.busy) return;
  if (!text) return set({ editing: { ...e, askNote: 'Напиши, что на фото.' } });
  flushEdit();
  set({ editing: { ...e, busy: true, askNote: '' } });
  api<{ post: Meal; left: number }>('/fix', { id: e.id, note: text }).then((r) => {
    remember(r.post);
    const cur = state.editing;
    if (!cur || cur.id !== e.id) return;
    set({ editing: { ...cur, busy: false, waiting: false, parts: partsOf(state.known[e.id]), note: 'Пересчитано. Осталось оценок на сегодня: ' + r.left } });
    closeSheet('ask');
  }, (err) => {
    const cur = state.editing;
    if (!cur || cur.id !== e.id) return toast(messageOf(err));
    set({ editing: { ...cur, busy: false, askNote: messageOf(err) } });
    lostAccess(err);
  });
}

const hide = (id: number, on: boolean) => set((s) => {
  const hidden = { ...s.hidden };
  if (on) hidden[id] = true;
  else delete hidden[id];
  return { hidden };
});
const forget = (id: number) => set((s) => {
  const known = { ...s.known };
  delete known[id];
  return { known };
});
export function removePost(id: number) {
  if (state.hidden[id]) return;
  if (state.editing && state.editing.id === id) flushEdit();
  const onPost = currentPath().endsWith('/p/' + id);
  hide(id, true);
  closeSheetsThen(() => {
    if (onPost) nav.back();
    toast('Пост удалён', 'Вернуть', UNDO_DELETE_MS, () => hide(id, false), () => {
      api('/delete', { id }, true).then(() => { forget(id); afterChange(); }, (err) => {
        hide(id, false);
        toast(messageOf(err));
      });
    });
  });
}

function shrink(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => {
      try {
        const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
        canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error(UNREADABLE);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        reject(new Error(UNREADABLE));
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(UNREADABLE)); };
    img.src = url;
  });
}
function withMyPost(home: Home, meal: Meal): Home {
  const me = state.me;
  const start = home.days.length && dayKey(home.days[0].start) === dayKey(meal.at) ? home.days[0] : null;
  const ateToday = home.meals.some((id) => state.known[id] && state.known[id].mine && id !== meal.id && dayKey(state.known[id].at) === dayKey(meal.at));
  const today = start ? { ...start, meals: start.meals + 1, people: start.people + (ateToday ? 0 : 1), kcal: start.kcal + middle(meal) }
    : { start: meal.at, meals: 1, people: 1, kcal: middle(meal) };
  const mine = home.fresh.find((p) => p.id === meal.author);
  const fresh = [{ id: meal.author, name: mine ? mine.name : me?.name || '', avatar: mine ? mine.avatar : me?.avatar || '', streak: mine ? mine.streak : null, meals: (mine ? mine.meals : []).concat(meal.id) }]
    .concat(home.fresh.filter((p) => p.id !== meal.author));
  return { ...home, meals: [meal.id].concat(home.meals.filter((x) => x !== meal.id)), days: [today].concat(start ? home.days.slice(1) : home.days), fresh };
}
export function addMeal(files: File[]) {
  finishToast();
  if (files.length > MAX_SHOTS) return toast('Не больше ' + MAX_SHOTS + ' фото в одну тарелку.');
  let preview = '';
  Promise.all(files.map(shrink))
    .then((images) => {
      preview = images[0];
      closeSheetsThen(() => {
        if (currentPath() !== '/feed') nav.root('/feed');
        feedScroll.toTop();
      });
      set({ pending: { preview, count: images.length } });
      return api<{ post: Meal | null }>('/estimate', images.length > 1 ? { images } : { image: images[0] });
    })
    .then((r) => {
      if (!r.post) {
        set({ pending: null });
        return toast('Еды не нашёл. МВД Добрянки тоже ничего не нашло.');
      }
      const post = r.post;
      const [id] = remember({ ...post, preview });
      set((s) => ({ pending: null, home: s.home ? withMyPost(s.home, state.known[id]) : s.home }));
      toast('Опубликовано: ' + kcalText(post), 'Отменить', UNDO_POST_MS, () => {
        hide(id, true);
        api('/delete', { id }).then(() => { forget(id); afterChange(); }, (err) => {
          hide(id, false);
          toast(messageOf(err));
        });
      });
      afterChange();
    })
    .catch((err: unknown) => {
      set({ pending: null });
      toast(messageOf(err));
      lostAccess(err);
    });
}

function seenMarks(): Record<number, number> {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}') || {}; } catch { return {}; }
}
export const seenAt = (id: number) => seenMarks()[id] || 0;
export function markSeen(id: number, at: number) {
  const marks = seenMarks();
  if ((marks[id] || 0) >= at) return;
  marks[id] = at;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(marks)); } catch { return; }
}
export function freshPeople(): StoryPerson[] {
  return ((state.home && state.home.fresh) || []).map((p) => {
    const meals = visibleIds(p.meals);
    return { id: p.id, name: p.name, avatar: p.avatar, streak: p.streak, meals, at: meals.length ? state.known[meals[meals.length - 1]].at : 0 };
  }).filter((p) => p.meals.length).sort((a, b) => b.at - a.at);
}
function firstUnseen(p: StoryPerson) {
  const seen = seenAt(p.id);
  const i = p.meals.findIndex((id) => state.known[id].at > seen);
  return i < 0 ? 0 : i;
}
export function openStory(index: number) {
  const people = freshPeople();
  if (!people[index]) return;
  set({ story: { people, p: index, i: firstUnseen(people[index]), held: false, away: document.hidden } });
  openSheet('story');
}
export function showStory(p: number, i: number, step: number): void {
  const s = state.story;
  if (!s) return;
  const people = s.people;
  if (p >= people.length) return closeSheet('story');
  if (p < 0) { p = 0; i = 0; step = 1; }
  if (i < 0) {
    if (p === 0) { i = 0; step = 1; } else { p -= 1; i = people[p].meals.length - 1; }
  }
  if (i >= people[p].meals.length) return showStory(p + 1, p + 1 < people.length ? firstUnseen(people[p + 1]) : 0, 1);
  const id = people[p].meals[i];
  if (state.hidden[id] || !state.known[id]) return showStory(p, i + step, step);
  set({ story: { ...s, p, i } });
}

export const plateCount = (n: number) => n + ' ' + plates(n);
