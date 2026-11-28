import { WandeeBluetooth, bluetoothSupport } from './bluetooth.mjs?v=wandee-ble-1';
import { STORAGE_KEY, categories, uid, sampleTrip, validateTrip, dayStops, dateForDay, mapLink, tripProgress, nextAction } from './model.mjs?v=wandee-planning-1';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let trip;
try { trip = validateTrip(JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch { trip = sampleTrip(); }
const ble = new WandeeBluetooth({ onChange: () => render() });
let currentDay = 1, currentStop = '', busy = false, statusMessage = '', statusError = false;
let tab = ['trip','map','talk','device'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'trip';
const bluetoothIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m7 7 10 10-5 5V2l5 5L7 17"/></svg>';
const icons = {'Explore':'⌘','Food & drink':'♧','Stay':'⌂','Transport':'⇄','Meeting':'◷'};
const shortDate = d => d.toLocaleDateString('en-GB', {day:'numeric', month:'short'});
function persist() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(trip)); return true; } catch { toast('Phone storage is unavailable. Export your trip to keep a copy.'); return false; } }
function mutate(change) { const next = structuredClone(trip); change(next); next.revision = uid(); next.sample = false; validateTrip(next); trip = next; statusMessage='';statusError=false;persist(); render(); }
function toast(message) { $('#toast').textContent = message; $('#toast').classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => $('#toast').classList.remove('show'), 5000); }
function message(text, error = false) { statusMessage = text; statusError = error; render(); }
function stateCopy() {
  if (bluetoothSupport()) return {label:'Bluetooth unavailable',text:bluetoothSupport()};
  if (ble.connecting) return {label:'Connecting over Bluetooth',text:'Select your device in the browser’s Bluetooth chooser.'};
  if (!ble.connected) return {label:'Bluetooth disconnected',text:'Connect ESP-MOSAICO running compatible Wandee BLE firmware.'};
  if (busy) return {label:'Sending itinerary',text:'Keep this page open while the device stores the itinerary and returns its receipt.'};
  if (ble.receipt?.revision === trip.revision) return {label:'Received by companion',text:'The connected device acknowledged this itinerary.'};
  return {label:'Ready to send over Bluetooth',text:'Your plan is saved on this phone. Send it to your connected companion.'};
}
function syncCard() {
 const s=stateCopy(); return `<section class="sync-card"><div class="sync-heading">${bluetoothIcon}<h3>${s.label}</h3></div><p>${escape(s.text)}</p><button class="primary" data-action="${ble.connected?'sync':'connect'}" ${busy||ble.connecting||bluetoothSupport()?'disabled':''}>${busy?'Waiting for receipt…':ble.connecting?'Connecting…':ble.connected?'Send itinerary':'Connect Bluetooth'}</button><button class="text-button" data-action="settings">Bluetooth setup and resources</button><p class="status-text ${statusError?'error':''}" role="status">${escape(statusMessage)}</p></section>`;
}
function skyline() { return `<svg viewBox="0 0 600 280" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="600" height="280" fill="#dce3d7"/><circle cx="490" cy="64" r="36" fill="#f3d6a7"/><path d="M0 218Q170 185 330 230T600 225V280H0Z" fill="#c1d2c7"/><path d="M0 258Q230 210 600 256" fill="none" stroke="#f9f6ec" stroke-width="3"/><g fill="#adbdae"><path d="M300 212v-75h32v75M340 220V103h24v117M373 224V76l20-14v162M405 225V122h28v103M452 228V87h32v141M506 230V145h43v85"/><path d="M375 76v-8l18-14v8M463 87V58h9v29"/></g><g stroke="#758e7a" fill="#b5c4af"><path d="M520 223 532 78l12 145M538 68V24" stroke-width="3"/><circle cx="538" cy="94" r="16"/><circle cx="538" cy="160" r="24"/><path d="M512 223h52" stroke-width="4"/></g><path d="m270 210 8-36 9 36M289 214l9-30 8 30" stroke="#7d9982" fill="#7d9982"/></svg>`; }
function stopCard(stop) { return `<article class="stop-card ${stop.done?'done':''}"><div class="stop-icon" aria-hidden="true">${icons[stop.category]}</div><div><div class="stop-meta"><span>${escape(stop.time)} · ${escape(stop.category)}</span>${stop.done?'<span>Visited</span>':''}</div><h3>${escape(stop.name)}</h3>${stop.notes?`<p class="stop-note">${escape(stop.notes)}</p>`:''}<div class="stop-actions"><a href="${escape(mapLink(stop,trip.destination,true))}" target="_blank" rel="noopener">Directions ↗</a><button data-action="done" data-id="${escape(stop.id)}">${stop.done?'Undo visit':'Mark visited'}</button><button class="edit-stop" data-action="edit-stop" data-id="${escape(stop.id)}" aria-label="Edit ${escape(stop.name)}">Edit</button></div></div></article>`; }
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
  return `<div class="eyebrow">Find your way</div><h1>A little closer<br>to somewhere new.</h1><p class="intro">Explore your stops in ${escape(trip.destination)}.</p>${stops.length?`<label for="map-stop">Choose a stop</label><select id="map-stop" class="map-select">${stops.map(s=>`<option value="${escape(s.id)}" ${s.id===selected.id?'selected':''}>Day ${s.day} · ${escape(s.time)} · ${escape(s.name)}</option>`).join('')}</select>${hasCoordinates?`<iframe class="map-frame" title="OpenStreetMap showing ${escape(selected.name)}" src="${escape(url)}" loading="lazy" referrerpolicy="no-referrer"></iframe><p class="helper">Map data © OpenStreetMap contributors. The pin shows the saved coordinates. Directions open in Apple Maps.</p>`:'<div class="empty">Add coordinates to show this stop here, or open its address in Maps.</div>'}<section class="panel"><span class="pill teal">Day ${selected.day} · ${escape(selected.time)}</span><h2 style="margin-top:15px">${escape(selected.name)}</h2><p>${escape(selected.address || trip.destination)}</p><a class="primary" href="${escape(mapLink(selected,trip.destination,true))}" target="_blank" rel="noopener">Walking directions ↗</a><button class="text-button" data-action="edit-stop" data-id="${escape(selected.id)}">Edit stop and map pin</button></section>`:'<div class="empty">Add a stop to your itinerary to start exploring.</div><button class="add-stop" data-action="add-stop">＋ Add a stop</button>'}<section class="panel"><h3>Location sharing</h3><p>Live location transfer is not included in the Bluetooth itinerary protocol. Saved map pins are included when you send your itinerary.</p></section>`;
}
function renderDevice() {
  const s = stateCopy(), receipt = ble.receipt;
  const link = (url, title, detail) => `<a class="resource-link" href="${url}" target="_blank" rel="noopener"><strong>${title}</strong><span>${detail}</span></a>`;
  return `<div class="eyebrow">Your Wandee companion</div><h1>ESP-MOSAICO.<br>Now via Bluetooth.</h1><p class="intro">Connect directly from a supported browser. No Wi-Fi relay or pairing code is used by Wandee.</p>
  <section class="panel"><h2>Bluetooth connection</h2><dl class="details"><div><dt>Status</dt><dd>${ble.connecting?'Connecting':ble.connected?'Connected over BLE':'Not connected'}</dd></div><div><dt>Selected device</dt><dd>${escape(ble.device?.name || 'None selected')}</dd></div><div><dt>Itinerary</dt><dd>${escape(s.label)}</dd></div></dl>
  <p>${escape(bluetoothSupport() || 'Web Bluetooth is available in this browser. Turn on Bluetooth and keep your device nearby.')}</p>
  <div class="button-stack"><button class="primary" data-action="connect" ${ble.connected||busy||ble.connecting||bluetoothSupport()?'disabled':''}>${ble.connecting?'Connecting…':'Connect Bluetooth'}</button><button class="secondary" data-action="sync" ${!ble.connected||busy?'disabled':''}>${busy?'Waiting for device receipt…':'Send itinerary'}</button>${ble.connected?'<button class="text-button" data-action="disconnect">Disconnect Bluetooth</button>':''}</div><p class="status-text ${statusError?'error':''}" role="status">${escape(statusMessage)}</p>
  <div class="notice"><strong>Compatible firmware required</strong><br>This frontend uses Wandee’s custom BLE itinerary service. Stock Mosaico IDEAs and the MyBot demo are not confirmed to implement it. If no device appears, the matching firmware must be installed by the hardware team. A Bluetooth speaker connection cannot transfer an itinerary.</div></section>
  <section class="panel"><h2>Last itinerary received</h2>${receipt?`<dl class="details"><div><dt>Device</dt><dd>${escape(receipt.deviceName)}</dd></div><div><dt>Destination</dt><dd>${escape(receipt.destination)}</dd></div><div><dt>Receipt observed</dt><dd>${escape(new Date(receipt.at).toLocaleString())}</dd></div><div><dt>Revision</dt><dd>${escape(receipt.revision)}</dd></div></dl><p>${receipt.revision===trip.revision?'Receipt matches your current plan.':'Your plan has changed since this receipt. Send the updated itinerary.'} ${ble.connected?'':'The device is now disconnected.'}</p>`:'<p>No Bluetooth receipt yet. A transfer is confirmed only when the device acknowledges the matching itinerary revision.</p>'}<p class="helper">Receipts are kept for this page session and cleared when selecting a device. They do not come from the old Wi-Fi relay.</p></section>
  <section class="panel device-setup"><h2>Bluetooth setup</h2><ol><li><strong>Use a supported browser.</strong><p>Open this HTTPS site in Chrome on Android or supported desktop Chrome/Edge. Standard iPhone Safari does not support Web Bluetooth. The browser opens the Bluetooth device chooser when you connect.</p></li><li><strong>Prepare the device.</strong><p>Ask the hardware team to install firmware implementing the Wandee BLE service and enable its advertising. Power on ESP-MOSAICO and enable Bluetooth on your phone or computer.</p></li><li><strong>Select and connect.</strong><p>Press Connect Bluetooth and select the nearby device in the browser chooser. Wandee checks its protocol before enabling transfer.</p></li><li><strong>Send and confirm.</strong><p>Press Send itinerary and keep the page open and device nearby until Last itinerary received shows your destination. Reconnect and resend after a disconnect.</p></li></ol><p class="helper">Bluetooth carries itinerary data only. Maps and cloud voice services still require internet; this does not convert Agora RTC into Bluetooth audio.</p></section>
  <section class="panel"><h2>APIs, firmware &amp; handbook</h2><p>The handbook links to Agora services and Mosaico device tools. Web Bluetooth powers this page’s direct connection; Agora RTC and conversational AI are separate integrations. Compatible Wandee BLE firmware is still required.</p>
  ${link('https://mosaico.ai/en/guide','Official Mosaico guide','Hardware buttons and getting started')}
  ${link('https://mosaico.ai/en/software','IDEA Center','Browse device apps and installation codes')}
  ${link('https://mosaico.ai/en/firmware','Official firmware updater','USB tool · review backup and installation instructions')}
  ${link('https://mosaico.ai/en/guide/develop','Develop a Mosaico IDEA','Build and install .irisfw packages')}
  ${link('https://github.com/qiuyanli1990/mosaico-BotStation','MyBot demo source','Handbook example · its documented voice setup uses Wi-Fi')}
  ${link('https://mybot.sg3.agoralab.co/','MyBot demo console','External service listed in the handbook')}
  ${link('https://www.canva.com/design/DAHaZPA1tVw/9AQni-Er5oBlhfzI521caQ/view#7','Participant handbook','Starter kit and resources · page 7')}
  <details class="developer-resources"><summary>For the hardware team</summary><p>The Wandee BLE protocol is a project contract, not a factory Mosaico API. Implement and validate it on the actual board before claiming hardware support.</p>
  ${link('https://github.com/nahiphog/AgoraHackathon/blob/main/companion/BLUETOOTH.md','Wandee BLE contract','Service IDs, packet framing and receipt semantics')}
  ${link('https://github.com/nahiphog/AgoraHackathon/tree/main/esp-mosaico-agora','Repository Agora integration','Voice provider source · separate from BLE itinerary transfer')}
  ${link('https://docs.agora.io/en/','Agora documentation','RTC and Conversational AI')}
  ${link('https://console.agora.io','Agora console','Project configuration')}
  ${link('https://github.com/AgoraIO-Conversational-AI/agent-samples','Voice agent samples','Handbook starter repository')}
  </details></section><section class="panel"><h3>Keep a copy of your plan</h3><p>Trip editing and export work without a device. A new itinerary replaces the device’s active trip only after it validates and stores the transfer.</p><button class="secondary" data-action="export">Export itinerary</button></section>`;
}
function renderTalk() { return `<div class="eyebrow">Good company, wherever you go</div><h1>The world has stories.<br>Bring your questions.</h1><div class="talk-orbit" aria-hidden="true"><svg viewBox="0 0 64 64"><path d="M12 27v10m8-18v26m8-33v40m8-35v30m8-23v16m8-10v4" stroke-linecap="round"/></svg></div><div class="center"><h2>Conversation lives on your companion.</h2><p class="intro">Send your itinerary over Bluetooth once compatible firmware is installed.</p></div><div class="prompts"><div class="prompt">“What’s interesting around here?”<small>Discover the stories behind a place.</small></div><div class="prompt">“Can we take a break?”<small>Make room for a slower afternoon.</small></div><div class="prompt">“What does this sign say?”<small>Translation is planned for the camera experience.</small></div></div><div class="notice">Voice and translation are not connected in this frontend yet. Agora integration will be handled by the companion’s voice service.</div><button class="primary" style="margin-top:20px" data-action="tab" data-tab="device">View companion</button>`; }
function render() {
  $('#main').innerHTML = ({trip:renderTrip,map:renderMap,talk:renderTalk,device:renderDevice})[tab]();
  document.querySelectorAll('.bottom-nav button').forEach(button => { if(button.dataset.tab===tab) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current'); });
  $('#connection-summary').textContent = ble.connected ? 'Companion connected · Bluetooth' : ble.connecting ? 'Connecting Bluetooth…' : 'Bluetooth companion · not connected';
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
function settings() {
  if (tab === 'device') { $('#main').focus({preventScroll:true}); return; }
  location.hash = 'device';
}
async function connectBluetooth() {
  if (busy || ble.connecting || ble.connected) return;
  const unsupported = bluetoothSupport();
  if (unsupported) { message(unsupported, true); return; }
  statusMessage=''; statusError=false;
  try { await ble.connect(); message('Bluetooth connected. You can now send your itinerary.'); }
  catch(error) { message(error.message || 'Could not connect over Bluetooth.', true); }
}
async function sync() {
  if (busy || ble.connecting) return;
  if (!ble.connected) { settings(); return; }
  const payload = structuredClone(trip); validateTrip(payload);
  busy=true; statusMessage='Sending over Bluetooth. Waiting for the device receipt.'; statusError=false; render();
  try { await ble.sendTrip(payload); message(payload.revision === trip.revision ? 'Your companion acknowledged this itinerary.' : 'The device received the earlier revision. Send your latest edits when ready.'); }
  catch(error) { message(error.message || 'Bluetooth transfer failed. No receipt confirmed.', true); }
  finally { busy=false; render(); }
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
    if(action==='connect')void connectBluetooth();
    if(action==='sync')void sync();
    if(action==='disconnect'){ble.disconnect();message('Bluetooth disconnected. Your trip is still saved on this phone.');}
    if(action==='export'){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(trip,null,2)],{type:'application/json'}));link.download='travel-itinerary.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
  }catch(error){toast(error.message);}
});
document.addEventListener('change',event=>{if(event.target.id==='map-stop'){currentStop=event.target.value;render();}});
window.addEventListener('hashchange',()=>{tab=['trip','map','talk','device'].includes(location.hash.slice(1))?location.hash.slice(1):'trip';render();window.scrollTo(0,0);$('#main').focus({preventScroll:true});});
window.addEventListener('online',render);window.addEventListener('offline',render);
persist();render();
