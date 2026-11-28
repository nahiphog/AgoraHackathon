import test from 'node:test';
import assert from 'node:assert/strict';
import { createMascotController } from './mascot.mjs';

function fixture() {
  let now = 0, id = 0, shown;
  const timers = new Map();
  const mascot = createMascotController({
    onPose: pose => { shown = pose; },
    schedule: (fn, delay) => { timers.set(++id, { at: now + delay, fn }); return id; },
    cancel: id => timers.delete(id),
  });
  return { mascot, pose: () => shown, advance(ms) {
    const end = now + ms;
    while (true) {
      const next = [...timers].filter(([, task]) => task.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!next) break;
      now = next[1].at; timers.delete(next[0]); next[1].fn();
    }
    now = end;
  } };
}

test('reactions survive renders and restore the latest tab, not a stale default', () => {
  const { mascot, pose, advance } = fixture();
  mascot.setContext({ tab: 'home' });
  assert.equal(pose(), 'idle');
  mascot.react('happy');
  mascot.setContext({ tab: 'trip' });
  mascot.refresh();
  assert.equal(pose(), 'happy');
  advance(2500);
  assert.equal(pose(), 'walking');
  mascot.setContext({ tab: 'live', voiceActive: true });
  assert.equal(pose(), 'listening');
});

test('new reactions replace old timers; dialog closing restores context', () => {
  const { mascot, pose, advance } = fixture();
  mascot.setContext({ editing: true });
  assert.equal(pose(), 'thinking');
  mascot.react('happy'); advance(2000);
  mascot.react('surprised'); advance(500);
  assert.equal(pose(), 'surprised');
  advance(2000);
  assert.equal(pose(), 'thinking');
  mascot.setContext({ editing: false });
  assert.equal(pose(), 'idle');
});

test('inactivity sleeps, user activity wakes, and pending transfers stay attentive', () => {
  const { mascot, pose, advance } = fixture();
  mascot.setContext({ tab: 'trip' }); mascot.activity();
  advance(29999); assert.equal(pose(), 'walking');
  mascot.activity(); advance(29999); assert.equal(pose(), 'walking');
  advance(1); assert.equal(pose(), 'sleepy');
  mascot.activity(); assert.equal(pose(), 'walking');
  mascot.setContext({ connecting: true }); advance(30000);
  assert.equal(pose(), 'thinking');
  mascot.setContext({ connecting: false, busy: true });
  mascot.react('happy'); assert.equal(pose(), 'thinking');
  mascot.setContext({ busy: false }); assert.equal(pose(), 'happy');
  advance(2500); assert.equal(pose(), 'walking');
  mascot.dispose(); advance(60000); assert.equal(pose(), 'walking');
});

test('active microphone stays attentive during inactivity and mute returns to idle', () => {
 const {mascot,pose,advance}=fixture();
 mascot.setContext({tab:'live',voiceActive:true,muted:false});mascot.activity();
 advance(30000);assert.equal(pose(),'listening');
 mascot.setContext({muted:true});assert.equal(pose(),'idle');
 mascot.setContext({voiceActive:false});assert.equal(pose(),'sleepy');
 mascot.activity();assert.equal(pose(),'idle');
});
