import { useParams } from 'react-router-dom';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonPage, IonTitle, IonToolbar, useIonRouter } from '@ionic/react';
import { fadeBack } from '../ui/fade';
import {
  barbellOutline, calendarOutline, eyeOffOutline, fastFoodOutline, flame, moonOutline, restaurant, ribbonOutline, settingsOutline, trophy,
} from 'ionicons/icons';
import { BLANK, number, plates, plural, when } from '../format';
import { loadPerson } from '../data';
import { crown, sandwich, sunrise, weight } from '../icons';
import { useLiveView } from '../live';
import { currentTab, isMayor, nav, toast, useApp, visibleIds } from '../store';
import type { PersonData } from '../types';
import { Avatar, Ghosts, Tile } from '../ui/bits';

const GHOST_PERSON = 6;
const BADGE_ICONS: Record<string, string> = {
  mayor: crown, day: trophy, week: trophy, month: trophy, night: moonOutline, early: sunrise, streak7: calendarOutline, streak30: calendarOutline,
  shawarma: sandwich, heavy: weight, hundred: ribbonOutline,
};

function Spark({ chart }: { chart: (number | null)[] }) {
  const values = chart.filter((v): v is number => v !== null);
  const top = Math.max(1, ...values), today = values.length - 1;
  const days = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'];
  return (
    <div className="spark" aria-hidden="true">
      {chart.map((v, i) => (
        <span key={i} className={'spark-col' + (i === today ? ' today' : v ? '' : ' none')}>
          <i style={v ? { height: Math.max(8, Math.round((v / top) * 100)) + '%' } : undefined} />
          <small>{days[i]}</small>
        </span>
      ))}
    </div>
  );
}

function Profile({ p }: { p: PersonData }) {
  if (!p.streak) return <div className="profile"><div className="pcard veil"><IonIcon icon={eyeOffOutline} /><b>Статистика скрыта</b></div></div>;
  const days = (p.chart || []).filter((v): v is number => v !== null), sum = days.reduce((a, v) => a + v, 0), average = days.length ? Math.round(sum / days.length) : 0;
  const week = !p.chart ? 'калории скрыты' : sum ? 'в среднем ' + number(average) + ' ккал в день' : 'пока пусто';
  const badges = p.badges || [];
  return (
    <div className="profile">
      <div className="pcard"><div className="pline"><b>Эта неделя</b><span>{week}</span></div>{p.chart ? <Spark chart={p.chart} /> : null}</div>
      <div className="pcard row"><IonIcon icon={fastFoodOutline} /><div className="pline">{p.favorite
        ? <><b>{p.favorite.name}</b><span>любимое блюдо, {p.favorite.count} {plates(p.favorite.count)}</span></>
        : <><b>Любимого блюда пока нет</b><span>{BLANK}</span></>}</div></div>
      <div className="badges" aria-label="Значки">
        {badges.length ? badges.map((b) => (
          <button key={b.code} type="button" className="badge" onClick={() => toast(b.title + ': ' + b.why.charAt(0).toLowerCase() + b.why.slice(1))}>
            <IonIcon icon={BADGE_ICONS[b.code] || barbellOutline} />{b.title}{b.count ? ' ×' + b.count : ''}
          </button>
        )) : <span className="badges-none">Значков пока нет</span>}
      </div>
    </div>
  );
}

export function Dossier({ id, own }: { id: number; own: boolean }) {
  const s = useApp();
  useLiveView(() => loadPerson(id));
  const p = s.people[id], w = s.who[id] || { name: '', avatar: '' };
  const name = (p && p.name) || w.name || '', avatar = (p && p.avatar) || w.avatar || '', mayor = p ? !!p.mayor : isMayor(id);
  const loaded = !!(p && p.meals);
  const stats: [string, string, string][] = [
    [flame, loaded && p ? (p.week.kcal === null ? '—' : number(p.week.kcal)) : '', 'ккал за неделю'],
    [trophy, loaded && p ? (p.week.place ? p.week.place + '-й' : '—') : '', 'в «Обжорах»'],
    [restaurant, loaded && p ? number(p.total) : '', loaded && p ? plates(p.total) : 'тарелок'],
  ];
  let grid;
  if (p && p.error) grid = <p className="empty">{p.error}</p>;
  else if (!loaded || !p) grid = <Ghosts count={GHOST_PERSON} />;
  else {
    const ids = visibleIds(p.meals);
    grid = ids.length ? <div className="grid">{ids.map((mid) => <Tile key={mid} id={mid} />)}</div> : <p className="empty">Тарелок пока нет.</p>;
  }
  const status = (mayor ? 'Мэр Добрянки' : 'Житель Добрянки') + (loaded && p && p.last ? ', ел ' + when(p.last) : '');
  const streak = loaded && p ? p.streak : undefined;
  let tag = '';
  if (streak && streak.now) tag = streak.now + ' ' + plural(streak.now, 'день', 'дня', 'дней') + ' подряд' + (streak.best > streak.now ? ' · рекорд ' + streak.best : '');
  else if (streak && own) tag = streak.best ? 'Рекорд серии: ' + streak.best : 'Серии пока нет';
  return (
    <section className="person">
      <div className="person-head">
        <Avatar name={name} src={avatar} crowned={mayor} size="xl" />
        <h2>{name || BLANK}</h2>
        <p>{loaded || mayor ? status : BLANK}</p>
        <span className={'streak-tag' + (tag ? '' : ' unset') + (streak && !streak.now ? ' cold' : '')}>{tag ? <><IonIcon icon={flame} />{tag}</> : BLANK}</span>
      </div>
      <div className="stats">
        {stats.map((st) => <div key={st[2]} className={'stat' + (loaded ? '' : ' wait')}><IonIcon icon={st[0]} /><b className="num">{st[1] || BLANK}</b><span>{st[2]}</span></div>)}
      </div>
      {loaded && p ? <Profile p={p} /> : <div className="profile"><div className="pcard wait" /><div className="pcard wait small" /></div>}
      <h3 className="sec-title">Тарелки</h3>
      {grid}
    </section>
  );
}

export default function PersonPage() {
  const s = useApp();
  const router = useIonRouter();
  const id = Number(useParams().id) || 0;
  const title = (s.people[id] && s.people[id]?.name) || (s.who[id] && s.who[id].name) || '';
  return (
    <IonPage>
      <IonHeader translucent className="kal-header">
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref={'/' + currentTab()} text="Назад" routerAnimation={router.canGoBack() ? undefined : fadeBack} /></IonButtons>
          <IonTitle>{title}</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen><Dossier key={id} id={id} own={!!s.me && s.me.id === id} /></IonContent>
    </IonPage>
  );
}

export function MePage() {
  const s = useApp();
  const id = s.me ? s.me.id : 0;
  return (
    <IonPage>
      <IonHeader translucent className="kal-header">
        <IonToolbar>
          <IonTitle>Моё досье</IonTitle>
          <IonButtons slot="end"><IonButton aria-label="Настройки" onClick={() => nav.push('/me/settings')}><IonIcon slot="icon-only" icon={settingsOutline} /></IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense"><IonToolbar><IonTitle size="large">Моё досье</IonTitle></IonToolbar></IonHeader>
        {id ? <Dossier id={id} own /> : null}
      </IonContent>
    </IonPage>
  );
}
