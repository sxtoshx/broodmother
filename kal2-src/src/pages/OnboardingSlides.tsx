import { useRef, useState } from 'react';
import { IonButton, IonIcon } from '@ionic/react';
import { cameraOutline, chatbubblesOutline } from 'ionicons/icons';
import { Swiper, SwiperSlide } from 'swiper/react';
import { Pagination } from 'swiper/modules';
import type { Swiper as SwiperCore } from 'swiper';
import 'swiper/css';
import 'swiper/css/pagination';
import { crown } from '../icons';
import { finishOnboarding } from '../onboarding';
import { Logo } from '../ui/Logo';

const SLIDES = [
  { icon: cameraOutline, title: 'Сфоткай, что ешь', text: 'Нейросеть прикинет калории, граммы и БЖУ. Ошиблась — поправь граммы или попроси пересчитать.' },
  { icon: chatbubblesOutline, title: 'Лента Добрянки', text: 'Тарелки друзей за сутки, реакции и комментарии. Лучшие становятся блюдом дня, недели и месяца.' },
  { icon: crown, title: 'Мэр Добрянки', text: 'Кто за неделю съел больше всех, тот и мэр. Новая гонка начинается в понедельник.' },
];

export default function OnboardingSlides() {
  const swiper = useRef<SwiperCore | null>(null);
  const [index, setIndex] = useState(0);
  const last = index === SLIDES.length - 1;
  const done = finishOnboarding;
  return (
    <div className="onboarding-content">
      <video className="onboarding-video" autoPlay loop muted playsInline aria-hidden="true">
        <source src="onboarding.webm" type="video/webm" />
        <source src="onboarding.mp4" type="video/mp4" />
      </video>
      <div className="onboarding-shade" />
      <div className="onboarding-in">
        <div className="onboarding-top">
          <Logo />
          <button type="button" className="onboarding-skip" onClick={done}>Пропустить</button>
        </div>
        <Swiper modules={[Pagination]} pagination={{ clickable: true }} className="onboarding-swiper"
          onSwiper={(s) => { swiper.current = s; }} onSlideChange={(s) => setIndex(s.activeIndex)}>
          {SLIDES.map((slide) => (
            <SwiperSlide key={slide.title}>
              <div className="onboarding-slide">
                <span className="onboarding-icon"><IonIcon icon={slide.icon} aria-hidden="true" /></span>
                <h2>{slide.title}</h2>
                <p>{slide.text}</p>
              </div>
            </SwiperSlide>
          ))}
        </Swiper>
        <IonButton expand="block" size="large" className="onboarding-go" onClick={() => (last ? done() : swiper.current?.slideNext())}>
          {last ? 'Поехали' : 'Дальше'}
        </IonButton>
      </div>
    </div>
  );
}
