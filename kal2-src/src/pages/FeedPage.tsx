import { useEffect, useRef } from 'react';
import {
  IonContent, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonPage, IonRefresher, IonRefresherContent, IonTitle, IonToolbar,
} from '@ionic/react';
import { arrowUp, flame, people, pin, restaurant } from 'ionicons/icons';
import { ago, BLANK, dayKey, dayName, newYearsEve, number, plural, plates, revealText, RUBRICS } from '../format';
import { feedScroll, freshPeople, loadMore, maybeShowIncoming, openStory, refreshHome, seenAt, showIncoming } from '../data';
import { isMayor, state, useApp, visibleIds } from '../store';
import type { DayStats } from '../types';
import { Avatar, Ghosts, Tile } from '../ui/bits';
import { Logo } from '../ui/Logo';

const GHOST_TILES = 6, GHOST_PEOPLE = 5, STORY_FLAME = 3;

function Stories() {
  const s = useApp();
  if (!s.home) {
    return (
      <div className="stories" aria-label="Кто ел за сутки">
        {Array.from({ length: GHOST_PEOPLE }, (_, i) => <span key={i} className="story ghost"><span className="ring" /><b>{BLANK}</b><small>{BLANK}</small></span>)}
      </div>
    );
  }
  const list = freshPeople();
  if (!list.length) return <p className="stories-empty">За сутки ещё никто не ел. Начни ты.</p>;
  return (
    <div className="stories" aria-label="Кто ел за сутки">
      {list.map((p, index) => {
        const unseen = p.at > seenAt(p.id);
        return (
          <button type="button" key={p.id} className="story" onClick={() => openStory(index)}
            aria-label={p.name + ', ' + p.meals.length + ' ' + plates(p.meals.length) + ' за сутки' + (unseen ? ', есть новое' : '')}>
            <span className={'ring' + (unseen ? ' fresh' : '')}><Avatar name={p.name} src={p.avatar} crowned={isMayor(p.id)} size="l" /></span>
            {p.streak && p.streak >= STORY_FLAME ? <span className="flame" aria-label={p.streak + ' ' + plural(p.streak, 'день', 'дня', 'дней') + ' подряд'}><IonIcon icon={flame} />{p.streak}</span> : null}
            <b>{p.name}</b><small>{ago(p.at)}</small>
          </button>
        );
      })}
    </div>
  );
}

function Pins() {
  const s = useApp(), home = s.home;
  return (
    <section className="pins" aria-labelledby="pinsTitle">
      <h2 id="pinsTitle" className="sec-title"><IonIcon icon={pin} />Лучшие</h2>
      <div className="pins-row">
        {RUBRICS.map((r) => {
          if (!home) return <span key={r.kind} className="pin-card ghost" />;
          const p = home.pins[r.kind], id = p && p.meal;
          if (!p || !id || s.hidden[id] || !s.known[id]) {
            return <div key={r.kind} className="pin-card empty"><IonIcon icon={pin} /><b>{r.title}</b><small>{p ? revealText(r.kind, p) : BLANK}</small></div>;
          }
          return <div key={r.kind} className="pin-card"><Tile id={id} label={r.title} /></div>;
        })}
      </div>
    </section>
  );
}

function DayMeta({ stats }: { stats: DayStats }) {
  const parts: [string, number, string][] = [
    [restaurant, stats.meals, plates(stats.meals)],
    [people, stats.people, plural(stats.people, 'человек', 'человека', 'человек')],
    [flame, stats.kcal, 'ккал'],
  ];
  return <span className="day-meta">{parts.map((p) => <span key={p[2]} className="num" aria-label={number(p[1]) + ' ' + p[2]}><IonIcon icon={p[0]} />{number(p[1])}</span>)}</span>;
}

function Days() {
  const s = useApp(), home = s.home;
  if (!home) return <section className="day"><div className="day-head"><h2>Сегодня</h2></div><Ghosts count={GHOST_TILES} /></section>;
  const groups: { key: string; t: number; ids: number[] }[] = [], byKey: Record<string, { key: string; t: number; ids: number[] }> = {};
  const today = dayKey(Date.now());
  const add = (key: string, t: number) => { byKey[key] = { key, t, ids: [] }; groups.push(byKey[key]); };
  if (s.pending) add(today, Date.now());
  visibleIds(home.meals).forEach((id) => {
    const key = dayKey(state.known[id].at);
    if (!byKey[key]) add(key, state.known[id].at);
    byKey[key].ids.push(id);
  });
  if (!groups.length) return <p className="feed-empty">Пусто. Сфоткай первую тарелку.</p>;
  return (
    <>
      {groups.map((g) => {
        const stats = home.days.find((d) => dayKey(d.start) === g.key);
        return (
          <section key={g.key} className="day">
            <div className="day-head"><h2>{newYearsEve(g.t) ? 'Последний ужин года' : dayName(g.t)}</h2>{stats ? <DayMeta stats={stats} /> : null}</div>
            <div className="grid">
              {s.pending && g.key === today ? (
                <div className="tile mine pending">
                  <img className="preview" src={s.pending.preview} alt="Твоя еда" />
                  <span className="tile-wait"><i />Нейросеть считает…</span>
                  {s.pending.count > 1 ? <span className="tile-count">×{s.pending.count}</span> : null}
                </div>
              ) : null}
              {g.ids.map((id) => <Tile key={id} id={id} withAuthor />)}
            </div>
          </section>
        );
      })}
    </>
  );
}

export default function FeedPage() {
  const s = useApp();
  const content = useRef<HTMLIonContentElement>(null);
  useEffect(() => {
    feedScroll.toTop = () => { content.current?.scrollToTop(320); };
    return () => { feedScroll.toTop = () => {}; };
  }, []);
  const waiting = s.incoming.length;
  return (
    <IonPage>
      <IonHeader translucent className="kal-header">
        <IonToolbar>
          <IonTitle><button type="button" className="logo-btn" aria-label="КАЛории, наверх" onClick={() => feedScroll.toTop()}><Logo /></button></IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen ref={content} scrollEvents onIonScroll={(e) => { feedScroll.top = e.detail.scrollTop; maybeShowIncoming(); }}>
        <IonHeader collapse="condense" className="kal-header-large">
          <IonToolbar><IonTitle size="large"><Logo /></IonTitle></IonToolbar>
        </IonHeader>
        <IonRefresher slot="fixed" onIonRefresh={(e) => { Promise.resolve(refreshHome()).finally(() => e.detail.complete()); }}>
          <IonRefresherContent />
        </IonRefresher>
        {waiting ? (
          <button type="button" slot="fixed" className="fresh-pill" onClick={() => { showIncoming(); feedScroll.toTop(); }}>
            <IonIcon icon={arrowUp} />{number(waiting)} {plural(waiting, 'новая', 'новые', 'новых')}
          </button>
        ) : null}
        <Stories />
        <Pins />
        <Days />
        <IonInfiniteScroll disabled={!s.home || !s.home.more} onIonInfinite={(e) => { loadMore().finally(() => e.target.complete()); }}>
          <IonInfiniteScrollContent loadingText="Загружаю…" />
        </IonInfiniteScroll>
      </IonContent>
    </IonPage>
  );
}
