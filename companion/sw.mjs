const CACHE = 'wandee-api-2';
const FILES = ['./services.mjs?v=wandee-api-2','./','./index.html','./app.css?v=wandee-api-2','./app.mjs?v=wandee-api-2','./model.mjs?v=wandee-api-2','./bluetooth.mjs?v=wandee-ble-1','./manifest.webmanifest?v=wandee-api-2','./assets/wandee-logo.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('wandee-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', event => {
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL('./',self.location).pathname))return;
 if(event.request.mode==='navigate'){
  event.respondWith(fetch(event.request).catch(()=>caches.match('./index.html')));return;
 }
 if(!FILES.some(file=>new URL(file,self.location).href===url.href))return;
 event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
