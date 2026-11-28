const CACHE = 'wandee-mobile-3';
const FILES = ['./services.mjs?v=wandee-api-2','./','./index.html','./app.css?v=wandee-mobile-3','./app.mjs?v=wandee-mobile-3','./model.mjs?v=wandee-api-2','./bluetooth.mjs?v=wandee-ble-1','./manifest.webmanifest?v=wandee-mobile-3','./assets/wandee-logo.png?v=transparent-2','./mascot.mjs?v=wandee-mobile-3','./assets/poses/idle.png?v=transparent-2'];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES).then(()=>self.skipWaiting()))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('wandee-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch', event => {
 const url=new URL(event.request.url);
 if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(new URL('./',self.location).pathname))return;
 if(event.request.mode==='navigate'){
  event.respondWith(fetch(event.request).catch(()=>caches.match('./index.html')));return;
 }
 // Cache poses on demand so a first visit does not download the entire collection.
 if(url.pathname.startsWith(new URL('./assets/poses/',self.location).pathname) && url.pathname.endsWith('.png')){
  event.respondWith(caches.open(CACHE).then(async cache=>{
   const cached=await cache.match(event.request);if(cached)return cached;
   const response=await fetch(event.request);if(response.ok)await cache.put(event.request,response.clone());return response;
  }));return;
 }
 if(!FILES.some(file=>new URL(file,self.location).href===url.href))return;
 event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
});
