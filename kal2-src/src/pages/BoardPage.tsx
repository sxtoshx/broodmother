import { IonContent, IonHeader, IonLabel, IonPage, IonSegment, IonSegmentButton, IonTitle, IonToolbar } from '@ionic/react';
import { BLANK, number, plates } from '../format';
import { loadBoard, openPerson } from '../data';
import { useLiveView } from '../live';
import { set, useApp } from '../store';
import { Avatar } from '../ui/bits';

const GHOST_ROWS = 6;

export default function BoardPage() {
  const s = useApp(), b = s.board, period = s.period;
  useLiveView(loadBoard);
  const m = b ? b.mayor : null, list = b ? b[period] || [] : [];
  return (
    <IonPage>
      <IonHeader translucent className="kal-header">
        <IonToolbar><IonTitle>Обжоры</IonTitle></IonToolbar>
      </IonHeader>
      <IonContent fullscreen>
        <IonHeader collapse="condense"><IonToolbar><IonTitle size="large">Обжоры</IonTitle></IonToolbar></IonHeader>
        <section className="board">
          <IonSegment className="board-segment" value={period} onIonChange={(e) => set({ period: e.detail.value === 'all' ? 'all' : 'week' })}>
            <IonSegmentButton value="week"><IonLabel>Неделя</IonLabel></IonSegmentButton>
            <IonSegmentButton value="all"><IonLabel>Всё время</IonLabel></IonSegmentButton>
          </IonSegment>
          {!b ? <div className="mayor ghost" /> : m ? (
            <button type="button" className="mayor" onClick={() => openPerson(m.id)}>
              <Avatar name={m.name} src={m.avatar} crowned size="l" />
              <span className="mayor-text">
                <small>Мэр Добрянки</small>
                <b>{m.name}</b>
                <span>прошлая неделя{m.kcal === null ? '' : ', ' + number(m.kcal) + ' ккал'}</span>
              </span>
            </button>
          ) : <p className="race">Мэра выберут в понедельник.</p>}
          <p className="race">{b && m ? 'Гонка за следующий срок' : BLANK}</p>
          <ol className="top">
            {!b ? Array.from({ length: GHOST_ROWS }, (_, i) => <li key={i}><span className="row ghost" /></li>) : list.length ? list.map((row, i) => (
              <li key={row.id} className={row.me ? 'me' : ''}>
                <button type="button" className={'row' + (i < 3 ? ' podium p' + (i + 1) : '')} onClick={() => openPerson(row.id)}>
                  <span className="place num">{i + 1}</span>
                  <Avatar name={row.name} src={row.avatar} crowned={!!(m && m.id === row.id)} />
                  <span className="name"><b>{row.name}</b><small>{row.photos} {plates(row.photos)}</small></span>
                  <span className="sum num">{row.kcal === null ? '—' : number(row.kcal)}<small>ккал</small></span>
                </button>
              </li>
            )) : <li className="empty">{period === 'week' ? 'На этой неделе ещё никто ничего не съел.' : 'Пока никто ничего не съел.'}</li>}
          </ol>
        </section>
      </IonContent>
    </IonPage>
  );
}
