import { useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { IonIcon } from '@ionic/react';
import { heart, pin } from 'ionicons/icons';
import { photoUrl } from '../api';
import { periodLabel, rubric } from '../format';
import { react } from '../data';
import { state } from '../store';
import type { Meal } from '../types';
import { Photo } from './bits';

const EDGE_PX = 28, DOUBLE_TAP_MS = 320, DRAG_START_PX = 8, RUBBER = 0.55, DECELERATION = 0.998, TRAIL = 5, VELOCITY_MS = 100;
const rubberband = (over: number, size: number) => (over * size * RUBBER) / (size + RUBBER * Math.abs(over));
const projected = (velocity: number) => ((velocity / 1000) * DECELERATION) / (1 - DECELERATION);
const shownOffset = (el: HTMLElement) => {
  const t = getComputedStyle(el).transform;
  return t && t !== 'none' ? new DOMMatrixReadOnly(t).m41 : 0;
};

interface Swipe { x: number; y: number; from: number; moved: boolean; trail: { x: number; t: number }[] }

export function Carousel({ meal }: { meal: Meal }) {
  const id = meal.id;
  const swipe = useRef<Swipe | null>(null), lastTap = useRef(0), strip = useRef<HTMLDivElement>(null), dragged = useRef(false);
  const [burst, setBurst] = useState(0);
  const [view, setView] = useState({ id: 0, shot: 0 });
  const shots = meal.photos && meal.photos.length > 1 ? meal.photos : [meal.photo];
  const shot = view.id === id ? Math.min(view.shot, shots.length - 1) : 0;
  const width = () => (strip.current && strip.current.parentElement ? strip.current.parentElement.clientWidth : 1);
  const place = (px?: number) => {
    if (strip.current) strip.current.style.transform = px === undefined ? 'translateX(' + (-shot * 100) + '%)' : 'translateX(' + px + 'px)';
  };
  useLayoutEffect(() => {
    if (!strip.current) return;
    strip.current.classList.remove('drag');
    place();
  }, [id, shot, shots.length]);
  const onTap = () => {
    if (dragged.current) { dragged.current = false; return; }
    if (meal.mine) return;
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      setBurst((n) => n + 1);
      if (!state.known[id].reaction) react(id, 'heart');
    } else lastTap.current = now;
  };
  const settle = () => {
    if (strip.current) strip.current.classList.remove('drag');
    place();
  };
  const show = (next: number) => {
    const to = Math.max(0, Math.min(shots.length - 1, next));
    if (to === shot) return settle();
    if (strip.current) strip.current.classList.remove('drag');
    setView({ id, shot: to });
  };
  const onDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.clientX < EDGE_PX) return;
    const many = shots.length > 1 && strip.current;
    const from = many && strip.current ? shownOffset(strip.current) : 0;
    if (many && strip.current && Math.abs(from + shot * width()) > 0.5) { strip.current.classList.add('drag'); place(from); }
    swipe.current = { x: e.clientX, y: e.clientY, from, moved: false, trail: [{ x: e.clientX, t: e.timeStamp }] };
    if (many) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    if (!start || shots.length < 2 || !strip.current) return;
    const dx = e.clientX - start.x, dy = e.clientY - start.y;
    if (!start.moved && (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(dy))) return;
    if (!start.moved) { start.moved = true; strip.current.classList.add('drag'); }
    start.trail.push({ x: e.clientX, t: e.timeStamp });
    if (start.trail.length > TRAIL) start.trail.shift();
    const w = width(), end = -(shots.length - 1) * w, at = start.from + dx;
    place(at > 0 ? rubberband(at, w) : at < end ? end - rubberband(end - at, w) : at);
  };
  const onUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = swipe.current;
    swipe.current = null;
    if (!start) return;
    if (!start.moved) return settle();
    dragged.current = true;
    lastTap.current = 0;
    const recent = start.trail.concat({ x: e.clientX, t: e.timeStamp }).filter((point) => e.timeStamp - point.t <= VELOCITY_MS);
    const first = recent[0], last = recent[recent.length - 1];
    const velocity = last.t > first.t ? ((last.x - first.x) / (last.t - first.t)) * 1000 : 0;
    const landing = start.from + (e.clientX - start.x) + projected(velocity);
    show(Math.max(shot - 1, Math.min(shot + 1, Math.round(-landing / width()))));
  };
  const names = meal.items.join(', ');
  return (
    <div className="carousel" tabIndex={-1} onKeyDown={(e) => { if (e.key === 'ArrowLeft') show(shot - 1); if (e.key === 'ArrowRight') show(shot + 1); }}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { swipe.current = null; settle(); }} onClick={onTap}>
      <div ref={strip} className="shots">
        {shots.map((src, k) => (
          <div key={id + ':' + k} className="shot">
            {k === 0 && meal.preview ? <img className="preview" src={meal.preview} alt="" /> : null}
            <Photo src={photoUrl(src)} alt={shots.length > 1 ? names + ', фото ' + (k + 1) + ' из ' + shots.length : names} />
          </div>
        ))}
      </div>
      {shots.length > 1 ? <span className="dots" role="img" aria-label={'Фото ' + (shot + 1) + ' из ' + shots.length}>{shots.map((_, k) => <i key={k} className={k === shot ? 'on' : ''} />)}</span> : null}
      {(meal.wins || []).length ? (
        <div className="ribbons">
          {meal.wins.map((w) => {
            const r = rubric(w.kind);
            return r ? <span key={w.kind + w.start} className="ribbon"><IonIcon icon={pin} />{r.title}, {periodLabel(w.kind, w.start)}</span> : null;
          })}
        </div>
      ) : null}
      {burst ? <span key={burst} className="burst"><IonIcon icon={heart} /></span> : null}
    </div>
  );
}
