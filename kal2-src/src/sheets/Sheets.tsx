import { useRef, type ReactNode } from 'react';
import {
  IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonModal, IonTitle, IonToolbar,
} from '@ionic/react';
import { add, close, refreshOutline, remove, trashOutline } from 'ionicons/icons';
import { BLANK, kcalText, number } from '../format';
import { openAsk, portionOf, PORTIONS, recount, removePost, setParts, stepOf } from '../data';
import { forgetAll } from '../push';
import { closeSheet, sheetOpen, useApp, type Sheet } from '../store';

export function CardSheet({ kind, title, presenting, children, action, onAction, busy }: {
  kind: Sheet; title: string; presenting: HTMLElement | null; children: ReactNode; action: string; onAction: () => void; busy: boolean;
}) {
  const s = useApp();
  return (
    <IonModal isOpen={sheetOpen(s, kind)} presentingElement={presenting || undefined} onDidDismiss={() => closeSheet(kind)} className="card-sheet">
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start"><IonButton onClick={() => closeSheet(kind)}>Отмена</IonButton></IonButtons>
          <IonTitle>{title}</IonTitle>
          <IonButtons slot="end"><IonButton strong disabled={busy} onClick={onAction}>{action}</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent className="card-sheet-body">{children}</IonContent>
    </IonModal>
  );
}

function EditBody() {
  const s = useApp(), e = s.editing;
  const meal = e && s.known[e.id];
  if (!e || !meal || !meal.detail) return null;
  const base = meal.detail.base, saved: Record<number, { grams: number; kcal: number }> = {}, current = portionOf(base, e.parts), counting = e.waiting || e.busy;
  meal.detail.items.forEach((i) => { saved[i.base] = i; });
  return (
    <div className="edit">
      <div className="edit-total"><span>{counting ? 'Считаю…' : 'Итого'}</span><b className={'num' + (counting ? ' stale' : '')}>{kcalText(meal)}</b></div>
      <p className="edit-label">Сколько съел</p>
      <div className="portions">
        {PORTIONS.map((p) => (
          <button key={p[1]} type="button" aria-pressed={current === p[0]} aria-label={'Порция ' + p[1]} disabled={e.busy}
            onClick={() => setParts(base.map((b, i) => ({ base: i, grams: Math.max(1, Math.round(b.grams * p[0])) })))}>{p[1]}</button>
        ))}
      </div>
      <div className="dishes-edit">
        {base.map((b, i) => {
          const part = e.parts.find((x) => x.base === i);
          if (!part) return <div key={i} className="dish-edit off"><span className="dish-name">{b.name}</span><button type="button" className="link" onClick={() => setParts(e.parts.concat({ base: i, grams: b.grams }))}>Вернуть</button></div>;
          const step = stepOf(b.grams), change = (delta: number) => setParts(e.parts.map((x) => (x.base === i ? { base: i, grams: Math.min(3000, Math.max(1, x.grams + delta)) } : x)));
          const fresh = saved[i] && saved[i].grams === part.grams;
          return (
            <div key={i} className="dish-edit">
              <span className="dish-name">{b.name}<small className={'num' + (fresh ? '' : ' stale')}>{saved[i] ? number(saved[i].kcal) + ' ккал' : BLANK}</small></span>
              <span className="stepper">
                <button type="button" aria-label={'Меньше: ' + b.name} disabled={e.busy} onClick={() => change(-step)}><IonIcon icon={remove} /></button>
                <span className="num">{number(part.grams)} г</span>
                <button type="button" aria-label={'Больше: ' + b.name} disabled={e.busy} onClick={() => change(step)}><IonIcon icon={add} /></button>
              </span>
              <button type="button" className="drop" aria-label={'Убрать: ' + b.name} disabled={e.busy || e.parts.length < 2}
                onClick={() => { if (e.parts.length > 1) setParts(e.parts.filter((x) => x.base !== i)); }}><IonIcon icon={close} /></button>
            </div>
          );
        })}
      </div>
      <div className="fix-ask"><span>Нейросеть перепутала еду?</span><IonButton fill="outline" size="small" disabled={e.busy} onClick={openAsk}><IonIcon slot="start" icon={refreshOutline} />Пересчитать</IonButton></div>
      <p className="sheet-note" role="status">{e.note}</p>
      <IonButton expand="block" fill="clear" color="danger" onClick={() => removePost(e.id)}><IonIcon slot="start" icon={trashOutline} />Удалить пост</IonButton>
    </div>
  );
}

export function EditSheet() {
  const s = useApp();
  return (
    <IonModal isOpen={sheetOpen(s, 'edit')} onDidDismiss={() => closeSheet('edit')} initialBreakpoint={0.82} breakpoints={[0, 0.82, 1]} className="edit-sheet">
      <IonHeader>
        <IonToolbar>
          <IonTitle>Твоя тарелка</IonTitle>
          <IonButtons slot="end"><IonButton strong onClick={() => closeSheet('edit')}>Готово</IonButton></IonButtons>
        </IonToolbar>
      </IonHeader>
      <IonContent><EditBody /></IonContent>
    </IonModal>
  );
}

export function AskSheet({ presenting }: { presenting: HTMLElement | null }) {
  const s = useApp(), e = s.editing;
  const input = useRef<HTMLInputElement>(null);
  const submit = () => recount((input.current?.value || '').trim());
  return (
    <CardSheet kind="ask" title="Пересчитать" presenting={presenting} action="Пересчитать" busy={!!e && e.busy} onAction={submit}>
      <form className="ask" onSubmit={(ev) => { ev.preventDefault(); submit(); }}>
        <h3>Что на фото на самом деле?</h3>
        <input ref={input} type="text" maxLength={200} autoComplete="off" enterKeyHint="send" placeholder="это курица, а не свинина" aria-label="Подсказка нейросети" disabled={!!e && e.busy} autoFocus />
        <p className="ask-hint">Минус одна оценка на сегодня.</p>
        <p className="sheet-note" role="status">{e && e.busy ? 'Нейросеть пересчитывает…' : e ? e.askNote : ''}</p>
      </form>
    </CardSheet>
  );
}

export function ForgetSheet({ presenting }: { presenting: HTMLElement | null }) {
  const s = useApp();
  return (
    <CardSheet kind="forget" title="Удалить данные" presenting={presenting} action="Удалить" busy={s.forgetting} onAction={forgetAll}>
      <div className="ask">
        <h3>Удалить все твои данные?</h3>
        <p className="ask-hint">Сотрём тарелки, фото, комментарии и настройки. Вернуть не получится. Твои реакции на чужих тарелках останутся, но без имени.</p>
        <p className="sheet-note" role="status">{s.forgetting ? 'Удаляю…' : s.forgetNote}</p>
        <IonButton expand="block" color="danger" disabled={s.forgetting} onClick={forgetAll}><IonIcon slot="start" icon={trashOutline} />Удалить навсегда</IonButton>
      </div>
    </CardSheet>
  );
}
