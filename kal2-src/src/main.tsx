import { createRoot } from 'react-dom/client';
import { createAnimation, iosTransitionAnimation, setupIonicReact, type TransitionOptions } from '@ionic/react';
import '@ionic/react/css/core.css';
import '@ionic/react/css/normalize.css';
import '@ionic/react/css/structure.css';
import '@ionic/react/css/typography.css';
import '@ionic/react/css/padding.css';
import '@ionic/react/css/text-alignment.css';
import '@ionic/react/css/flex-utils.css';
import '@ionic/react/css/display.css';
import '@ionic/react/css/palettes/dark.class.css';
import './theme/fonts.css';
import './theme/tokens.css';
import './theme/app.css';
import App from './App';
import { holdLink, check, prepare } from './auth';
import { flushEdit, openLink, routeOfLink } from './data';
import { festive } from './format';
import { startLive } from './live';
import { finishToast, forgetStaleSheets, onPopState, state } from './store';

const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const browserOwnsBack = (navEl: HTMLElement, opts: TransitionOptions) => (opts.direction === 'back'
  ? createAnimation().addElement(opts.enteringEl).duration(0).fromTo('opacity', '1', '1')
  : iosTransitionAnimation(navEl, opts));
setupIonicReact({ mode: 'ios', swipeBackEnabled: standalone, hardwareBackButton: false, ...(standalone ? {} : { navAnimation: browserOwnsBack }) });

document.documentElement.classList.add('ion-palette-dark');
document.documentElement.classList.toggle('festive', festive(Date.now()));

forgetStaleSheets();
const legacy = routeOfLink(location.hash) ? location.hash : '';
if (legacy) {
  holdLink(legacy);
  history.replaceState(null, '', location.pathname + location.search + '#/feed');
}
addEventListener('popstate', () => {
  const pasted = routeOfLink(location.hash) ? location.hash : '';
  if (pasted) {
    history.replaceState(null, '', location.pathname + location.search + '#/feed');
    if (state.me) openLink(pasted);
    else holdLink(pasted);
  }
  onPopState();
});
addEventListener('pagehide', () => { flushEdit(true); finishToast(); });

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e: MessageEvent<{ open?: string }>) => {
    if (e.data && e.data.open && state.me) openLink(e.data.open);
  });
}
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);
startLive();
prepare();
check();
