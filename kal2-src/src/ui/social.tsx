import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IonIcon } from '@ionic/react';
import { chatbubbleOutline, chevronDown, happyOutline, heart, heartOutline, shareOutline } from 'ionicons/icons';
import { ago, BLANK, number, plural } from '../format';
import { openPerson, openSay, react, removeComment, sharePost } from '../data';
import { set, state, useApp } from '../store';
import type { CommentData, Meal, ReactionKind } from '../types';
import { Avatar } from './bits';

export const REACTIONS: { kind: ReactionKind; emoji: string; title: string }[] = [
  { kind: 'heart', emoji: '❤️', title: 'Сердце' },
  { kind: 'fire', emoji: '🔥', title: 'Огонь' },
  { kind: 'drool', emoji: '🤤', title: 'Слюнки' },
  { kind: 'lol', emoji: '😂', title: 'Ржака' },
  { kind: 'puke', emoji: '🤢', title: 'Фу' },
  { kind: 'pig', emoji: '🐷', title: 'Свинство' },
];
export const reactionOf = (kind?: ReactionKind | null) => REACTIONS.find((r) => r.kind === kind);
const GHOST_COMMENTS = 4, LIT_MS = 1800;

export function likersText(meal: Meal) {
  const names = meal.likers || [], rest = meal.likes - names.length;
  if (!meal.likes || !names.length) return '';
  if (rest > 0) return 'Отреагировали: ' + names.join(', ') + ' и ещё ' + number(rest);
  return 'Отреагировали: ' + names.join(' и ');
}

export function Reactions({ meal, onComments }: { meal: Meal; onComments: () => void }) {
  const s = useApp();
  const open = s.picking === meal.id, mine = meal.reaction || null;
  const choose = (kind: ReactionKind) => { set({ picking: null }); react(meal.id, mine === kind ? null : kind); };
  const given = REACTIONS.filter((r) => meal.kinds && meal.kinds[r.kind]);
  const extra: ReactNode = (
    <>
      <button type="button" className="rchip quiet" aria-label={'Комментарии: ' + (meal.comments || 0)} onClick={onComments}>
        <IonIcon icon={chatbubbleOutline} /><span className="num">{number(meal.comments || 0)}</span>
      </button>
      <button type="button" className="rchip quiet" aria-label="Поделиться" onClick={() => sharePost(meal.id)}><IonIcon icon={shareOutline} /></button>
    </>
  );
  return (
    <div className="react-zone">
      <div className={'picker' + (open ? ' open' : '')} role="group" aria-label="Выбери реакцию" aria-hidden={!open}>
        {REACTIONS.map((r, k) => (
          <button key={r.kind} type="button" className={mine === r.kind ? 'on' : ''} style={{ transitionDelay: open ? k * 22 + 'ms' : '0ms' }} tabIndex={open ? 0 : -1}
            aria-label={r.title} aria-pressed={mine === r.kind} onClick={() => choose(r.kind)}>{r.emoji}</button>
        ))}
      </div>
      <div className="react-row">
        {given.map((r) => (
          <button key={r.kind} type="button" className={'rchip' + (mine === r.kind ? ' on' : '')} disabled={meal.mine}
            aria-label={r.title + ': ' + meal.kinds[r.kind]} aria-pressed={mine === r.kind} onClick={() => choose(r.kind)}>
            <span className="e">{r.emoji}</span><span className="num">{number(meal.kinds[r.kind] || 0)}</span>
          </button>
        ))}
        {meal.mine ? (given.length ? null : <span className="react-none">Реакций пока нет</span>) : (
          <button type="button" className={'rchip add' + (open ? ' on' : '')} aria-label="Выбрать реакцию" aria-expanded={open}
            onClick={() => set({ picking: open ? null : meal.id })}><IonIcon icon={happyOutline} /></button>
        )}
        <span className="react-gap" />
        {extra}
      </div>
    </div>
  );
}

export function StoryReact({ meal }: { meal: Meal }) {
  const mine = reactionOf(meal.reaction);
  const label = meal.mine ? 'Реакций: ' + meal.likes : mine ? 'Убрать реакцию ' + mine.title : 'Поставить сердце';
  return (
    <button type="button" className="story-like" aria-pressed={!!mine} aria-label={label} disabled={meal.mine} onClick={() => react(meal.id, mine ? null : 'heart')}>
      {mine ? <span className="e">{mine.emoji}</span> : <IonIcon icon={meal.likes ? heart : heartOutline} />}<span className="num">{number(meal.likes)}</span>
    </button>
  );
}

