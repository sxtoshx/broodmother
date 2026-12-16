import { createAnimation, type Animation } from '@ionic/react';

interface Step { enteringEl: HTMLElement; leavingEl?: HTMLElement }

export const fadeBack = (_: HTMLElement, step: Step): Animation => {
  const enter = createAnimation().addElement(step.enteringEl).fromTo('opacity', '0', '1');
  const leave = createAnimation().addElement(step.leavingEl ? [step.leavingEl] : []).fromTo('opacity', '1', '0');
  return createAnimation().duration(220).easing('ease-out').addAnimation([enter, leave]);
};
