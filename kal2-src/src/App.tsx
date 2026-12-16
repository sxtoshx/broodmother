import { useContext, useEffect, useRef, useState } from 'react';
import { Navigate, Route } from 'react-router-dom';
import {
  IonApp, IonBadge, IonIcon, IonLabel, IonRouterOutlet, IonSpinner, IonTabBar, IonTabButton, IonTabs, IonToast, NavContext, useIonRouter,
} from '@ionic/react';
import { IonReactHashRouter } from '@ionic/react-router';
import { add, notifications, notificationsOutline, restaurant, restaurantOutline } from 'ionicons/icons';
import { crown } from './icons';
import { addMeal, feedScroll, MAX_SHOTS } from './data';
import { currentPath, currentTab, finishToast, nav, toast, useApp } from './store';
import { Avatar } from './ui/bits';
import FeedPage from './pages/FeedPage';
import PostPage from './pages/PostPage';
import PersonPage, { MePage } from './pages/PersonPage';
import BoardPage from './pages/BoardPage';
import InboxPage from './pages/InboxPage';
import SettingsPage from './pages/SettingsPage';
import GatePage from './pages/GatePage';
import { Onboarding } from './pages/OnboardingPage';
import { AskSheet, EditSheet, ForgetSheet } from './sheets/Sheets';
import { SaySheet } from './sheets/SaySheet';
import { StorySheet } from './sheets/StorySheet';

function RouterBridge() {
  const router = useIonRouter();
  const tabs = useContext(NavContext);
  useEffect(() => {
    nav.push = (path) => router.push(path, 'forward', 'push');
    nav.root = (path) => {
      const tab = path.split('/')[1];
      if (currentTab() === tab) tabs.resetTab(tab, path);
      else router.push(path, 'none', 'push');
    };
    nav.back = () => { if (router.canGoBack()) router.goBack(); else router.push('/' + currentPath().split('/')[1], 'back', 'replace'); };
  }, [router, tabs]);
  return null;
}

const stacked = (tab: string) => [
  <Route key={tab + 'p'} path={tab + '/p/:id'} element={<PostPage />} />,
  <Route key={tab + 'u'} path={tab + '/u/:id'} element={<PersonPage />} />,
];

function Tabs() {
  const s = useApp();
  return (
    <IonTabs>
      <IonRouterOutlet>
        <Route path="feed" element={<FeedPage />} />
        {stacked('feed')}
        <Route path="top" element={<BoardPage />} />
        {stacked('top')}
        <Route path="inbox" element={<InboxPage />} />
        {stacked('inbox')}
        <Route path="me" element={<MePage />} />
        <Route path="me/settings" element={<SettingsPage />} />
        {stacked('me')}
        <Route index element={<Navigate to="/feed" replace />} />
        <Route path="*" element={<Navigate to="/feed" replace />} />
      </IonRouterOutlet>
      <IonTabBar slot="bottom" id="tabbar" className="kal-tabbar">
        <IonTabButton tab="feed" href="/feed" onClick={() => { if (currentPath() === '/feed') feedScroll.toTop(); }}>
          <IonIcon ios={restaurantOutline} md={restaurantOutline} icon={restaurant} aria-hidden="true" />
          <IonLabel>Лента</IonLabel>
        </IonTabButton>
        <IonTabButton tab="top" href="/top">
          <IonIcon icon={crown} aria-hidden="true" />
          <IonLabel>Обжоры</IonLabel>
        </IonTabButton>
        <IonTabButton tab="eat" disabled className="eat-slot" aria-hidden="true">
          <span className="eat-gap" />
        </IonTabButton>
        <IonTabButton tab="inbox" href="/inbox">
          <IonIcon icon={s.unread ? notifications : notificationsOutline} aria-hidden="true" />
          <IonLabel>Колокольчик</IonLabel>
          {s.unread ? <IonBadge color="danger" aria-label={'новых: ' + s.unread}>{s.unread > 9 ? '9+' : s.unread}</IonBadge> : null}
        </IonTabButton>
        <IonTabButton tab="me" href="/me">
          {s.me ? <Avatar name={s.me.name} src={s.me.avatar} size="s" /> : <span className="ava ava-s" />}
          <IonLabel>Я</IonLabel>
        </IonTabButton>
      </IonTabBar>
    </IonTabs>
  );
}

function Toast() {
  const s = useApp(), t = s.toast;
  return (
    <IonToast isOpen={!!t} message={t ? t.text : ''} position="bottom" positionAnchor="tabbar" swipeGesture="vertical" className="kal-toast"
      buttons={t && t.press ? [{ text: t.action + ' (' + t.left + ')', handler: () => { if (t.press) t.press(); return false; } }] : []}
      onDidDismiss={() => { if (t) finishToast(); }} />
  );
}

export default function App() {
  const s = useApp();
  const file = useRef<HTMLInputElement>(null);
  const [presenting, setPresenting] = useState<HTMLElement | null>(null);
  useEffect(() => { setPresenting(document.querySelector<HTMLElement>('ion-router-outlet') || null); }, [s.phase]);
  const pick = () => { if (!s.pending && file.current) file.current.click(); };
  if (s.phase !== 'app') {
    return (
      <IonApp>
        <GatePage />
        <Toast />
      </IonApp>
    );
  }
  return (
    <IonApp>
      <IonReactHashRouter>
        <RouterBridge />
        <IonRouterOutlet>
          <Route path="/*" element={<Tabs />} />
        </IonRouterOutlet>
      </IonReactHashRouter>
      {s.onboarded ? <button type="button" className={'eat' + (s.pending ? ' busy' : '')} disabled={!!s.pending} onClick={pick}
        aria-label={s.pending ? 'Нейросеть считает твою тарелку' : 'Я поел: добавить фото еды'}>
        {s.pending ? <IonSpinner name="crescent" /> : <IonIcon icon={add} />}
      </button> : null}
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={(e) => {
        const list = Array.from(e.target.files || []);
        e.target.value = '';
        if (list.length > MAX_SHOTS) return toast('Не больше ' + MAX_SHOTS + ' фото в одну тарелку.');
        if (list.length) addMeal(list);
      }} />
      <EditSheet />
      <AskSheet presenting={presenting} />
      <SaySheet presenting={presenting} />
      <ForgetSheet presenting={presenting} />
      <StorySheet />
      <Onboarding />
      <Toast />
    </IonApp>
  );
}
