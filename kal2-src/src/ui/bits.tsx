import { useLayoutEffect, useRef, useState } from 'react';
import { IonIcon } from '@ionic/react';
import { albums, chatbubble, heart, pin } from 'ionicons/icons';
import { photoUrl } from '../api';
import { BLANK, kcalHidden, kcalText, middle, number } from '../format';
import { crown } from '../icons';
import { openPost } from '../data';
import { isMayor, state } from '../store';

function useReady(src: string) {
  const ref = useRef<HTMLImageElement>(null);
  const [ready, setReady] = useState(false);
  useLayoutEffect(() => {
    const img = ref.current;
    setReady(!!(img && img.complete && img.naturalWidth));
  }, [src]);
  return [ref, ready, () => setReady(true)] as const;
}

export function Photo({ src, alt, lazy }: { src: string; alt?: string; lazy?: boolean }) {
  const [ref, ready, done] = useReady(src);
  return <img ref={ref} className={'photo-img' + (ready ? ' ready' : '')} src={src} alt={alt || ''} decoding="async" loading={lazy ? 'lazy' : 'eager'} onLoad={done} onError={done} />;
}

function AvatarImg({ src, onBroken }: { src: string; onBroken: () => void }) {
  const [ref, ready, done] = useReady(src);
  return <img ref={ref} className={ready ? 'ready' : ''} src={src} alt="" decoding="async" loading="lazy" referrerPolicy="no-referrer" onLoad={done} onError={onBroken} />;
}

export function Avatar({ name, src, crowned, size }: { name: string; src?: string; crowned?: boolean; size?: 's' | 'm' | 'l' | 'xl' }) {
  const [broken, setBroken] = useState('');
  const letter = (String(name || '?').trim().charAt(0) || '?').toUpperCase();
  return (
    <span className={'ava ava-' + (size || 'm')}>
      <span className="ava-letter">{letter}</span>
      {src && broken !== src ? <AvatarImg src={photoUrl(src)} onBroken={() => setBroken(src)} /> : null}
      {crowned ? <IonIcon icon={crown} className="ava-crown" aria-hidden="true" /> : null}
    </span>
  );
}

export function Tile({ id, withAuthor, label }: { id: number; withAuthor?: boolean; label?: string }) {
  const meal = state.known[id];
  const shots = (meal.photos || []).length;
  const aria = meal.name + ', ' + kcalText(meal) + ', ' + meal.items.join(', ') + (shots > 1 ? ', фото: ' + shots : '') + (meal.likes ? ', реакций: ' + meal.likes : '') + (meal.comments ? ', комментариев: ' + meal.comments : '');
  return (
    <button type="button" className={'tile' + (meal.mine ? ' mine' : '') + (label ? ' labelled' : '')} aria-label={label ? label + ': ' + aria : aria} onClick={() => openPost(id)}>
      {meal.preview ? <img className="preview" src={meal.preview} alt="" /> : null}
      <Photo src={photoUrl(meal.photo)} lazy />
      <span className="tile-shade" />
      {withAuthor ? <span className="tile-ava"><Avatar name={meal.name} src={meal.avatar} crowned={isMayor(meal.author)} size="s" /></span> : null}
      {label ? <span className="tile-label"><IonIcon icon={pin} aria-hidden="true" />{label}</span> : (meal.wins || []).length ? <span className="tile-pin"><IonIcon icon={pin} aria-hidden="true" /></span> : null}
      {shots > 1 ? <span className="tile-many"><IonIcon icon={albums} aria-hidden="true" /></span> : null}
      <span className="tile-foot">
        {kcalHidden(meal) ? <span /> : <b className="tile-kcal num">{number(middle(meal))}</b>}
        {meal.likes || meal.comments ? (
          <span className="tile-social">
            {meal.likes ? <span><IonIcon icon={heart} aria-hidden="true" />{number(meal.likes)}</span> : null}
            {meal.comments ? <span><IonIcon icon={chatbubble} aria-hidden="true" />{number(meal.comments)}</span> : null}
          </span>
        ) : null}
      </span>
    </button>
  );
}

export function Ghosts({ count }: { count: number }) {
  return <div className="grid">{Array.from({ length: count }, (_, i) => <span key={i} className="tile ghost" />)}</div>;
}

export const Blank = () => <>{BLANK}</>;
