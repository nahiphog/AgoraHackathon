import { setPose, createMascotController } from './mascot.mjs?v=wandee-mobile-3';
import { WandeeServices } from './services.mjs?v=wandee-api-2';
import { WandeeBluetooth, bluetoothSupport } from './bluetooth.mjs?v=wandee-ble-1';
import { STORAGE_KEY, categories, uid, sampleTrip, validateTrip, dayStops, dateForDay, mapLink, tripProgress, nextAction } from './model.mjs?v=wandee-api-2';

const $ = selector => document.querySelector(selector);
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let savedAt;
try { savedAt = localStorage.getItem(STORAGE_KEY + '-saved-at'); } catch {}
let trip;
try { trip = validateTrip(JSON.parse(localStorage.getItem(STORAGE_KEY))); } catch { trip = sampleTrip(); }
const mascotState = createMascotController({ onPose: pose => {
 document.querySelectorAll('[data-mascot], .brand-logo').forEach(image => setPose(image, pose));
} });
let lastMascotError = '';
const ble = new WandeeBluetooth({ onChange: () => render() });
let currentDay = 1, currentStop = '', busy = false, statusMessage = '', statusError = false;
const route = () => ({map:'trip',talk:'live',device:'companion'}[location.hash.slice(1)] || (['home','trip','live','camera','companion'].includes(location.hash.slice(1)) ? location.hash.slice(1) : 'home'));
let tab = route(), detailOpen = false, cameraMode = 'photo', cameraStream = null, cameraUrl = '', cameraError = '', cameraPending = false, cameraGeneration = 0;
let offlineReady = false;
const services = new WandeeServices({onChange:()=>render()});
let photoBlob=null, translation=null, translating=false, translationError='', translationAbort=null, targetLanguage='English';
function cancelTranslation(){translationAbort?.abort();translationAbort=null;translating=false;}
function accessDialog(){openDialog('Private demo access', '<p class="helper">Enter the access code supplied by the site owner. This is not an Agora or OpenAI API key. It stays in memory until this page closes or reloads.</p><label for="access-code">Demo access code</label><input id="access-code" name="code" type="password" autocomplete="off" minlength="32" maxlength="256" required><button class="primary" type="submit">Use access code</button>',data=>{services.access=data.get('code').trim();closeDialog();render();toast('Access code set for this page session.');});}
function serviceSetup(){return '<section class="panel"><h2>Online services</h2><dl class="details"><div><dt>Live voice</dt><dd>'+escape(services.label('voice'))+'</dd></div><div><dt>Sign translation</dt><dd>'+escape(services.label('translation'))+'</dd></div><div><dt>Demo access</dt><dd>'+(services.access?'Code entered · not yet verified':'Code required')+'</dd></div></dl><p>'+escape(services.healthError || 'Provider configuration is separate from Bluetooth. A configured service is not an active session.')+'</p><button class="secondary" data-action="access">Enter demo access code</button>'+(services.access?'<button class="text-button" data-action="clear-access">Forget access code</button>':'')+'<button class="text-button" data-action="check-services">Refresh service status</button><details><summary>Owner setup requirements</summary><p>Add these server secrets in the AgoraHackathon Supabase project. Never enter provider keys on this page.</p><ul>'+[...new Set([...(services.health?.voice?.missing || []),...(services.health?.translation?.missing || [])])].map(key=>'<li><code>'+escape(key)+'</code></li>').join('')+'</ul><a href="https://github.com/nahiphog/AgoraHackathon/blob/main/companion-api/README.md" target="_blank" rel="noopener">Backend setup guide ↗</a></details></section>';}
async function translatePhoto(){
 if(translating||!photoBlob)return;
 if(!services.access){accessDialog();return;}
 cancelTranslation();const controller=new AbortController();translationAbort=controller;translating=true;translation=null;translationError='';render();
 try{const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('Could not read photo.'));reader.readAsDataURL(photoBlob);});if(controller.signal.aborted)return;const result=await services.translate(image,targetLanguage,AbortSignal.any([controller.signal,AbortSignal.timeout(35000)]));if(!controller.signal.aborted){translation=result;mascotState.react(result.readable?'happy':'surprised');}}
 catch(error){if(!controller.signal.aborted)translationError=error.message;}
 finally{if(translationAbort===controller){translating=false;translationAbort=null;render();}}
}
function renderTranslation(){return '<section class="panel"><h2>Sign translation</h2><p class="pill">'+escape(services.label('translation'))+'</p><label for="target-language">Translate into</label><select id="target-language" '+(translating?'disabled':'')+'>'+['English','Malay','Chinese','Japanese','Korean','Thai','Spanish','French'].map(lang=>'<option '+(lang===targetLanguage?'selected':'')+'>'+lang+'</option>').join('')+'</select><p>Translate sends only this captured photo to OpenAI through our server. No continuous upload.</p><button class="primary" data-action="translate" '+(!photoBlob||translating||!services.health?.translation?.configured?'disabled':'')+'>'+(translating?'Translating…':'Translate captured sign')+'</button>'+(translating?'<button class="text-button" data-action="cancel-translation">Cancel</button>':'')+'<p role="status" class="status-text error">'+escape(translationError)+'</p>'+(translation?translation.readable?'<h3>Original · '+escape(translation.sourceLanguage)+'</h3><p class="preserve-lines">'+escape(translation.originalText)+'</p><h3>'+escape(translation.targetLanguage)+'</h3><p class="preserve-lines">'+escape(translation.translatedText)+'</p><p class="helper">'+escape(translation.source)+' · AI translation; check important signs.</p>':'<p>No readable text found. Retake a closer, sharper photo.</p>':'<p class="helper">'+(photoBlob?'Your photo is ready.':'Capture one photo to begin.')+'</p>')+'<button class="text-button" data-action="settings">Service setup</button></section>';}

