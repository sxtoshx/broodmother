import assert from 'node:assert/strict';
import {test} from 'node:test';
import {CAR_DECKS,localDeckPoint,worldDeckPoint,deckHeight,landingDeck} from '../js/gta-car-decks.mjs';
test('capot, roof and overhang have different collision heights',()=>{
  const sedan=CAR_DECKS.sedan;
  assert.equal(deckHeight(sedan,0,1.6),1.14);
  assert.equal(deckHeight(sedan,0,0),1.79);
  assert.equal(deckHeight(sedan,1.3,0),0);
  assert.equal(deckHeight(CAR_DECKS.sport,0,0),1.34);
});
test('a contact follows a rotated and moving vehicle in its local frame',()=>{
  const car={pos:{x:10,z:20},heading:Math.PI*.5};
  const p=localDeckPoint(car,11,19);
  assert(Math.abs(p[0]-1)<1e-10 && Math.abs(p[1]-1)<1e-10);
  car.pos.x+=2;
  const [x,z]=worldDeckPoint(car,...p);
  assert(Math.abs(x-13)<1e-10 && Math.abs(z-19)<1e-10);
});
test('only downward contact lands; edge drops and low jumps cannot warp upward',()=>{
  assert(landingDeck(1.84,1.73,1.79,true,false));
  assert(landingDeck(1.74,1.72,1.79,true,true));
  assert(!landingDeck(1.1,1.3,1.79,false,false));
  assert(!landingDeck(1.15,1.1,1.79,true,true));
  assert(!landingDeck(1.15,1.1,0,true,true));
});
