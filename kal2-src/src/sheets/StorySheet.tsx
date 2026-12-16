import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { IonIcon, IonModal } from '@ionic/react';
import { albums, close } from 'ionicons/icons';
import { photoUrl } from '../api';
import { ago, kcalHidden, middle, number } from '../format';
import { markSeen, openPerson, showStory } from '../data';
import { closeSheet, isMayor, set, sheetOpen, state, useApp } from '../store';
import { Avatar, Photo } from '../ui/bits';
import { StoryReact } from '../ui/social';

const SWIPE_PX = 60, TAP_MS = 280;

function StoryCard() {
  const s = useApp(), st = s.story;
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const eater = st && st.people[st.p], id = eater ? eater.meals[st.i] : 0, meal = id ? s.known[id] : undefined;
  useEffect(() => {
    const away = () => set((x) => (x.story ? { story: { ...x.story, away: document.hidden } } : {}));
    document.addEventListener('visibilitychange', away);
    return () => document.removeEventListener('visibilitychange', away);
  }, []);
  useEffect(() => { if (eater && meal) markSeen(eater.id, meal.at); }, [eater && eater.id, id]);
  if (!st || !eater || !meal) return null;
  const paused = st.held || st.away;
  const hold = (held: boolean) => set((x) => (x.story ? { story: { ...x.story, held } } : {}));
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    press.current = { x: e.clientX, y: e.clientY, at: Date.now() };
    hold(true);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = press.current;
    press.current = null;
    if (!start || !state.story) return;
    hold(false);
    if (!sheetOpen(state, 'story')) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (dy > SWIPE_PX * 1.4 && Math.abs(dy) > Math.abs(dx)) return closeSheet('story');
    if (Date.now() - start.at > TAP_MS || Math.abs(dx) > 16 || Math.abs(dy) > 16) return;
    const box = e.currentTarget.getBoundingClientRect();
    if (e.clientX - box.left < box.width / 3) showStory(st.p, st.i - 1, -1);
    else showStory(st.p, st.i + 1, 1);
  };
  return (
    <div className="story-card" tabIndex={-1} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { press.current = null; hold(false); }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') showStory(st.p, st.i - 1, -1); if (e.key === 'ArrowRight') showStory(st.p, st.i + 1, 1); }}>
      <div className="story-stage"><Photo key={id} src={photoUrl(meal.photo)} alt={meal.items.join(', ')} /></div>
      <div className="story-top">
        <div className="segs">
          {eater.meals.map((mid, k) => (
            <span key={eater.id + ':' + mid}>
              {k === st.i ? <i key={st.p + ':' + st.i} className={'run' + (paused ? ' paused' : '')} onAnimationEnd={() => showStory(st.p, st.i + 1, 1)} /> : <i className={k < st.i ? 'done' : ''} />}
            </span>
          ))}
        </div>
        <div className="story-head">
          <button type="button" className="who" onClick={() => openPerson(eater.id)}>
            <Avatar name={eater.name} src={eater.avatar} crowned={isMayor(eater.id)} size="s" />
            <span className="who-text"><b>{eater.name}</b><small>{ago(meal.at)}</small></span>
          </button>
          <button type="button" className="story-close" aria-label="Закрыть" onClick={() => closeSheet('story')}><IonIcon icon={close} /></button>
        </div>
      </div>
      <div className="story-foot">
        <p><b className="num">{kcalHidden(meal) ? 'калории скрыты' : '~' + number(middle(meal)) + ' ккал'}</b>{meal.items.join(', ')}</p>
        {(meal.photos || []).length > 1 ? <span className="story-many" aria-label={'Фото: ' + (meal.photos || []).length}><IonIcon icon={albums} />{(meal.photos || []).length}</span> : null}
        <StoryReact meal={meal} />
      </div>
    </div>
  );
}

export function StorySheet() {
  const s = useApp();
  return (
    <IonModal isOpen={sheetOpen(s, 'story')} onDidDismiss={() => closeSheet('story')} className="story-sheet" aria-label="История">
      <StoryCard />
    </IonModal>
  );
}