const mascot = () => '<button type="button" class="mascot-pat" data-action="pat" aria-label="Pat Wandee"><img class="mascot" data-mascot src="assets/poses/idle.png?v=transparent-2" alt="Wandee — idle" width="185" height="206"></button>';
const selectedStop = () => trip.stops.find(s=>s.id===currentStop) || nextAction(trip,currentDay).stop || dayStops(trip,currentDay)[0];
const savedFact = stop => stop?.saved_fact ? '<blockquote class="saved-fact">'+escape(stop.saved_fact)+'</blockquote><p class="helper">Source: '+escape(stop.source || 'Not supplied — personal saved note')+'</p>' : '<p class="helper">No saved facts for this stop yet. Add a fact and its source in Edit stop.</p>';
const localStatus = () => '<p class="helper">'+(savedAt?'Saved in this browser · '+escape(new Date(savedAt).toLocaleString()):'Not yet saved in this browser')+'<br>'+(ble.receipt?.revision===trip.revision?'Device acknowledged this revision.':'Device receipt pending for this revision.')+' '+(offlineReady?'App available for offline reopening.':'Offline app cache not confirmed yet.')+'</p>';
function renderHome() {
 const next=nextAction(trip,currentDay);
 return '<section class="home-hub"><p class="eyebrow">'+escape(trip.destination)+' · Day '+currentDay+(trip.sample?' · Sample trip':'')+'</p><h1>A little company.<br>A world to explore.</h1>'+mascot()+'<p class="helper">Your plan, at your pace.</p></section><section class="next-action"><p class="eyebrow">Next up'+(next.stop?' · '+escape(next.stop.time):'')+'</p><h2>'+escape(next.stop?.name || (next.kind==='complete'?'A day well explored.':'Where shall we go?'))+'</h2><p>'+escape(next.stop?.address || 'Open your trip to plan the next adventure.')+'</p><button class="primary" data-action="'+(next.stop?'detail':'tab')+'" data-id="'+escape(next.stop?.id || '')+'" data-tab="trip">'+(next.stop?'Open next stop':'Open trip')+'</button></section><div class="quick-actions"><button class="secondary" data-action="tab" data-tab="camera">Camera</button><button class="secondary" data-action="ask" data-id="'+escape(next.stop?.id || '')+'">Ask Wandee Live</button></div><p class="helper center">Live voice · '+escape(services.label('voice'))+'<br>Sign translation · '+escape(services.label('translation'))+'</p>'+progressCard()+localStatus();
}
function renderDetail() {
 const stop=selectedStop(); if(!stop){detailOpen=false;return renderTrip();}
 return '<button class="text-button" data-action="back-trip">← Daily itinerary</button><p class="eyebrow">Day '+stop.day+' · '+escape(stop.time)+' · '+escape(stop.category)+'</p><h1>'+escape(stop.name)+'</h1><p class="intro">'+escape(stop.address || trip.destination)+'</p><section class="panel"><h2>Your notes</h2><p class="preserve-lines">'+escape(stop.notes || 'No notes yet.')+'</p><h3>Saved fact</h3>'+savedFact(stop)+'<div class="button-stack"><button class="primary" data-action="done" data-id="'+escape(stop.id)+'">'+(stop.done?'Undo visit':'Mark visited')+'</button><button class="secondary" data-action="ask" data-id="'+escape(stop.id)+'">Ask about this stop</button><button class="text-button" data-action="edit-stop" data-id="'+escape(stop.id)+'">Edit stop</button></div></section><section class="panel"><h2>Explore this stop</h2><p>Directions open in Maps and may need internet.</p><a class="primary" target="_blank" rel="noopener" href="'+escape(mapLink(stop,trip.destination,true))+'">Walking directions ↗</a>'+(stop.lat!==null?'<details><summary>Show saved map pin (internet required)</summary><iframe class="map-frame" loading="lazy" title="Map of '+escape(stop.name)+'" referrerpolicy="no-referrer" src="https://www.openstreetmap.org/export/embed.html?bbox='+(stop.lng-.012)+','+(stop.lat-.009)+','+(stop.lng+.012)+','+(stop.lat+.009)+'&layer=mapnik&marker='+stop.lat+','+stop.lng+'"></iframe><p class="helper">© OpenStreetMap contributors · saved coordinates</p></details>':'')+'</section>'+localStatus();
}
function renderLive() {
 const stop=services.context?.stop && (services.session||services.starting)?services.context.stop:selectedStop();if(stop)currentStop=stop.id;
 const active=!!services.session, pending=services.starting||services.ending;
 return '<p class="eyebrow">Ask Wandee Live</p><h1>A story at every stop.</h1><section class="context-card"><span class="eyebrow">Conversation context</span><h2>'+escape(stop?.name || 'No stop selected')+'</h2><p>'+escape(active?services.context.destination:trip.destination)+'</p><button class="text-button" data-action="tab" data-tab="trip">Choose a stop</button></section><div class="center">'+mascot()+'<p class="pill" role="status">'+escape(services.state==='inactive'?'Session inactive · '+services.label('voice'):services.state==='connected'?(services.muted?'Connected · microphone muted':'Connected · microphone on'):services.state)+'</p></div><p class="intro">Start shares microphone audio and this stop’s context with Agora and the configured AI providers. End or leaving Live stops the microphone. Sessions last up to 10 minutes.</p><p class="status-text error" role="status">'+escape(services.error)+'</p><section class="panel"><h2>Conversation</h2>'+(services.messages.length?services.messages.map(row=>'<div class="transcript"><strong>'+(row.role==='user'?'You':'Wandee')+'</strong><p class="preserve-lines">'+escape(row.text)+'</p></div>').join(''):'<p>No conversation yet.</p>')+'<p class="helper">'+(active&&!services.historyAvailable?'Transcript is not available yet. ':'')+'Transcript refreshes during the session. AI responses are not independently verified; saved sources appear below.</p></section><section class="panel"><h2>Saved knowledge</h2>'+savedFact(stop)+'</section><div class="live-controls"><button class="primary" data-action="start-live" '+(active||pending||!stop||!services.health?.voice?.configured?'disabled':'')+'>'+(services.starting?'Connecting…':'Start live')+'</button><div class="quick-actions"><button class="secondary" data-action="mute-live" '+(!active||pending?'disabled':'')+'>'+(services.muted?'Unmute':'Mute')+'</button><button class="secondary" data-action="end-live" '+(!active&&!services.starting||services.ending?'disabled':'')+'>End</button></div></div><button class="text-button" data-action="settings">Service setup and access</button>';
}
function stopCamera() { cameraGeneration++; cameraStream?.getTracks().forEach(track=>track.stop()); cameraStream=null; cameraPending=false; }
function clearPhoto(){ cancelTranslation();photoBlob=null;translation=null;translationError='';if(cameraUrl)URL.revokeObjectURL(cameraUrl);cameraUrl=''; }
function renderCamera(){return '<p class="eyebrow">A closer look</p><h1>Keep the moment.<br>Read the world.</h1><div class="mode-switch" aria-label="Camera mode"><button data-action="camera-mode" data-mode="photo" aria-pressed="'+(cameraMode==='photo')+'">Photo</button><button data-action="camera-mode" data-mode="translate" aria-pressed="'+(cameraMode==='translate')+'">Translate</button></div><div class="camera-view">'+(cameraUrl?'<img src="'+cameraUrl+'" alt="Your captured photo">':cameraStream?'<video id="camera-preview" autoplay muted playsinline aria-label="Local camera preview"></video>':'<div><span aria-hidden="true">◎</span><p>One moment at a time.</p><p class="helper">Camera starts only when you choose.</p></div>')+'</div><p class="status-text error" role="status">'+escape(cameraError)+'</p><div class="button-stack">'+(cameraUrl?'<button class="primary" data-action="retake">Retake</button><a class="secondary" download="wandee-photo.jpg" href="'+cameraUrl+'">Save photo</a>':cameraStream?'<button class="primary" data-action="capture">Capture one photo</button><button class="text-button" data-action="stop-camera">Stop camera</button>':'<button class="primary" data-action="start-camera" '+(cameraPending?'disabled':'')+'>'+(cameraPending?'Waiting for camera permission…':'Open camera')+'</button>')+'</div>'+(cameraMode==='translate'?renderTranslation():'')+'<p class="helper">Preview and capture stay on this device until you press Translate. Camera stops when you leave this screen or hide the page; unsaved photos are discarded when you leave.</p>';}

