import { ONBOARDED_KEY, set } from './store';

export function finishOnboarding() {
  try { localStorage.setItem(ONBOARDED_KEY, '1'); } catch { }
  set({ onboarded: true });
}
export function replayOnboarding() {
  try { localStorage.removeItem(ONBOARDED_KEY); } catch { }
  set({ onboarded: false });
}
