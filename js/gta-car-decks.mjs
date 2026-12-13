export const CAR_DECKS = {
  sedan:[[.95,-1.275,.775,1.79],[1.05,-2.2,2.2,1.14]],
  sport:[[.90,-1.20,.50,1.34],[1.10,.35,2.25,.97],[1.15,-2.35,2.35,.88]],
  uaz:[[1.05,-2.15,2.15,2.35]]
};

export function localDeckPoint(car, x, z) {
  const s = Math.sin(car.heading), c = Math.cos(car.heading);
  return [(x-car.pos.x)*c-(z-car.pos.z)*s,(x-car.pos.x)*s+(z-car.pos.z)*c];
}
export function worldDeckPoint(car, x, z) {
  const s = Math.sin(car.heading), c = Math.cos(car.heading);
  return [car.pos.x+x*c+z*s,car.pos.z-x*s+z*c];
}
export function deckHeight(decks, x, z, pad = 0) {
  for (const [halfWidth,back,front,height] of decks) {
    if (Math.abs(x)<=halfWidth+pad && z>=back-pad && z<=front+pad) return height;
  }
  return 0;
}
export function landingDeck(previousY, nextY, height, falling, standing) {
  return falling && height>0 && (standing && previousY>=height-.16 && nextY<=height+.12 || previousY>=height-.045 && nextY<=height);
}
