import test from 'node:test';
import assert from 'node:assert/strict';
import { characterArmPose } from '../js/gta-character.mjs';

test('walking shoulders counter-swing their respective leg and elbows flex forward', () => {
  for (const phase of [.2,.4,.6,.8,-.2,-.4,-.6,-.8]) {
    const right = characterArmPose(-phase,phase,0);
    const left = characterArmPose(phase,-phase,0);
    assert.ok(right.shoulder * phase < 0 && left.shoulder * phase > 0);
    assert.ok(right.elbow < 0 && left.elbow < 0);
    assert.ok((phase > 0 ? right : left).elbow < (phase > 0 ? left : right).elbow);
    assert.ok(Math.max(Math.abs(right.shoulder),Math.abs(left.shoulder)) < .55);
  }
  assert.equal(characterArmPose(0,0,0).elbow,-.10);
});

test('swim, jump and aim keep their existing upper arm and elbow poses', () => {
  for (const [arm,leg,pitch] of [[-.6,.6,1.45],[-2.6,.8,0],[-1.5,.4,0]]) {
    assert.deepEqual(characterArmPose(arm,leg,pitch), { shoulder:arm, elbow:-.26 * arm });
  }
});
