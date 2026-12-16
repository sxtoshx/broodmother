import { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  IonBackButton, IonButton, IonButtons, IonContent, IonFooter, IonHeader, IonIcon, IonPage, IonTitle, IonToolbar, useIonActionSheet, useIonRouter,
} from '@ionic/react';
import { fadeBack } from '../ui/fade';
import { createOutline, ellipsisHorizontalCircleOutline, paperPlaneOutline, trashOutline } from 'ionicons/icons';
import { messageOf } from '../api';
import { kcalHidden, middle, number, when } from '../format';
import { ensurePost, loadThread, openEdit, openPerson, openSay, removePost } from '../data';
import { currentTab, isMayor, useApp } from '../store';
import { useViewInterval } from '../live';
import { sprout } from '../icons';
import { Avatar } from '../ui/bits';
import { Carousel } from '../ui/Carousel';
import { Comments, Dishes, likersText, Macros, Reactions } from '../ui/social';

const COMMENT_POLL_MS = 5000;

export default function PostPage() {
  const s = useApp();
  const id = Number(useParams().id) || 0;
  const content = useRef<HTMLIonContentElement>(null);
  const meal = s.known[id];
  const [ownMenu] = useIonActionSheet();
  const router = useIonRouter();
  const [missing, setMissing] = useState('');
  useEffect(() => {
    setMissing('');
    ensurePost(id).catch((err: unknown) => setMissing(messageOf(err)));
  }, [id]);
  useViewInterval(() => { if (id) loadThread(id); }, COMMENT_POLL_MS, id);
  const toComments = () => {
    const box = content.current && content.current.querySelector('.comments');
    if (box) box.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  const gone = !!s.hidden[id];
  const editable = !!meal && meal.mine && !!meal.detail && Date.now() < meal.detail.until;
  return (
    <IonPage>
      <IonHeader translucent className="kal-header">
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref={'/' + currentTab()} text="Назад" routerAnimation={router.canGoBack() ? undefined : fadeBack} /></IonButtons>
          <IonTitle>Тарелка</IonTitle>
          {meal && meal.mine && !gone ? (
            <IonButtons slot="end">
              <IonButton aria-label="Моя тарелка: изменить или удалить" onClick={() => ownMenu({
                header: 'Моя тарелка',
                buttons: [
                  ...(editable ? [{ text: 'Изменить граммы', icon: createOutline, handler: () => openEdit(id) }] : []),
                  { text: 'Удалить пост', role: 'destructive', icon: trashOutline, handler: () => removePost(id) },
                  { text: 'Отмена', role: 'cancel' },
                ],
              })}><IonIcon slot="icon-only" icon={ellipsisHorizontalCircleOutline} /></IonButton>
            </IonButtons>
          ) : null}
        </IonToolbar>
      </IonHeader>
      <IonContent fullscreen ref={content} className="post-content">
        {!meal && missing ? (
          <p className="empty">{missing}</p>
        ) : !meal ? (
          <article className="post wait"><div className="carousel ghost" /><div className="post-body"><div className="who-row ghost" /><p className="kcal-big ghost" /></div></article>
        ) : gone ? (
          <p className="empty">Пост удалён.</p>
        ) : (
          <article className="post">
            <Carousel meal={meal} />
            <div className="post-body">
              <button type="button" className="who" onClick={() => openPerson(meal.author)}>
                <Avatar name={meal.name} src={meal.avatar} crowned={isMayor(meal.author)} />
                <span className="who-text">
                  <span className="who-name"><b>{meal.name}</b>{meal.newcomer ? <span className="newbie"><IonIcon icon={sprout} />новичок</span> : null}</span>
                  <small>{when(meal.at)}</small>
                </span>
              </button>
              <p className="kcal-big">{kcalHidden(meal) ? <span className="kcal-off">Калории скрыты</span> : <><span className="num">~{number(middle(meal))}</span><small>ккал</small></>}</p>
              <Macros meal={meal} />
              <Dishes key={id} meal={meal} />
              <Reactions meal={meal} onComments={toComments} />
              {likersText(meal) ? <p className="likers">{likersText(meal)}</p> : null}
              <Comments meal={meal} />
            </div>
          </article>
        )}
      </IonContent>
      {meal && !gone ? (
        <IonFooter translucent className="kal-footer">
          <IonToolbar>
            <button type="button" className="write" onClick={() => openSay(meal.id)}><span>Написать комментарий…</span><IonIcon icon={paperPlaneOutline} /></button>
          </IonToolbar>
        </IonFooter>
      ) : null}
    </IonPage>
  );
}
