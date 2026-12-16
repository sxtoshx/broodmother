import { useRef, type RefObject } from 'react';
import { sendComment } from '../data';
import { set, state, useApp } from '../store';
import type { Meal } from '../types';
import { Avatar } from '../ui/bits';
import { CardSheet } from './Sheets';

const MAX_COMMENT = 300, MENTION_ROWS = 5, MENTION_QUERY = 24;

function mentionQuery(text: string, caret: number) {
  const head = text.slice(0, caret), at = head.lastIndexOf('@');
  if (at < 0 || (at > 0 && !/[\s(«"]/.test(head[at - 1]))) return null;
  const query = head.slice(at + 1);
  return query.length > MENTION_QUERY || /[\n@]/.test(query) ? null : { at, query };
}
function mentionPeople(mealId: number, query: string) {
  const meal = state.known[mealId], list = (state.threads[mealId] && state.threads[mealId].list) || [];
  const seen = new Set<number>(state.me ? [state.me.id] : []), people: { id: number; name: string; avatar: string }[] = [];
  const add = (id: number, name: string, avatar: string) => {
    if (!id || !name || seen.has(id)) return;
    seen.add(id);
    people.push({ id, name, avatar });
  };
  if (meal) add(meal.author, meal.name, meal.avatar);
  list.slice().reverse().forEach((c) => add(c.author, c.name, c.avatar));
  Object.keys(state.who).forEach((id) => add(Number(id), state.who[Number(id)].name, state.who[Number(id)].avatar));
  const q = query.toLowerCase();
  const fits = (name: string) => {
    const n = name.toLowerCase();
    return n.startsWith(q) || (!q.includes(' ') && n.split(/\s+/).some((w) => w.startsWith(q)));
  };
  return people.filter((p) => fits(p.name)).slice(0, MENTION_ROWS);
}
const ideasFor = (meal?: Meal) => (!meal || meal.mine ? [] : meal.ideas && meal.ideas.length ? meal.ideas : meal.joke ? [meal.joke] : []);

function SayBody({ input }: { input: RefObject<HTMLTextAreaElement | null> }) {
  const s = useApp(), say = s.saying;
  if (!say) return null;
  const query = mentionQuery(say.text, say.caret);
  const people = query ? mentionPeople(say.meal, query.query) : [];
  const ideas = ideasFor(s.known[say.meal]);
  const untouched = say.text === say.start || ideas.some((idea) => say.text === say.start + idea);
  const typed = () => {
    const el = input.current;
    if (!el) return;
    set((st) => (st.saying && (st.saying.text !== el.value || st.saying.caret !== el.selectionStart) ? { saying: { ...st.saying, text: el.value, caret: el.selectionStart } } : {}));
  };
  const choose = (p: { id: number; name: string }) => {
    const el = input.current;
    if (!el || !query) return;
    const before = el.value.slice(0, query.at), after = el.value.slice(say.caret), tag = '@' + p.name + ' ';
    el.value = before + tag + after;
    const caret = before.length + tag.length;
    el.focus();
    el.setSelectionRange(caret, caret);
    set((st) => (st.saying ? { saying: { ...st.saying, text: el.value, caret, picked: st.saying.picked.filter((x) => x.id !== p.id).concat({ id: p.id, name: p.name }) } } : {}));
  };
  const suggest = (idea: string) => {
    const el = input.current;
    if (!el) return;
    const text = say.start + idea;
    el.value = text;
    el.focus();
    el.setSelectionRange(text.length, text.length);
    set((st) => (st.saying ? { saying: { ...st.saying, text, caret: text.length } } : {}));
  };
  return (
    <form className="ask say" onSubmit={(ev) => { ev.preventDefault(); sendComment((input.current?.value || '').trim()); }}>
      <textarea ref={input} rows={4} maxLength={MAX_COMMENT} enterKeyHint="send" placeholder={ideas.length ? 'Написать комментарий…' : 'голубец на улице поймал?'}
        aria-label="Текст комментария" disabled={say.busy} defaultValue={say.start} autoFocus
        onFocus={(e) => { const end = e.target.value.length; e.target.setSelectionRange(end, end); typed(); }}
        onInput={typed} onKeyUp={typed} onClick={typed}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' || e.shiftKey) return;
          e.preventDefault();
          if (people.length) choose(people[0]);
          else sendComment((input.current?.value || '').trim());
        }} />
      {people.length ? (
        <ul className="mentions" role="listbox" aria-label="Кого упомянуть">
          {people.map((p) => (
            <li key={p.id}>
              <button type="button" role="option" aria-selected="false" onPointerDown={(e) => e.preventDefault()} onClick={() => choose(p)}>
                <Avatar name={p.name} src={p.avatar} size="s" /><span>{p.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {untouched && ideas.length && !people.length ? (
        <div className="ideas" role="group" aria-label="Подсказки">
          {ideas.map((idea) => (
            <button key={idea} type="button" aria-pressed={say.text === say.start + idea} disabled={say.busy} onPointerDown={(e) => e.preventDefault()} onClick={() => suggest(idea)}>{idea}</button>
          ))}
        </div>
      ) : null}
      <p className="sheet-note" role="status">{say.busy ? 'Отправляю…' : say.note}</p>
    </form>
  );
}

export function SaySheet({ presenting }: { presenting: HTMLElement | null }) {
  const s = useApp(), say = s.saying;
  const input = useRef<HTMLTextAreaElement>(null);
  return (
    <CardSheet kind="say" title={say && say.replyTo ? 'Ответ ' + say.replyTo.name : 'Комментарий'} presenting={presenting} action="Отправить"
      busy={!!say && say.busy} onAction={() => sendComment((input.current?.value || '').trim())}>
      <SayBody input={input} />
    </CardSheet>
  );
}