function mentionMarks(c: CommentData) {
  const marks: { tag: string; id: number | null }[] = (c.mentions || []).map((m) => ({ tag: '@' + m.name, id: m.id }));
  const replyTag = c.reply_to_name ? '@' + c.reply_to_name : '';
  if (replyTag && c.text.startsWith(replyTag) && !marks.some((m) => m.tag === replyTag)) marks.push({ tag: replyTag, id: null });
  return marks.sort((a, b) => b.tag.length - a.tag.length);
}
function CommentText({ c }: { c: CommentData }) {
  const marks = mentionMarks(c), out: ReactNode[] = [];
  let plain = '';
  for (let i = 0; i < c.text.length;) {
    const hit = c.text[i] === '@' ? marks.find((m) => c.text.startsWith(m.tag, i)) : undefined;
    if (!hit) { plain += c.text[i]; i += 1; continue; }
    if (plain) out.push(plain);
    plain = '';
    const mention = hit.id;
    out.push(mention ? <button key={i} type="button" className="to" onClick={() => openPerson(mention)}>{hit.tag}</button> : <span key={i} className="to">{hit.tag}</span>);
    i += hit.tag.length;
  }
  if (plain) out.push(plain);
  return <>{out}</>;
}
function Comment({ c, meal, reply }: { c: CommentData; meal: number; reply?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const lit = state.highlight === c.id;
  useLayoutEffect(() => {
    if (!lit) return undefined;
    const frame = requestAnimationFrame(() => { if (ref.current) ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' }); });
    const timer = setTimeout(() => { if (state.highlight === c.id) set({ highlight: null }); }, LIT_MS);
    return () => { cancelAnimationFrame(frame); clearTimeout(timer); };
  }, [lit]);
  return (
    <div ref={ref} id={'c' + c.id} className={'cm' + (reply ? ' reply' : '') + (lit ? ' lit' : '')}>
      <button type="button" className="cm-ava" aria-label={c.name} onClick={() => openPerson(c.author)}><Avatar name={c.name} src={c.avatar} size={reply ? 's' : 'm'} /></button>
      <div className="cm-body">
        <p><b>{c.name}</b> <CommentText c={c} /></p>
        <small>
          {ago(c.at)}
          {c.mine ? null : <button type="button" className="cm-act" onClick={() => openSay(meal, { id: c.id, author: c.author, name: c.name })}>Ответить</button>}
          {c.removable ? <button type="button" className="cm-act" onClick={() => removeComment(c.id, meal)}>Удалить</button> : null}
        </small>
      </div>
    </div>
  );
}
function branches(list: CommentData[]) {
  const ids = new Set(list.map((c) => c.id)), roots: CommentData[] = [], replies: Record<number, CommentData[]> = {};
  list.forEach((c) => {
    if (c.parent && ids.has(c.parent)) (replies[c.parent] = replies[c.parent] || []).push(c);
    else roots.push(c);
  });
  return roots.map((root) => ({ root, replies: replies[root.id] || [] }));
}
export function Comments({ meal }: { meal: Meal }) {
  const s = useApp();
  const thread = s.threads[meal.id], list = (thread && thread.list) || [];
  const ghosts = thread ? 0 : Math.min(meal.comments || 0, GHOST_COMMENTS);
  return (
    <section className="comments" aria-label="Комментарии">
      {Array.from({ length: ghosts }, (_, k) => <div key={'g' + k} className="cm ghost"><span className="ava ava-m" /><span className="cm-body"><i /><i /></span></div>)}
      {branches(list).map((b) => (
        <div key={b.root.id} className="branch">
          <Comment c={b.root} meal={meal.id} />
          {b.replies.map((c) => <Comment key={c.id} c={c} meal={meal.id} reply />)}
        </div>
      ))}
      {thread && !list.length ? <p className="comments-empty">Комментариев пока нет.</p> : null}
    </section>
  );
}

const MACROS: [keyof NonNullable<Meal['macros']>, string][] = [['protein', 'белки'], ['fat', 'жиры'], ['carbs', 'углеводы']];
export function Macros({ meal }: { meal: Meal }) {
  if (!meal.macros) return null;
  const macros = meal.macros;
  return <div className="macros">{MACROS.map(([key, label]) => <div key={key}><b className="num">{number(macros[key])}<small> г</small></b><span>{label}</span></div>)}</div>;
}

const FOLD_FROM = 5, FOLDED_ROWS = 3;
export function Dishes({ meal }: { meal: Meal }) {
  const [open, setOpen] = useState(false);
  const rows: { name: string; grams?: number; kcal?: number }[] = meal.dishes ? meal.dishes.slice().sort((a, b) => b.kcal - a.kcal) : meal.items.map((name) => ({ name }));
  const foldable = rows.length >= FOLD_FROM, rest = rows.length - FOLDED_ROWS;
  const total = rows.reduce((sum, d) => sum + (d.kcal || 0), 0) || 1;
  return (
    <ul className="dishes">
      {(foldable && !open ? rows.slice(0, FOLDED_ROWS) : rows).map((d, k) => (
        <li key={k}>
          <span className="dish-name">{d.name}</span>
          {meal.dishes ? <b className="num">{number(d.kcal || 0)} ккал</b> : null}
          {meal.dishes ? (
            <span className="dish-share">
              <small>{d.grams ? number(d.grams) + ' г' : BLANK}</small>
              {rows.length > 1 ? <span className="bar"><i style={{ width: (100 * (d.kcal || 0)) / total + '%' }} /></span> : null}
            </span>
          ) : null}
        </li>
      ))}
      {foldable ? (
        <li className="dish-more">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Свернуть' : 'Ещё ' + rest + ' ' + plural(rest, 'блюдо', 'блюда', 'блюд')}<IonIcon icon={chevronDown} />
          </button>
        </li>
      ) : null}
    </ul>
  );
}
