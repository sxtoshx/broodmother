import { useEffect, type FormEvent } from 'react';
import { IonButton, IonContent, IonIcon, IonPage, IonSpinner } from '@ionic/react';
import { chatbubbleOutline, logOutOutline, paperPlane, refreshOutline } from 'ionicons/icons';
import { currentSession } from '../api';
import { check, enterBotCode, login, openBotLogin, prepare, signOut } from '../auth';
import { useApp } from '../store';
import { Logo } from '../ui/Logo';

function BotLogin() {
  const s = useApp();
  const start = s.botLink.slice(s.botLink.indexOf('start=') + 6);
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    enterBotCode(String(new FormData(e.currentTarget).get('code') || ''));
  };
  return (
    <form className="bot-login" onSubmit={submit}>
      <p>Открой бота и нажми «Запустить» — придёт код.</p>
      <IonButton expand="block" fill="outline" href={s.botLink}><IonIcon slot="start" icon={paperPlane} />Открыть бота</IonButton>
      <p>Введи код здесь.</p>
      <div className="code-row">
        <input name="code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={7} spellCheck={false} placeholder="Код из бота" aria-label="Код из бота" required />
        <IonButton type="submit" disabled={s.botBusy}>Войти</IonButton>
      </div>
      <p className="bot-manual">Бот не открылся? Напиши @{s.bot}: <code>/start {start}</code></p>
    </form>
  );
}

export default function GatePage() {
  const s = useApp(), g = s.gate, signed = !!currentSession();
  useEffect(() => { prepare(); }, []);
  return (
    <IonPage>
      <IonContent fullscreen className="gate">
        <div className="gate-in">
          <div className="gate-plate" aria-hidden="true"><span /></div>
          <h1 className="gate-logo"><Logo /></h1>
          {s.phase === 'boot' ? <IonSpinner name="dots" /> : (
            <>
              <p className="gate-text">{g.text}</p>
              <div className="gate-actions">
                {signed ? null : <IonButton expand="block" size="large" onClick={login}><IonIcon slot="start" icon={paperPlane} />Войти через Telegram</IonButton>}
                {signed || !s.bot || s.botLink ? null : <IonButton expand="block" fill="clear" onClick={openBotLogin}><IonIcon slot="start" icon={chatbubbleOutline} />Войти через бота</IonButton>}
                {g.recheck ? <IonButton expand="block" fill="outline" onClick={check}><IonIcon slot="start" icon={refreshOutline} />Проверить ещё раз</IonButton> : null}
                {signed ? <IonButton expand="block" fill="clear" onClick={signOut}><IonIcon slot="start" icon={logOutOutline} />Выйти</IonButton> : null}
              </div>
              {signed || !s.botLink ? null : <BotLogin />}
              <p className="gate-note" role="status">{g.note}</p>
            </>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}
