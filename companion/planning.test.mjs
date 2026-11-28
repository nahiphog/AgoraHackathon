import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleTrip, validateTrip, nextAction, tripProgress, syncState } from './model.mjs';

test('next action uses selected day and planned time without changing the trip', () => {
  const trip = sampleTrip();
  trip.stops.reverse();
  const before = JSON.stringify(trip);
  assert.equal(nextAction(trip, 1).stop.time, '09:00');
  assert.equal(nextAction(trip, 2).kind, 'empty');
  assert.equal(JSON.stringify(trip), before);
});

test('visits advance the next action; undo restores it; progress counts all days', () => {
  const trip = sampleTrip();
  trip.stops.push({ ...trip.stops[0], id: 'day-two', day: 2 });
  trip.stops[0].done = true;
  assert.equal(nextAction(trip, 1).stop.time, '12:00');
  assert.deepEqual(tripProgress(trip), { total: 4, visited: 1, remaining: 3, percent: 25 });
  assert.deepEqual(tripProgress(trip, 1), { total: 3, visited: 1, remaining: 2, percent: 33 });
  trip.stops[0].done = false;
  assert.equal(nextAction(trip, 1).stop.time, '09:00');
  trip.stops.filter(stop => stop.day === 1).forEach(stop => { stop.done = true; });
  assert.equal(nextAction(trip, 1).kind, 'complete');
  assert.equal(nextAction(trip, 2).kind, 'visit');
});

test('empty and fully visited trips have explicit states independent of sync receipt', () => {
  const trip = sampleTrip();
  trip.stops.forEach(stop => { stop.done = true; });
  assert.equal(tripProgress(trip).percent, 100);
  assert.equal(syncState(trip, { queuedRevision: trip.revision, ackRevision: null }), 'queued');
  trip.stops = [];
  assert.deepEqual(tripProgress(trip), { total: 0, visited: 0, remaining: 0, percent: 0 });
  assert.equal(nextAction(trip, 1).kind, 'empty');
});

// Optional facts preserve existing itineraries and travel with the revision.
test('saved facts are optional, bounded text and survive validation', () => {
 const trip = sampleTrip();
 assert.equal(validateTrip(trip),trip);
 trip.stops[0].saved_fact='A personal research note';
 trip.stops[0].source='Museum guide';
 assert.equal(validateTrip(trip).stops[0].source,'Museum guide');
 trip.stops[0].saved_fact={text:'invalid'};
 assert.throws(()=>validateTrip(trip), /saved fact/);
 trip.stops[0].saved_fact='x'.repeat(2001);
 assert.throws(()=>validateTrip(trip), /saved fact/);
});
