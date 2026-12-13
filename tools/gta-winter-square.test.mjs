import assert from 'node:assert/strict';
import {test} from 'node:test';
import {findWinterSquare} from '../js/gta-winter-square.mjs';
test('the square avoids the road and blocked ground near the market',()=>{
  const p=findWinterSquare({x:0,z:0},()=>4,x=>x<22,(x,z)=>Math.abs(z)<18);
  assert(p&&p.x>=22&&Math.abs(p.z)>=18);
  assert.equal(p.name,'\u0421\u0442\u043e\u0447\u043d\u044b\u0435 \u0432\u043e\u0434\u044b');
});
test('a plaza is not forced into water or onto a steep hill',()=>{
  const origin={x:0,z:0}, nope=()=>false;
  assert.equal(findWinterSquare(origin,()=>0,nope,nope),null);
  assert.equal(findWinterSquare(origin,x=>200+x,nope,nope),null);
});
