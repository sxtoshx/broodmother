import { lazy, Suspense } from 'react';
import { IonModal } from '@ionic/react';
import { useApp } from '../store';

const OnboardingSlides = lazy(() => import('./OnboardingSlides'));

export function Onboarding() {
  const s = useApp();
  return (
    <IonModal isOpen={!s.onboarded} canDismiss={s.onboarded} className="onboarding-modal" aria-label="Знакомство с КАЛориями">
      <Suspense fallback={null}><OnboardingSlides /></Suspense>
    </IonModal>
  );
}