async function startCamera(){
 stopCamera();clearPhoto();cameraError='';cameraPending=true;const generation=cameraGeneration;render();
 try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('Camera access requires HTTPS and a supported browser.');const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});if(generation!==cameraGeneration||tab!=='camera'||document.hidden){stream.getTracks().forEach(t=>t.stop());return;}cameraStream=stream;cameraPending=false;render();}catch(error){if(generation!==cameraGeneration)return;cameraPending=false;cameraError=error.name==='NotAllowedError'?'Camera permission was denied. Allow camera access in your browser to try again.':error.message;render();}
}
async function capturePhoto(){const video=$('#camera-preview');if(!video?.videoWidth){toast('Wait for the camera preview before capturing.');return;}const generation=cameraGeneration;const canvas=document.createElement('canvas');const scale=Math.min(1,1600/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.9));if(generation!==cameraGeneration||tab!=='camera')return;if(!blob){toast('Photo capture failed. Please try again.');return;}clearPhoto();photoBlob=blob;cameraUrl=URL.createObjectURL(blob);stopCamera();render();}

const bluetoothIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m7 7 10 10-5 5V2l5 5L7 17"/></svg>';
const icons = {'Explore':'⌘','Food & drink':'♧','Stay':'⌂','Transport':'⇄','Meeting':'◷'};
const shortDate = d => d.toLocaleDateString('en-GB', {day:'numeric', month:'short'});
function persist() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(trip)); savedAt=new Date().toISOString(); localStorage.setItem(STORAGE_KEY+'-saved-at',savedAt); return true; } catch { savedAt=null; toast('Phone storage is unavailable. Export your trip to keep a copy.'); return false; } }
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
function stopCard(stop) { return `<article class="stop-card ${stop.done?'done':''}"><div class="stop-icon" aria-hidden="true">${icons[stop.category]}</div><div><div class="stop-meta"><span>${escape(stop.time)} · ${escape(stop.category)}</span>${stop.done?'<span>Visited</span>':''}</div><h3><button class="stop-title" data-action="detail" data-id="${escape(stop.id)}">${escape(stop.name)} <span aria-hidden="true">↗</span></button></h3>${stop.notes?`<p class="stop-note">${escape(stop.notes)}</p>`:''}<div class="stop-actions"><a href="${escape(mapLink(stop,trip.destination,true))}" target="_blank" rel="noopener">Directions ↗</a><button data-action="done" data-id="${escape(stop.id)}">${stop.done?'Undo visit':'Mark visited'}</button><button class="edit-stop" data-action="edit-stop" data-id="${escape(stop.id)}" aria-label="Edit ${escape(stop.name)}">Edit</button></div></div></article>`; }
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
  return `<p class="eyebrow">Your daily itinerary ${trip.sample?'· Sample trip':''}</p><div class="top-line"><h1>${escape(trip.destination)}</h1><button class="icon-button" data-action="edit-trip" aria-label="Edit trip details">✎</button></div><p class="intro">${escape(trip.country)} · ${shortDate(dateForDay(trip,1))} – ${shortDate(dateForDay(trip,trip.days))}</p>${progressCard()}<div class="section-heading"><h2>Daily itinerary</h2><button class="text-button" data-action="new-trip">New trip</button></div><div class="day-selector" aria-label="Trip day">${Array.from({length:trip.days},(_,i)=>`<button class="${i+1===currentDay?'active':''}" data-action="day" data-day="${i+1}" aria-pressed="${i+1===currentDay}">Day ${i+1}<small>${shortDate(dateForDay(trip,i+1))}</small><small>${tripProgress(trip,i+1).visited}/${tripProgress(trip,i+1).total} visited</small></button>`).join('')}</div>${nextActionCard()}<div class="day-summary"><h3>Day ${currentDay} · ${shortDate(dateForDay(trip,currentDay))}</h3><p>${daily.total ? `${daily.visited} of ${daily.total} visited · ${daily.remaining} left to explore` : 'No stops planned yet'}</p></div><div class="timeline">${dayStops(trip,currentDay).map(stopCard).join('')||'<div class="empty">A day with room to wander.<br>Add your first stop below.</div>'}</div><button class="add-stop" data-action="add-stop"><span aria-hidden="true">＋</span> Add a stop</button>${trip.sample?'<p class="helper">A sample Shanghai itinerary to get you started. Edit it or create your own trip. Times and stops are suggestions.</p>':''}${syncCard()}<p class="fine-print">One destination on your companion. Plenty of possibilities.</p>`;
}
function renderDevice() {
  const s = stateCopy(), receipt = ble.receipt;
  const link = (url, title, detail) => `<a class="resource-link" href="${url}" target="_blank" rel="noopener"><strong>${title}</strong><span>${detail}</span></a>`;
  return `<div class="eyebrow">Your Wandee companion</div><h1>Your companion,<br>ESP-MOSAICO.</h1><p class="intro">Connect directly from a supported browser. No Wi-Fi relay or pairing code is used by Wandee.</p>
  ${serviceSetup()}<section class="panel"><h2>Last saved trip</h2><p>${escape(trip.destination)} · ${trip.days} days</p>${localStatus()}</section><section class="panel"><h2>Bluetooth connection</h2><dl class="details"><div><dt>Status</dt><dd>${ble.connecting?'Connecting':ble.connected?'Connected over BLE':'Not connected'}</dd></div><div><dt>Selected device</dt><dd>${escape(ble.device?.name || 'None selected')}</dd></div><div><dt>Itinerary</dt><dd>${escape(s.label)}</dd></div></dl>
  <p>${escape(bluetoothSupport() || 'Web Bluetooth is available in this browser. Turn on Bluetooth and keep your device nearby.')}</p>
  <div class="button-stack"><button class="primary" data-action="connect" ${ble.connected||busy||ble.connecting||bluetoothSupport()?'disabled':''}>${ble.connecting?'Connecting…':'Connect Bluetooth'}</button><button class="secondary" data-action="sync" ${!ble.connected||busy?'disabled':''}>${busy?'Waiting for device receipt…':'Send itinerary'}</button>${ble.connected?'<button class="text-button" data-action="disconnect">Disconnect Bluetooth</button>':''}</div><p class="status-text ${statusError?'error':''}" role="status">${escape(statusMessage)}</p>
  <div class="notice"><strong>Compatible firmware required</strong><br>This frontend uses Wandee’s custom BLE itinerary service. Stock Mosaico IDEAs and the MyBot demo are not confirmed to implement it. If no device appears, the matching firmware must be installed by the hardware team. A Bluetooth speaker connection cannot transfer an itinerary.</div></section>
  <section class="panel"><h2>Last itinerary received</h2>${receipt?`<dl class="details"><div><dt>Device</dt><dd>${escape(receipt.deviceName)}</dd></div><div><dt>Destination</dt><dd>${escape(receipt.destination)}</dd></div><div><dt>Receipt observed</dt><dd>${escape(new Date(receipt.at).toLocaleString())}</dd></div><div><dt>Revision</dt><dd>${escape(receipt.revision)}</dd></div></dl><p>${receipt.revision===trip.revision?'Receipt matches your current plan.':'Your plan has changed since this receipt. Send the updated itinerary.'} ${ble.connected?'':'The device is now disconnected.'}</p>`:'<p>No Bluetooth receipt yet. A transfer is confirmed only when the device acknowledges the matching itinerary revision.</p>'}<p class="helper">Receipts are kept for this page session and cleared when selecting a device. They do not come from the old Wi-Fi relay.</p></section>
  <details class="panel device-setup"><summary>Bluetooth setup instructions</summary><ol><li><strong>Use a supported browser.</strong><p>Open this HTTPS site in Chrome on Android or supported desktop Chrome/Edge. Standard iPhone Safari does not support Web Bluetooth. The browser opens the Bluetooth device chooser when you connect.</p></li><li><strong>Prepare the device.</strong><p>Ask the hardware team to install firmware implementing the Wandee BLE service and enable its advertising. Power on ESP-MOSAICO and enable Bluetooth on your phone or computer.</p></li><li><strong>Select and connect.</strong><p>Press Connect Bluetooth and select the nearby device in the browser chooser. Wandee checks its protocol before enabling transfer.</p></li><li><strong>Send and confirm.</strong><p>Press Send itinerary and keep the page open and device nearby until Last itinerary received shows your destination. Reconnect and resend after a disconnect.</p></li></ol><p class="helper">Bluetooth carries itinerary data only. Maps and cloud voice services still require internet; this does not convert Agora RTC into Bluetooth audio.</p></details>
  <details class="panel"><summary>APIs, firmware &amp; handbook</summary><p>The handbook links to Agora services and Mosaico device tools. Web Bluetooth powers this page’s direct connection; Agora RTC and conversational AI are separate integrations. Compatible Wandee BLE firmware is still required.</p>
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
  </details></details><section class="panel"><h3>Keep a copy of your plan</h3><p>Trip editing and export work without a device. A new itinerary replaces the device’s active trip only after it validates and stores the transfer.</p><button class="secondary" data-action="export">Export itinerary</button></section>`;
}
function updateMascot() {
 const error = statusError ? statusMessage : tab==='live' ? services.error : tab==='camera' ? (cameraError || translationError) : '';
 if(error && error !== lastMascotError) mascotState.react('surprised');
 lastMascotError = error;
 mascotState.setContext({tab, busy: busy || translating || services.starting || services.ending || services.state==='reconnecting', connecting: ble.connecting,
 editing: $('#editor').open, voiceActive: !!services.session, muted: services.muted});
}
function render() {
  const focused=document.activeElement?.closest?.('#main [data-action]');
  const focusAction=focused?.dataset.action, focusId=focused?.dataset.id;
  $('#main').innerHTML = ({home:renderHome,trip:detailOpen?renderDetail:renderTrip,live:renderLive,camera:renderCamera,companion:renderDevice})[tab]();
  if(tab==='camera' && cameraStream && $('#camera-preview')) $('#camera-preview').srcObject=cameraStream;
  if(focusAction){const replacement=[...document.querySelectorAll('#main [data-action]')].find(button=>button.dataset.action===focusAction&&button.dataset.id===focusId);replacement?.focus({preventScroll:true});}
  document.querySelectorAll('.bottom-nav button').forEach(button => { if(button.dataset.tab===tab) button.setAttribute('aria-current','page'); else button.removeAttribute('aria-current'); });
  updateMascot();
  $('#connection-summary').textContent = (navigator.onLine?'':'Offline · ') + (ble.connected ? 'Companion connected · Bluetooth' : ble.connecting ? 'Connecting Bluetooth…' : 'Bluetooth · disconnected');
}
function openDialog(title, fields, onSubmit) {
  $('#dialog-title').textContent = title; $('#editor-form').innerHTML = fields + '<p id="form-error" class="status-text error" role="alert"></p>';
  $('#editor-form').onsubmit = async event => { event.preventDefault(); $('#form-error').textContent=''; try { await onSubmit(new FormData(event.target)); } catch(error) { $('#form-error').textContent=error.message;mascotState.react('surprised'); } };
  if (!$('#editor').open) $('#editor').showModal();
  updateMascot();
}
function closeDialog() { $('#editor').close(); updateMascot(); }
function editTrip(fresh = false) {
  const date = new Date(); const localDate = `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
  openDialog(fresh?'Where shall we go?':'Your trip details', `<label for="destination">Destination</label><input id="destination" name="destination" maxlength="120" required value="${fresh?'':escape(trip.destination)}" placeholder="e.g. Shanghai"><label for="country">Country or region</label><input id="country" name="country" maxlength="100" value="${fresh?'':escape(trip.country)}" placeholder="e.g. China"><div class="field-row"><div><label for="start">Start date</label><input id="start" name="start" type="date" required value="${fresh?localDate:trip.startDate}"></div><div><label for="days">Days</label><input id="days" name="days" type="number" min="1" max="30" required value="${fresh?3:trip.days}"></div></div>${fresh?'<p class="notice">This replaces the trip on this phone. Export your current trip first if you want to keep it. Your companion changes only after you sync.</p>':''}<button class="primary" type="submit">${fresh?'Create trip':'Save trip'}</button>`, data => {
    const days = Number(data.get('days'));
    if (!fresh && trip.stops.some(s=>s.day>days)) throw new Error('Move or remove stops outside the new trip length first.');
    mutate(next=>{next.destination = data.get('destination').trim(); next.country = data.get('country').trim(); next.startDate=data.get('start'); next.days=days; if(fresh){next.id=uid();next.stops=[];} });
    currentDay=1; currentStop=''; closeDialog(); render(); mascotState.react('happy');toast('Trip saved on this phone.');
  });
}
function editStop(id) {
  const existing = trip.stops.find(s=>s.id===id);
  const stop = existing || {name:'',address:'',notes:'',day:currentDay,time:'09:00',category:'Explore',lat:null,lng:null};
  openDialog(existing?'A little change of plans':'Add a place to your day', `<label for="name">Stop name</label><input id="name" name="name" required maxlength="160" value="${escape(stop.name)}" placeholder="e.g. A walk along the Bund"><label for="address">Address or place name for Maps</label><input id="address" name="address" maxlength="300" value="${escape(stop.address)}" placeholder="The Bund, Shanghai"><div class="field-row"><div><label for="day">Day</label><select id="day" name="day">${Array.from({length:trip.days},(_,i)=>`<option value="${i+1}" ${i+1===stop.day?'selected':''}>Day ${i+1}</option>`).join('')}</select></div><div><label for="time">Time</label><input id="time" name="time" type="time" required value="${stop.time}"></div></div><label for="category">Kind of stop</label><select id="category" name="category">${categories.map(c=>`<option ${c===stop.category?'selected':''}>${c}</option>`).join('')}</select><label for="notes">A note for your companion</label><textarea id="notes" name="notes" maxlength="1000" placeholder="Anything you’d like to remember?">${escape(stop.notes)}</textarea><label for="saved-fact">Saved fact (optional)</label><textarea id="saved-fact" name="saved_fact" maxlength="2000">${escape(stop.saved_fact || '')}</textarea><label for="fact-source">Fact source (optional)</label><input id="fact-source" name="source" maxlength="500" value="${escape(stop.source || '')}" placeholder="Source title or URL"><details style="margin-top:20px"><summary>Map pin coordinates (optional)</summary><p class="helper">Use WGS84 latitude and longitude. Without a pin, you can still open the address in Apple Maps.</p><div class="field-row"><div><label for="lat">Latitude</label><input id="lat" name="lat" type="number" step="any" min="-90" max="90" value="${stop.lat??''}"></div><div><label for="lng">Longitude</label><input id="lng" name="lng" type="number" step="any" min="-180" max="180" value="${stop.lng??''}"></div></div></details><button class="primary" type="submit">Save stop</button>${existing?`<button type="button" class="danger" data-action="delete-stop" data-id="${escape(id)}">Remove this stop</button>`:''}`,data=>{
    const updated = {saved_fact:data.get('saved_fact').trim(),source:data.get('source').trim(),id:existing?.id || uid(),done:existing?.done || false,name:data.get('name').trim(),address:data.get('address').trim(),notes:data.get('notes').trim(),day:Number(data.get('day')),time:data.get('time'),category:data.get('category'),lat:data.get('lat')===''?null:Number(data.get('lat')),lng:data.get('lng')===''?null:Number(data.get('lng'))};
    mutate(next=>{const index=next.stops.findIndex(s=>s.id===id); if(index>=0) next.stops[index]=updated;else next.stops.push(updated);}); currentDay=updated.day; currentStop=updated.id; closeDialog();render();mascotState.react('happy');toast('Stop saved. Sync when you’re ready.');
  });
}
function settings() {
  if (tab === 'companion') { $('#main').focus({preventScroll:true}); return; }
  location.hash = 'companion';
}
async function connectBluetooth() {
  if (busy || ble.connecting || ble.connected) return;
  const unsupported = bluetoothSupport();
  if (unsupported) { message(unsupported, true); return; }
  statusMessage=''; statusError=false;
  try { await ble.connect(); message('Bluetooth connected. You can now send your itinerary.');mascotState.react('happy'); }
  catch(error) { message(error.message || 'Could not connect over Bluetooth.', true); }
}
async function sync() {
  if (busy || ble.connecting) return;
  if (!ble.connected) { settings(); return; }
  const payload = structuredClone(trip); validateTrip(payload);
  busy=true; statusMessage='Sending over Bluetooth. Waiting for the device receipt.'; statusError=false; render();
  try { await ble.sendTrip(payload);mascotState.react('happy'); message(payload.revision === trip.revision ? 'Your companion acknowledged this itinerary.' : 'The device received the earlier revision. Send your latest edits when ready.'); }
  catch(error) { message(error.message || 'Bluetooth transfer failed. No receipt confirmed.', true); }
  finally { busy=false; render(); }
}
document.addEventListener('click', event=>{
  const button=event.target.closest('[data-action]');if(!button)return;
  const {action,id}=button.dataset;
  try {
    if(action==='pat'){mascotState.react('happy');return;}
    if(action==='access'){accessDialog();return;}
    if(action==='clear-access'){void services.end();services.access='';render();return;}
    if(action==='check-services'){void services.check();return;}
    if(action==='start-live'){if(!services.access){accessDialog();return;}const stop=selectedStop();if(stop)void services.start({tripId:trip.id,revision:trip.revision,destination:trip.destination,stop:structuredClone(stop)}).catch(error=>toast(error.message));return;}
    if(action==='mute-live'){void services.toggleMute().catch(error=>toast(error.message));return;}
    if(action==='end-live'){void services.end();return;}
    if(action==='translate'){void translatePhoto();return;}
    if(action==='cancel-translation'){cancelTranslation();render();return;}
    if(action==='detail'){currentStop=id;detailOpen=true;if(tab==='trip')render();else location.hash='trip';return;}
    if(action==='back-trip'){detailOpen=false;render();return;}
    if(action==='ask'){currentStop=id || selectedStop()?.id || '';location.hash='live';return;}
    if(action==='camera-mode'){if(button.dataset.mode!=='translate')cancelTranslation();cameraMode=button.dataset.mode;render();return;}
    if(action==='start-camera'||action==='retake'){void startCamera();return;}
    if(action==='capture'){void capturePhoto().catch(error=>toast(error.message));return;}
    if(action==='stop-camera'){stopCamera();render();return;}
    if(action==='tab'){detailOpen=false;if(tab===button.dataset.tab)render();else location.hash=button.dataset.tab;return;}
    if(action==='day'){currentDay=Number(button.dataset.day);render();}
    if(action==='close')closeDialog();
    if(action==='edit-trip')editTrip();
    if(action==='new-trip')editTrip(true);
    if(action==='add-stop')editStop();
    if(action==='edit-stop')editStop(id);
    if(action==='done'){mutate(next=>{const s=next.stops.find(s=>s.id===id);s.done=!s.done;});if(trip.stops.find(s=>s.id===id)?.done)mascotState.react('happy');toast('Visit updated on this phone. Sync when you’re ready.');}
    if(action==='delete-stop'){mutate(next=>{next.stops=next.stops.filter(s=>s.id!==id);});closeDialog();toast('Stop removed.');}
    if(action==='settings')settings();
    if(action==='connect')void connectBluetooth();
    if(action==='sync')void sync();
    if(action==='disconnect'){ble.disconnect();message('Bluetooth disconnected. Your trip is still saved on this phone.');}
    if(action==='export'){const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(trip,null,2)],{type:'application/json'}));link.download='travel-itinerary.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
  }catch(error){toast(error.message);}
});
document.addEventListener('change',event=>{if(event.target.id==='target-language'){targetLanguage=event.target.value;translation=null;render();}if(event.target.id==='map-stop'){currentStop=event.target.value;render();}});
window.addEventListener('hashchange',()=>{const next=route();if(next!=='live'&&(services.session||services.starting))void services.end();if(next!=='camera'){stopCamera();clearPhoto();}tab=next;render();window.scrollTo(0,0);$('#main').focus({preventScroll:true});});
window.addEventListener('online',render);window.addEventListener('offline',render);
if(!savedAt)persist();render();
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(services.session||services.starting)void services.end('Session ended while page was hidden.',true);stopCamera();if(tab==='camera')render();}});
window.addEventListener('pagehide',()=>{void services.end('',true);stopCamera();clearPhoto();});
if('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.mjs').then(()=>navigator.serviceWorker.ready).then(()=>{offlineReady=true;render();}).catch(()=>{});

void services.check();

$('#editor').addEventListener('close', updateMascot);
document.querySelector('.brand-logo').addEventListener('click', () => mascotState.react('happy'));
for(const type of ['pointerdown','keydown','input','scroll']) document.addEventListener(type, () => mascotState.activity(), {passive:true,capture:true});
document.addEventListener('visibilitychange', () => {if(!document.hidden)mascotState.activity();});
window.addEventListener('offline', () => mascotState.react('surprised'));
mascotState.activity();
