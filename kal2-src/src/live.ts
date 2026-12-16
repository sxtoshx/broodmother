import { useEffect, useRef } from 'react';
import { useIonViewWillEnter, useIonViewWillLeave } from '@ionic/react';
import { lastRefresh, refreshHome } from './data';
import { state } from './store';

const FEED_POLL_MS = 20000;
const active = new Set<() => void>();

export function liveTick() {
  if (document.hidden || !state.me || !state.home || state.loadingMore) return;
  refreshHome(true);
  active.forEach((fn) => fn());
}
export function startLive() {
  setInterval(liveTick, FEED_POLL_MS);
  const wake = () => { if (!document.hidden && Date.now() - lastRefresh() > FEED_POLL_MS) liveTick(); };
  document.addEventListener('visibilitychange', wake);
  addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
}

export function useLiveView(load: (live: boolean) => void) {
  const latest = useRef(load);
  latest.current = load;
  const tick = useRef<(() => void) | null>(null);
  const start = () => {
    if (tick.current) return;
    latest.current(false);
    const run = () => latest.current(true);
    tick.current = run;
    active.add(run);
  };
  const stop = () => {
    if (tick.current) active.delete(tick.current);
    tick.current = null;
  };
  useEffect(() => {
    start();
    return stop;
  }, []);
  useIonViewWillEnter(start);
  useIonViewWillLeave(stop);
}

export function useViewInterval(fn: () => void, ms: number, key: unknown) {
  const latest = useRef(fn);
  latest.current = fn;
  const on = useRef(true);
  useIonViewWillEnter(() => { on.current = true; });
  useIonViewWillLeave(() => { on.current = false; });
  useEffect(() => {
    latest.current();
    const timer = setInterval(() => { if (on.current && !document.hidden) latest.current(); }, ms);
    return () => clearInterval(timer);
  }, [ms, key]);
}
