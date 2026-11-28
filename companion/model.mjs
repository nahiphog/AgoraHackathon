export const STORAGE_KEY = 'travel-companion-v1';
export const categories = ['Explore', 'Food & drink', 'Stay', 'Transport', 'Meeting'];
export const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2,'0')).join('');
export function sampleTrip() {
  return { id: uid(), revision: uid(), destination: 'Shanghai', country: 'China', startDate: '2026-11-28', days: 3, sample: true, stops: [
    { id: uid(), day: 1, time: '09:00', name: 'A slow morning at Yu Garden', address: 'Yu Garden, Huangpu, Shanghai', category: 'Explore', notes: 'Take your time with the gardens and old town.', lat: 31.2272, lng: 121.4921, done: false },
    { id: uid(), day: 1, time: '12:00', name: 'Lunch in the old town', address: 'Yuyuan Old Street, Shanghai', category: 'Food & drink', notes: 'Find somewhere for xiaolongbao.', lat: 31.2255, lng: 121.4915, done: false },
    { id: uid(), day: 1, time: '16:30', name: 'An afternoon on the Bund', address: 'The Bund, Shanghai', category: 'Explore', notes: 'A riverside walk, with room for a little detour.', lat: 31.2400, lng: 121.4900, done: false }
  ] };
}
export function validateTrip(trip) {
  if (!trip || typeof trip !== 'object' || !Array.isArray(trip.stops)) throw new Error('Invalid trip.');
  for (const key of ['id', 'revision', 'destination', 'country', 'startDate']) {
    if (typeof trip[key] !== 'string' || trip[key].length > 200) throw new Error('Invalid trip details.');
  }
  if (!trip.id || !trip.revision || !trip.destination.trim()) throw new Error('Give your trip a destination.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trip.startDate) || new Date(trip.startDate + 'T12:00:00Z').toISOString().slice(0,10) !== trip.startDate) throw new Error('Choose a valid start date.');
  if (!Number.isInteger(trip.days) || trip.days < 1 || trip.days > 30) throw new Error('Choose between 1 and 30 days.');
  if (trip.stops.length > 150) throw new Error('A trip can have up to 150 stops.');
  const ids = new Set();
  for (const stop of trip.stops) {
    if (!stop || typeof stop.id !== 'string' || !stop.id || ids.has(stop.id)) throw new Error('Invalid stop identifier.');
    ids.add(stop.id);
    for (const [key, limit] of [['saved_fact',2000],['source',500]]) {
      if (stop[key] !== undefined && (typeof stop[key] !== 'string' || stop[key].length > limit)) throw new Error('Invalid saved fact or source.');
    }
    if (typeof stop.name !== 'string' || !stop.name.trim() || stop.name.length > 160) throw new Error('Give each stop a name (up to 160 characters).');
    if (typeof stop.address !== 'string' || stop.address.length > 300 || typeof stop.notes !== 'string' || stop.notes.length > 1000) throw new Error('Stop details are too long.');
    if (!Number.isInteger(stop.day) || stop.day < 1 || stop.day > trip.days) throw new Error('A stop falls outside your trip dates.');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(stop.time)) throw new Error('Choose a valid time.');
    if (!categories.includes(stop.category) || typeof stop.done !== 'boolean') throw new Error('Invalid stop category or completion state.');
    if ((stop.lat === null) !== (stop.lng === null)) throw new Error('Enter both latitude and longitude, or leave both empty.');
    if (stop.lat !== null && (!Number.isFinite(stop.lat) || Math.abs(stop.lat) > 90 || !Number.isFinite(stop.lng) || Math.abs(stop.lng) > 180)) throw new Error('Coordinates are outside the valid range.');
  }
  return trip;
}
export function dayStops(trip, day) { return trip.stops.filter(s => s.day === day).sort((a,b) => a.time.localeCompare(b.time)); }
export function tripProgress(trip, day = null) {
  const stops = day === null ? trip.stops : dayStops(trip, day);
  const total = stops.length, visited = stops.filter(stop => stop.done).length;
  return { total, visited, remaining: total - visited, percent: total ? Math.round(visited / total * 100) : 0 };
}
// Use the traveller's selected day, not the phone clock: trips have no timezone yet.
export function nextAction(trip, day) {
  const stops = dayStops(trip, day);
  const stop = stops.find(stop => !stop.done);
  if (stop) return { kind: 'visit', stop };
  return { kind: stops.length ? 'complete' : 'empty', stop: null };
}
export function dateForDay(trip, day) { const date = new Date(trip.startDate + 'T12:00:00'); date.setDate(date.getDate() + day - 1); return date; }
export function mapLink(stop, destination, directions = false) {
  const url = new URL('https://maps.apple.com/');
  url.searchParams.set(directions ? 'daddr' : 'q', stop.address || `${stop.name}, ${destination}`);
  if (directions) url.searchParams.set('dirflg', 'w');
  return url.href;
}
export function syncState(trip, status) {
  if (!status) return 'unpaired';
  if (status.ackRevision === trip.revision && status.queuedRevision === trip.revision) return 'synced';
  if (status.queuedRevision === trip.revision) return 'queued';
  return 'changed';
}
