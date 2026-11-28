import { STORAGE_KEY, categories, uid, sampleTrip, validateTrip, dayStops, dateForDay, mapLink, syncState, tripProgress, nextAction } from './model.mjs?v=wandee-planning-1';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let trip;
try { trip = validateTrip(JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch { trip = sampleTrip(); }
let config;
try { config = JSON.parse(localStorage.getItem('companion-connection')) || {}; } catch { config = {}; }
const defaultRelay = location.hostname.endsWith('github.io') ? '' : location.origin;
let token = sessionStorage.getItem('companion-token') || '';
let status = null, currentDay = 1, currentStop = '', busy = false, statusMessage = '', statusError = false, locationWatch = null, position = null;
let tab = ['trip','map','talk','device'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'trip';
const wifiIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 8a16 16 0 0 1 20 0M5 12a11 11 0 0 1 14 0M8 16a6 6 0 0 1 8 0"/><circle cx="12" cy="20" r="1" fill="currentColor"/></svg>';
const icons = {'Explore':'⌘','Food & drink':'♧','Stay':'⌂','Transport':'⇄','Meeting':'◷'};
const shortDate = d => d.toLocaleDateString('en-GB', {day:'numeric', month:'short'});
function persist() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(trip)); return true; } catch { toast('Phone storage is unavailable. Export your trip to keep a copy.'); return false; } }
function mutate(change) { const next = structuredClone(trip); change(next); next.revision = uid(); next.sample = false; validateTrip(next); trip = next; statusMessage='';statusError=false;persist(); render(); }
function toast(message) { $('#toast').textContent = message; $('#toast').classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => $('#toast').classList.remove('show'), 5000); }
function message(text, error = false) { statusMessage = text; statusError = error; render(); }
function stateCopy() {
  if (!token) return { label:'Not connected', text:'Connect your pocket companion to bring this plan along.' };
  const state = syncState(trip, status);
  if (state === 'synced') return {label:'Received by companion', text:`This version was received${status?.ackAt ? ' at ' + new Date(status.ackAt).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) : ''}. ${status?.online ? 'Your companion is online.' : 'Your companion is currently offline.'}`};
  if (state === 'queued') return {label:'Waiting for companion', text:'Your plan is saved on the relay. Keep your companion online to receive it.'};
  return {label:'Ready to sync', text:'Your latest changes are saved on this phone. Send them to your companion when you’re ready.'};
}
function skyline() { return `<svg viewBox="0 0 600 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="600" height="280" fill="#dce3d7"/><circle cx="490" cy="64" r="36" fill="#f3d6a7"/><path d="M0 218Q170 185 330 230T600 225V280H0Z" fill="#c1d2c7"/><path d="M0 258Q230 210 600 256" fill="none" stroke="#f9f6ec" stroke-width="3"/><g fill="#adbdae"><path d="M300 212v-75h32v75M340 220V103h24v117M373 224V76l20-14v162M405 225V122h28v103M452 228V87h32v141M506 230V145h43v85"/><path d="M375 76v-8l18-14v8M463 87V58h9v29"/></g><g stroke="#758e7a" fill="#b5c4af"><path d="M520 223 532 78l12 145M538 68V24" stroke-width="3"/><circle cx="538" cy="94" r="16"/><circle cx="538" cy="160" r="24"/><path d="M512 223h52" stroke-width="4"/></g><path d="m270 210 8-36 9 36M289 214l9-30 8 30" stroke="#7d9982" fill="#7d9982"/></svg>`; }
function stopCard(stop) { return `<article class="stop-card ${stop.done?'done':''}"><div class="stop-icon" aria-hidden="true">${icons[stop.category]}</div><div><div class="stop-meta"><span>${escape(stop.time)} · ${escape(stop.category)}</span>${stop.done?'<span>Visited</span>':''}</div><h3>${escape(stop.name)}</h3>${stop.notes?`<p class="stop-note">${escape(stop.notes)}</p>`:''}<div class="stop-actions"><a href="${escape(mapLink(stop,trip.destination,true))}" target="_blank" rel="noopener">Directions ↗</a><button data-action="done" data-id="${escape(stop.id)}">${stop.done?'Undo visit':'Mark visited'}</button><button class="edit-stop" data-action="edit-stop" data-id="${escape(stop.id)}" aria-label="Edit ${escape(stop.name)}">Edit</button></div></div></article>`; }
function syncCard() { const s = stateCopy(); return `<section class="sync-card"><div class="sync-heading">${wifiIcon}<h3>${s.label}</h3></div><p>${escape(s.text)}</p><button class="primary" data-action="${token?'sync':'settings'}" ${busy?'disabled':''}>${busy?'Sending…':token?'Sync itinerary':'Connect Wandee'}</button><div class="status-text ${statusError?'error':''}" role="status">${escape(statusMessage)}</div></section>`; }
function progressCard() {
  const progress = tripProgress(trip);
  return `<section class="trip-progress" aria-labelledby="progress-title"><div class="progress-heading"><h2 id="progress-title">Your journey so far</h2><strong>${progress.percent}%</strong></div><progress max="100" value="${progress.percent}" aria-label="Trip stops visited">${progress.percent}%</progress><p>${progress.total ? `${progress.visited} of ${progress.total} stops visited · ${progress.remaining} remaining` : 'Your journey starts with your first stop.'}</p></section>`;
}
function nextActionCard() {
  const action = nextAction(trip, currentDay);
  if (action.kind !== 'visit') return `<section class="next-action" aria-labelledby="next-title"><p class="eyebrow">Day ${currentDay} · Next action</p><h2 id="next-title">${action.kind === 'complete' ? 'You’ve explored every planned stop.' : 'Make room for a new discovery.'}</h2><p>${action.kind === 'complete' ? 'Enjoy some free time, add another stop, or choose another day below.' : 'Add a place to start planning this day.'}</p><button class="secondary" data-action="add-stop">Add a stop</button></section>`;
  const stop = action.stop;
  return `<section class="next-action" aria-labelledby="next-title"><p class="eyebrow">Day ${currentDay} · Next action</p><h2 id="next-title">${escape(stop.name)}</h2><p class="next-time">${escape(stop.time)} · ${escape(stop.category)}</p>${stop.address ? `<p>${escape(stop.address)}</p>` : ''}<p class="helper">Your first unvisited stop in this day’s planned order.</p><div class="next-buttons"><a class="primary" href="${escape(mapLink(stop,trip.destination,true))}" target="_blank" rel="noopener">Get directions</a><button class="secondary" data-action="done" data-id="${escape(stop.id)}">Mark visited</button></div></section>`;
}
function renderTrip() {
  const daily = tripProgress(trip, currentDay);
  return `<div class="eyebrow">A little planning. A world to discover.</div><h1>Make room<br>for the unexpected.</h1><p class="intro">Your places, your pace. Let’s put a lovely trip together.</p><section class="hero">${skyline()}<div class="eyebrow">Your next chapter ${trip.sample?'· Sample trip':''}</div><h2>${escape(trip.destination)}</h2><p class="destination-sub">${escape(trip.country || 'Your next adventure')}</p><div class="hero-bottom"><span class="pill">${shortDate(dateForDay(trip,1))} – ${shortDate(dateForDay(trip,trip.days))} <span aria-hidden="true">·</span> ${trip.days} days</span><button class="icon-button" data-action="edit-trip" aria-label="Edit trip details">✎</button></div></section>${progressCard()}<div class="section-heading"><h2>Daily itinerary</h2><button class="text-button" data-action="new-trip">New trip</button></div><div class="day-selector" aria-label="Trip day">${Array.from({length:trip.days},(_,i)=>`<button class="${i+1===currentDay?'active':''}" data-action="day" data-day="${i+1}" aria-pressed="${i+1===currentDay}">Day ${i+1}<small>${shortDate(dateForDay(trip,i+1))}</small><small>${tripProgress(trip,i+1).visited}/${tripProgress(trip,i+1).total} visited</small></button>`).join('')}</div>${nextActionCard()}<div class="day-summary"><h3>Day ${currentDay} · ${shortDate(dateForDay(trip,currentDay))}</h3><p>${daily.total ? `${daily.visited} of ${daily.total} visited · ${daily.remaining} left to explore` : 'No stops planned yet'}</p></div><div class="timeline">${dayStops(trip,currentDay).map(stopCard).join('')||'<div class="empty">A day with room to wander.<br>Add your first stop below.</div>'}</div><button class="add-stop" data-action="add-stop"><span aria-hidden="true">＋</span> Add a stop</button>${trip.sample?'<p class="helper">A sample Shanghai itinerary to get you started. Edit it or create your own trip. Times and stops are suggestions.</p>':''}${syncCard()}<p class="fine-print">One destination on your companion. Plenty of possibilities.</p>`;
}
function renderMap() {
  const stops = [...trip.stops].sort((a,b)=>a.day-b.day||a.time.localeCompare(b.time));
  const selected = stops.find(s=>s.id===currentStop) || stops.find(s=>!s.done) || stops[0];
  if (selected) currentStop = selected.id;
  const hasCoordinates = selected && selected.lat !== null;
  const url = hasCoordinates ? `https://www.openstreetmap.org/export/embed.html?bbox=${selected.lng-.012},${selected.lat-.009},${selected.lng+.012},${selected.lat+.009}&layer=mapnik&marker=${selected.lat},${selected.lng}` : '';
  return `<div class="eyebrow">Find your way</div><h1>A little closer<br>to somewhere new.</h1><p class="intro">Explore your stops in ${escape(trip.destination)}.</p>${stops.length?`<label for="map-stop">Choose a stop</label><select id="map-stop" class="map-select">${stops.map(s=>`<option value="${escape(s.id)}" ${s.id===selected.id?'selected':''}>Day ${s.day} · ${escape(s.time)} · ${escape(s.name)}</option>`).join('')}</select>${hasCoordinates?`<iframe class="map-frame" title="OpenStreetMap showing ${escape(selected.name)}" src="${escape(url)}" loading="lazy" referrerpolicy="no-referrer"></iframe><p class="helper">Map data © OpenStreetMap contributors. The pin shows the saved coordinates. Directions open in Apple Maps.</p>`:'<div class="empty">Add coordinates to show this stop here, or open its address in Maps.</div>'}<section class="panel"><span class="pill teal">Day ${selected.day} · ${escape(selected.time)}</span><h2 style="margin-top:15px">${escape(selected.name)}</h2><p>${escape(selected.address || trip.destination)}</p><a class="primary" href="${escape(mapLink(selected,trip.destination,true))}" target="_blank" rel="noopener">Walking directions ↗</a><button class="text-button" data-action="edit-stop" data-id="${escape(selected.id)}">Edit stop and map pin</button></section>`:'<div class="empty">Add a stop to your itinerary to start exploring.</div><button class="add-stop" data-action="add-stop">＋ Add a stop</button>'}<section class="panel"><h3>Your location</h3><p>Share your phone’s location with your companion while this page stays open.</p><button class="secondary" data-action="location">${locationWatch!==null?'Stop sharing location':'Share live location'}</button><p id="location-status" class="helper">${locationText()}</p></section>`;
}
function locationText() { return position ? `Last fix: ${position.lat.toFixed(5)}, ${position.lng.toFixed(5)} · accuracy ${Math.round(position.accuracy)} m${locationWatch===null?' · sharing stopped':''}` : locationWatch!==null?'Waiting for your phone’s location…':'Location sharing is off. Permission is requested only when you turn it on.'; }
function renderDevice() {
  const s = stateCopy();
  const connection = !token ? 'Phone not paired' : !status ? 'Device status unavailable' : status.online ? 'Device online over Wi-Fi' : status.lastSeen ? 'Device offline' : 'Waiting for device';
  const formatTime = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString() : 'Not available';
  const received = Boolean(status?.ackRevision);
  return `<div class="eyebrow">Your Wandee companion</div><h1>Meet your<br>ESP-MOSAICO.</h1><p class="intro">Bring your itinerary to your pocket companion over Wi-Fi.</p><div class="device-illustration" aria-hidden="true">${wifiIcon}<small>ESP-MOSAICO</small></div><div class="center"><span class="pill ${status?.online?'teal':'warning'}">${connection}</span></div>
  <section class="panel" aria-labelledby="device-connection-title"><h2 id="device-connection-title">Connection status</h2><dl class="details"><div><dt>Phone pairing</dt><dd>${token?'Paired with relay':'Not paired'}</dd></div><div><dt>Reported device</dt><dd>${escape(status?.deviceName || 'No device identified yet')}</dd></div><div><dt>Last device contact</dt><dd>${escape(formatTime(status?.lastSeen))}</dd></div><div><dt>Current itinerary</dt><dd>${s.label}</dd></div><div><dt>Transport</dt><dd>Wi-Fi relay</dd></div></dl><p>${escape(s.text)}</p><p class="helper">Device status is reported by the relay. A device is offline after 15 seconds without contact. Pairing this phone does not connect the hardware.</p><div class="button-stack"><button class="primary" data-action="${token?'sync':'settings'}" ${busy?'disabled':''}>${busy?'Sending…':token?'Sync itinerary':'Pair phone with relay'}</button>${token?'<button class="secondary" data-action="refresh">Check device status</button>':''}<button class="text-button" data-action="settings">Connection settings</button></div><p class="status-text ${statusError?'error':''}" role="status">${escape(statusMessage)}</p></section>
  <section class="panel" aria-labelledby="device-receipt-title"><h2 id="device-receipt-title">Last itinerary received</h2>${received?`<dl class="details"><div><dt>Destination</dt><dd>${escape(status.ackDestination || 'Not available')}</dd></div><div><dt>Received at</dt><dd>${escape(formatTime(status.ackAt))}</dd></div><div><dt>Received revision</dt><dd>${escape(status.ackRevision)}</dd></div></dl><p>${syncState(trip,status)==='synced'?'The device acknowledged this phone’s current itinerary.':'This is the last acknowledged itinerary. It may differ from the plan currently on this phone.'}</p>`:`<p>${token&&!status?'Reconnect to the relay to check its last device receipt.':'No device receipt yet. Sync your itinerary, then keep the device connected until it acknowledges receipt.'}</p>`}<p class="helper">Sending a plan to the relay queues it. This receipt appears only after the device acknowledges the revision.</p></section>
  <section class="panel device-setup" aria-labelledby="device-setup-title"><h2 id="device-setup-title">Set up ESP-MOSAICO</h2><ol><li><strong>Start the relay on your computer.</strong><p>From the repository folder, run <code>node companion/server.mjs</code>. The terminal shows the relay address, a six-digit phone pairing code, and a separate device token.</p></li><li><strong>Choose your connection.</strong><p>For a local demo, put the phone, computer, and device on the same trusted Wi-Fi and open the relay’s printed LAN address on your phone. This public HTTPS site needs an HTTPS relay; it cannot pair with a plain HTTP LAN relay.</p></li><li><strong>Pair your phone.</strong><p>Select “Pair phone with relay” or “Connection settings”, then enter the relay address and six-digit code.</p></li><li><strong>Connect the ESP-MOSAICO firmware.</strong><p>The firmware must use the same relay address and the separate device token. It must poll for the trip, validate and store it, then acknowledge its revision. The phone pairing code is not the device token.</p></li><li><strong>Sync and check the receipt.</strong><p>Select “Sync itinerary”. Wait for device status to show online and confirm the destination and received revision above.</p></li></ol><div class="notice"><strong>Hardware integration status</strong><br>ESP-MOSAICO firmware compatibility has not yet been verified. The included demo simulator tests transport and receipts only and identifies itself as “Demo simulator (not hardware)”. Voice, camera, translation, and Bluetooth are not connected in this frontend.</div></section>
  <section class="panel"><h3>One trip at a time</h3><p>Sync sends your itinerary and saved map pins. A new destination replaces the active trip after the companion receives it. Full city maps are not included. Restarting the relay clears its in-memory trip and receipt; pair and sync again.</p><button class="secondary" data-action="export">Export itinerary</button></section>`;
}
function renderTalk() { return `<div class="eyebrow">Good company, wherever you go</div><h1>The world has stories.<br>Bring your questions.</h1><div class="talk-orbit" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M12 27v10m8-18v26m8-33v40m8-35v30m8-23v16m8-10v4" stroke-linecap="round"/></svg></div><div class="center"><h2>Conversation lives on your companion.</h2><p class="intro">Sync your latest itinerary so your guide knows where you’re heading.</p></div><div class="prompts"><div class="prompt">“What’s interesting around here?”<small>Discover the stories behind a place.</small></div><div class="prompt">“Can we take a break?”<small>Make room for a slower afternoon.</small></div><div class="prompt">“What does this sign say?”<small>Translation is planned for the camera experience.</small></div></div><div class="notice">Voice and translation are not connected in this frontend yet. Agora integration will be handled by the companion’s voice service.</div><button class="primary" style="margin-top:20px" data-action="tab" data-tab="device">View companion</button>`; }
function render() {
  $('#main').innerHTML = ({trip:renderTrip,map:renderMap,talk:renderTalk,device:renderDevice})[tab]();
  document.querySelectorAll('.bottom-nav button').forEach(button => { if(button.dataset.tab===tab) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current'); });
  $('#connection-summary').textContent = !navigator.onLine ? 'You’re offline. Your saved plan is still here.' : status?.online ? 'Companion online · Wi-Fi' : token ? 'Relay linked · waiting for companion' : 'Plan less. Explore more.';
}
function openDialog(title, fields, onSubmit) {
  $('#dialog-title').textContent = title; $('#editor-form').innerHTML = fields + '<p id="form-error" class="status-text error" role="alert"></p>';
  $('#editor-form').onsubmit = async event => { event.preventDefault(); $('#form-error').textContent=''; try { await onSubmit(new FormData(event.target)); } catch(error) { $('#form-error').textContent=error.message; } };
  if (!$('#editor').open) $('#editor').showModal();
}
function closeDialog() { $('#editor').close(); }
function editTrip(fresh = false) {
  const date = new Date(); const localDate = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  openDialog(fresh?'Where shall we go?':'Your trip details', `<label for="destination">Destination</label><input id="destination" name="destination" maxlength="120" required value="${fresh?'':escape(trip.destination)}" placeholder="e.g. Shanghai"><label for="country">Country or region</label><input id="country" name="country" maxlength="100" value="${fresh?'':escape(trip.country)}" placeholder="e.g. China"><div class="field-row"><div><label for="start">Start date</label><input id="start" name="start" type="date" required value="${fresh?localDate:trip.startDate}"></div><div><label for="days">Days</label><input id="days" name="days" type="number" min="1" max="30" required value="${fresh?3:trip.days}"></div></div>${fresh?'<p class="notice">This replaces the trip on this phone. Export your current trip first if you want to keep it. Your companion changes only after you sync.</p>':''}<button class="primary" type="submit">${fresh?'Create trip':'Save trip'}</button>`, data => {
    const days = Number(data.get('days'));
    if (!fresh && trip.stops.some(s=>s.day>days)) throw new Error('Move or remove stops outside the new trip length first.');
    mutate(next=>{next.destination = data.get('destination').trim(); next.country = data.get('country').trim(); next.startDate=data.get('start'); next.days=days; if(fresh){next.id=uid();next.stops=[];} });
    currentDay=1; currentStop=''; closeDialog(); render(); toast('Trip saved on this phone.');
  });
}
function editStop(id) {
  const existing = trip.stops.find(s=>s.id===id);
  const stop = existing || {name:'',address:'',notes:'',day:currentDay,time:'09:00',category:'Explore',lat:null,lng:null};
  openDialog(existing?'A little change of plans':'Add a place to your day', `<label for="name">Stop name</label><input id="name" name="name" required maxlength="160" value="${escape(stop.name)}" placeholder="e.g. A walk along the Bund"><label for="address">Address or place name for Maps</label><input id="address" name="address" maxlength="300" value="${escape(stop.address)}" placeholder="The Bund, Shanghai"><div class="field-row"><div><label for="day">Day</label><select id="day" name="day">${Array.from({length:trip.days},(_,i)=>`<option value="${i+1}" ${i+1===stop.day?'selected':''}>Day ${i+1}</option>`).join('')}</select></div><div><label for="time">Time</label><input id="time" name="time" type="time" required value="${stop.time}"></div></div><label for="category">Kind of stop</label><select id="category" name="category">${categories.map(c=>`<option ${c===stop.category?'selected':''}>${c}</option>`).join('')}</select><label for="notes">A note for your companion</label><textarea id="notes" name="notes" maxlength="1000" placeholder="Anything you’d like to remember?">${escape(stop.notes)}</textarea><details style="margin-top:20px"><summary>Map pin coordinates (optional)</summary><p class="helper">Use WGS84 latitude and longitude. Without a pin, you can still open the address in Apple Maps.</p><div class="field-row"><div><label for="lat">Latitude</label><input id="lat" name="lat" type="number" step="any" min="-90" max="90" value="${stop.lat??''}"></div><div><label for="lng">Longitude</label><input id="lng" name="lng" type="number" step="any" min="-180" max="180" value="${stop.lng??''}"></div></div></details><button class="primary" type="submit">Save stop</button>${existing?`<button type="button" class="danger" data-action="delete-stop" data-id="${escape(id)}">Remove this stop</button>`:''}`,data=>{
    const updated = {id:existing?.id || uid(),done:existing?.done || false,name:data.get('name').trim(),address:data.get('address').trim(),notes:data.get('notes').trim(),day:Number(data.get('day')),time:data.get('time'),category:data.get('category'),lat:data.get('lat')===''?null:Number(data.get('lat')),lng:data.get('lng')===''?null:Number(data.get('lng'))};
    mutate(next=>{const index=next.stops.findIndex(s=>s.id===id); if(index>=0) next.stops[index]=updated;else next.stops.push(updated);}); currentDay=updated.day; currentStop=updated.id; closeDialog();render();toast('Stop saved. Sync when you’re ready.');
  });
}
function baseUrl() { return (config.url || location.origin).replace(/\/$/,''); }
async function request(path, options = {}) {
  const controller = new AbortController(); const timer = setTimeout(()=>controller.abort(), 10000);
  try {
    const response = await fetch(baseUrl()+path,{...options,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`} : {}),...options.headers},signal:controller.signal});
    let result; try { result = await response.json(); } catch { throw new Error('This address is not running the companion relay. Check connection settings.'); }
    if (!response.ok) { if(response.status===401){token='';sessionStorage.removeItem('companion-token');status=null;} throw new Error(result.error || 'The relay could not complete the request.'); }
    return result;
  } catch(error) { if(error.name==='AbortError') throw new Error('The relay took too long. Your itinerary is still saved on this phone.'); if(error instanceof TypeError) throw new Error('Cannot reach the relay. Check Wi-Fi, the server address, and browser permissions.'); throw error; } finally {clearTimeout(timer);}
}
function settings() {
  openDialog('Connect over Wi-Fi', `<p class="helper">Use the relay address and pairing code shown on the computer running the companion server. Keep the phone and relay on the same Wi-Fi for a local demo.</p><label for="server">Relay address</label><input id="server" name="server" type="url" required value="${escape(config.url || defaultRelay)}" placeholder="https://your-companion-relay.example" autocapitalize="off" spellcheck="false"><label for="code">Pairing code</label><input id="code" name="code" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" required autocomplete="off" placeholder="6-digit code"><p class="helper">The code links this browser to the relay. Device receipt is verified separately.</p><button class="primary" type="submit">Connect to relay</button>${token?'<button type="button" class="danger" data-action="disconnect">Disconnect this phone</button>':''}`,async data=>{
    const url = new URL(data.get('server')); if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||!['','/'].includes(url.pathname)) throw new Error('Use a plain HTTP or HTTPS relay address without a path.');
    if(location.protocol==='https:' && url.protocol==='http:') throw new Error('An HTTPS page needs an HTTPS relay. For a LAN demo, open the frontend from the relay’s HTTP address.');
    const button = $('#editor-form button[type=submit]'); button.disabled=true;button.textContent='Connecting…';
    const priorConfig=config, priorToken=token;
    try {config={url:url.origin};token='';const result=await request('/api/pair',{method:'POST',body:JSON.stringify({code:data.get('code')})}); if(typeof result.token!=='string'||!result.token) throw new Error('Unexpected relay response.'); token=result.token;sessionStorage.setItem('companion-token',token);localStorage.setItem('companion-connection',JSON.stringify(config));status=null;closeDialog();await refresh(false);message('Phone linked. Your companion must also connect to the relay.');}
    catch(error){config=priorConfig;token=priorToken;throw error;}finally{button.disabled=false;button.textContent='Connect to relay';}
  });
}
async function refresh(showError=true) {
  if(!token)return;
  try {
    const next=await request('/api/status');if(typeof next.online!=='boolean')throw new Error('Unexpected device status.');
    const before=syncState(trip,status);
    const changed=['online','deviceName','queuedRevision','ackRevision','ackAt','ackDestination'].some(key=>next[key]!==status?.[key]);
    status=next;
    if(before!=='synced'&&syncState(trip,status)==='synced'){statusMessage='Your companion received this itinerary.';statusError=false;toast(statusMessage);}
    if(changed&&(tab==='device'||tab==='trip'))render();
  }catch(error){const hadStatus=Boolean(status);status=null;if(showError)message(error.message,true);else if(hadStatus||!token){statusMessage=error.message;statusError=true;render();}}
}
async function sync() {
  if(busy)return;if(!token){settings();return;}
  busy=true;statusMessage='';render();const payload=structuredClone(trip);
  try {validateTrip(payload);const result=await request('/api/trip',{method:'PUT',body:JSON.stringify(payload)});if(result.revision!==payload.revision||result.status!=='queued')throw new Error('The relay did not confirm this itinerary. Please retry.');await refresh(false);message(syncState(trip,status)==='synced'?'Your companion received this itinerary.':'Sent to relay. Waiting for the companion’s receipt.');}catch(error){message(error.message,true);}finally{busy=false;render();}
}
function stopLocation() {if(locationWatch!==null)navigator.geolocation.clearWatch(locationWatch);locationWatch=null;render();}
function shareLocation() {
  if(locationWatch!==null){stopLocation();toast('Location sharing stopped.');return;}
  if(!token){settings();return;}
  if(!window.isSecureContext){toast('Location needs HTTPS on iPhone. Itinerary sync still works on local Wi-Fi.');return;}
  if(!navigator.geolocation){toast('This browser does not support location sharing.');return;}
  let lastSent=0;
  locationWatch=navigator.geolocation.watchPosition(async fix=>{
    position={lat:fix.coords.latitude,lng:fix.coords.longitude,accuracy:fix.coords.accuracy,timestamp:fix.timestamp};
    if($('#location-status'))$('#location-status').textContent=locationText();
    if(Date.now()-lastSent<10000)return;lastSent=Date.now();
    try{await request('/api/location',{method:'PUT',body:JSON.stringify(position)});}catch(error){toast(error.message);stopLocation();}
  },error=>{stopLocation();toast(error.code===1?'Location permission was denied. You can enable it in browser settings.':'Could not get a location fix. Please try outdoors.');},{enableHighAccuracy:true,maximumAge:10000,timeout:20000});render();
}
document.addEventListener('click', event=>{
  const button=event.target.closest('[data-action]');if(!button)return;
  const {action,id}=button.dataset;
  try {
    if(action==='tab'){location.hash=button.dataset.tab;return;}
    if(action==='day'){currentDay=Number(button.dataset.day);render();}
    if(action==='close')closeDialog();
    if(action==='edit-trip')editTrip();
    if(action==='new-trip')editTrip(true);
    if(action==='add-stop')editStop();
    if(action==='edit-stop')editStop(id);
    if(action==='done'){mutate(next=>{const s=next.stops.find(s=>s.id===id);s.done=!s.done;});toast('Visit updated on this phone. Sync when you’re ready.');}
    if(action==='delete-stop'){mutate(next=>{next.stops=next.stops.filter(s=>s.id!==id);});closeDialog();toast('Stop removed.');}
    if(action==='settings')settings();
    if(action==='sync')void sync();
    if(action==='refresh')void refresh();
    if(action==='location')shareLocation();
    if(action==='disconnect'){stopLocation();token='';status=null;sessionStorage.removeItem('companion-token');statusMessage='';closeDialog();render();toast('This phone is disconnected.');}
    if(action==='export'){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(trip,null,2)],{type:'application/json'}));link.download='travel-itinerary.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
  }catch(error){toast(error.message);}
});
document.addEventListener('change',event=>{if(event.target.id==='map-stop'){currentStop=event.target.value;render();}});
window.addEventListener('hashchange',()=>{tab=['trip','map','talk','device'].includes(location.hash.slice(1))?location.hash.slice(1):'trip';render();window.scrollTo(0,0);$('#main').focus({preventScroll:true});});
window.addEventListener('online',render);window.addEventListener('offline',render);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&locationWatch!==null){stopLocation();toast('Location sharing paused while the app is in the background.');}});
persist();render();if(token)void refresh(false);
setInterval(()=>{if(token&&!document.hidden&&!busy&&!$('#editor').open)void refresh(false);},5000);
