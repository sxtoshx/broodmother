import { IonButton, IonContent, IonHeader, IonIcon, IonPage, IonRefresher, IonRefresherContent, IonTitle, IonToolbar } from '@ionic/react';
import { close, notifications, trophy } from 'ionicons/icons';
import { photoUrl } from '../api';
import { ago } from '../format';
import { crown } from '../icons';
import { loadInbox, openInboxItem } from '../data';
import { checkPush, enableFromNudge, hideNudge, PUSH_HINTS } from '../push';
import { useLiveView } from '../live';
import { useApp } from '../store';
import type { InboxData, InboxItem } from '../types';
import { Avatar, Photo } from '../ui/bits';
import { reactionOf } from '../ui/social';

const GHOST_INBOX = 5;
const WIN_WORDS: Record<string, string> = { day: 'блюдо дня', week: 'блюдо недели', month: 'блюдо месяца' };

function caption(i: InboxItem) {
  if (i.kind === 'reply') return 'ответ на твой комментарий';
  if (i.kind === 'mention') return 'упоминание';
  if (i.kind === 'comment') return 'комментарий к «' + i.dish + '»';
  if (i.kind === 'reaction') return 'реакция на «' + i.dish + '»';
  if (i.kind === 'won') return 'Твоя тарелка «' + i.dish + '» — ' + (WIN_WORDS[i.period || ''] || 'победитель');
  return 'Ты — мэр недели';
}

function Row({ i }: { i: InboxItem }) {
  const reaction = i.kind === 'reaction' ? reactionOf(i.reaction) : null;
  return (
    <li>
      <button type="button" id={'n-' + i.id} className={'inbox-row' + (i.author ? '' : ' win')} onClick={() => openInboxItem(i)}>
        {i.author ? <Avatar name={i.name || ''} src={i.avatar} /> : <span className="inbox-badge"><IonIcon icon={i.kind === 'mayor' ? crown : trophy} /></span>}
        <span className="inbox-text">
          <span className="inbox-line">{i.author ? <b>{i.name} </b> : null}{caption(i)}</span>
          {i.text ? <span className="inbox-quote">{i.text}</span> : reaction ? <span className="inbox-emoji" aria-label={reaction.title}>{reaction.emoji}</span> : null}
          <small>{ago(i.at)}</small>
        </span>
        {i.photo ? <span className="inbox-thumb"><Photo src={photoUrl(i.photo)} lazy /></span> : null}
      </button>
    </li>
  );
}

function Nudge() {
  const s = useApp(), push = s.push, install = push === 'install';
  if (s.nudgeHidden || !(install || push === 'off' || push === 'busy')) return null;
  return (
    <div className="nudge">
      <span className="inbox-badge"><IonIcon icon={notifications} /></span>
      <span className="nudge-text">
        <b>Уведомления выключены</b>
        <small>{install ? PUSH_HINTS.install : 'Ответы, реакции и победы ждут здесь, пока не заглянешь. Включи, и узнаешь сразу.'}</small>
        {install ? null : <IonButton size="small" disabled={push === 'busy'} onClick={enableFromNudge}>Включить</IonButton>}
      </span>
      <button type="button" className="nudge-close" aria-label="Скрыть" onClick={hideNudge}><IonIcon icon={close} /></button>
    </div>
  );
}

function Body({ box }: { box: InboxData | null }) {
  if (!box) return <ul className="inbox-list">{Array.from({ length: GHOST_INBOX }, (_, k) => <li key={k}><span className="inbox-row ghost"><span className="ava ava-m" /><span className="inbox-text"><i /><i /></span></span></li>)}</ul>;
  if (!box.items.length) return <p className="empty">{box.error || 'Пока тихо. Сюда придут ответы, реакции и победы.'}</p>;
  const fresh = box.items.filter((i) => box.fresh.includes(i.id)), old = box.items.filter((i) => !box.fresh.includes(i.id));
  return (
    <>
      {fresh.length ? <><h3 className="sec-title">Новые</h3><ul className="inbox-list">{fresh.map((i) => <Row key={i.id} i={i} />)}</ul></> : null}
      {old.length ? <><h3 className="sec-title">Раньше</h3><ul className="inbox-list">{old.map((i) => <Row key={i.id} i={i} />)}</ul></> : null}
    </>
  );
}

export default function InboxPage() {
  const s = useApp();
  useLiveView((live) => {
    loadInbox(live);
    if (!live) checkPush();
  });
  return (
    <IonPage>
      <IonHeader translucent className="kal-header"><IonToolbar><IonTitle>Колокольчик</IonTitle></IonToolbar></IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense"><IonToolbar><IonTitle size="large">Колокольчик</IonTitle></IonToolbar></IonHeader>
        <IonRefresher slot="fixed" onIonRefresh={(e) => { loadInbox().finally(() => e.detail.complete()); }}><IonRefresherContent /></IonRefresher>
        <section className="inbox"><Nudge /><Body box={s.inbox} /></section>
      </IonContent>
    </IonPage>
  );
}
