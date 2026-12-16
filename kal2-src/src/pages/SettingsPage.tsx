import {
  IonBackButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonNote, IonPage, IonTitle, IonToggle, IonToolbar,
} from '@ionic/react';
import {
  arrowUndoOutline, barChartOutline, helpCircleOutline, chatbubbleOutline, eyeOffOutline, flameOutline, happyOutline, logOutOutline, notificationsOutline, trashOutline, trophyOutline,
} from 'ionicons/icons';
import { api, messageOf } from '../api';
import { crown } from '../icons';
import { checkPush, disablePush, enablePush, leave, PUSH_HINTS, syncPush } from '../push';
import { useLiveView } from '../live';
import { openSheet, set, state, toast, useApp } from '../store';
import { afterChange } from '../data';
import { replayOnboarding } from '../onboarding';
import type { Flag, SettingsData } from '../types';

function setFlag(flag: Flag, on: boolean) {
  const before = state.settings;
  if (!before) return;
  set({ settings: { ...before, [flag]: on } });
  api<SettingsData>('/settings', { [flag]: on }).then((r) => {
    set({ settings: r });
    afterChange();
  }, (err) => { set({ settings: before }); toast(messageOf(err)); });
}

function Switch({ icon, label, hint, on, disabled, onChange }: { icon: string; label: string; hint?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <IonItem>
      <IonIcon icon={icon} slot="start" aria-hidden="true" />
      <IonToggle checked={on} disabled={disabled} onIonChange={(e) => onChange(e.detail.checked)} justify="space-between">
        <IonLabel>{label}{hint ? <IonNote className="item-hint">{hint}</IonNote> : null}</IonLabel>
      </IonToggle>
    </IonItem>
  );
}

export default function SettingsPage() {
  const s = useApp(), st = s.settings, push = s.push, ready = !!st;
  useLiveView((live) => {
    if (live) return;
    api<SettingsData>('/settings').then((r) => set({ settings: r }), (err) => toast(messageOf(err)));
    checkPush().then(syncPush);
  });
  const flag = (name: Flag, icon: string, label: string) => <Switch icon={icon} label={label} on={!!st && st[name]} disabled={!ready} onChange={(on) => setFlag(name, on)} />;
  const hint = PUSH_HINTS[push];
  return (
    <IonPage>
      <IonHeader className="kal-header">
        <IonToolbar>
          <IonButtons slot="start"><IonBackButton defaultHref="/me" text="Досье" /></IonButtons>
          <IonTitle>Настройки</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent className="settings">
        <IonList inset>
          <IonListHeader>Уведомления</IonListHeader>
          {hint ? (
            <IonItem><IonIcon icon={notificationsOutline} slot="start" /><IonLabel className="ion-text-wrap">Уведомления<IonNote className="item-hint">{hint}</IonNote></IonLabel></IonItem>
          ) : <Switch icon={notificationsOutline} label="Уведомления" on={push === 'on'} disabled={push === 'busy' || push === 'checking'} onChange={(on) => (on ? enablePush() : disablePush())} />}
          {flag('push_won', trophyOutline, 'Победы и мэр недели')}
          {flag('push_replies', arrowUndoOutline, 'Ответы и упоминания')}
          {flag('push_comments', chatbubbleOutline, 'Комментарии к моим тарелкам')}
          {flag('push_reactions', happyOutline, 'Реакции на мои тарелки')}
          {flag('push_streak', flameOutline, 'Серия под угрозой')}
        </IonList>
        <IonList inset>
          <IonListHeader>Приватность</IonListHeader>
          {flag('hide_rank', crown, 'Не участвовать в рейтингах')}
          {flag('hide_stats', barChartOutline, 'Скрыть мою статистику')}
          {flag('hide_kcal', eyeOffOutline, 'Скрыть мои калории')}
        </IonList>
        <IonList inset>
          <IonListHeader>О приложении</IonListHeader>
          <IonItem button detail={false} onClick={replayOnboarding}><IonIcon icon={helpCircleOutline} slot="start" /><IonLabel>Как тут всё устроено</IonLabel></IonItem>
        </IonList>
        <IonList inset>
          <IonListHeader>Аккаунт</IonListHeader>
          <IonItem button detail={false} onClick={leave}><IonIcon icon={logOutOutline} slot="start" /><IonLabel>Выйти</IonLabel></IonItem>
          <IonItem button detail={false} onClick={() => { set({ forgetNote: '' }); openSheet('forget'); }}>
            <IonIcon icon={trashOutline} slot="start" color="danger" /><IonLabel color="danger">Удалить все мои данные</IonLabel>
          </IonItem>
        </IonList>
      </IonContent>
    </IonPage>
  );
}
