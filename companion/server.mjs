import { poses } from './mascot.mjs';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, extname } from 'node:path';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { validateTrip } from './model.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const safeEqual=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
export function createRelay({ pairingCode = String(randomInt(100000,1000000)), deviceToken = randomBytes(24).toString('hex'), allowedOrigin = process.env.ALLOWED_ORIGIN || '' } = {}) {
  const phones = new Map(), attempts = new Map();
  let trip = null, ackRevision = null, ackAt = null, ackDestination = null, lastSeen = 0, deviceName = null, location = null;
  const json=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  async function body(req) { let value='';for await(const chunk of req){value+=chunk;if(Buffer.byteLength(value)>200000)throw new Error('Request is too large.');}try{return JSON.parse(value);}catch{throw new Error('Expected JSON.');} }
  const server = http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
    const url=new URL(req.url,'http://localhost');
    if(url.pathname.startsWith('/api/')) {
      const origin=req.headers.origin;
      const sameOrigin=origin===`http://${req.headers.host}`||origin===`https://${req.headers.host}`;
      if(origin&&!sameOrigin&&origin!==allowedOrigin){json(res,403,{error:'This frontend origin is not allowed by the relay.'});return;}
      if(origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');res.setHeader('Access-Control-Allow-Headers','Content-Type, Authorization');res.setHeader('Access-Control-Allow-Methods','GET, POST, PUT, OPTIONS');}
      if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
      const bearer=req.headers.authorization?.replace(/^Bearer /,'') || '';
      const isDevice=safeEqual(bearer,deviceToken);
      const isPhone=phones.has(bearer)&&phones.get(bearer)>Date.now();
      try {
        if(req.method==='POST'&&url.pathname==='/api/pair'){
          const ip=req.socket.remoteAddress;const recent=(attempts.get(ip)||[]).filter(t=>Date.now()-t<60000);attempts.set(ip,recent);
          if(recent.length>=5){json(res,429,{error:'Too many pairing attempts. Wait a minute and retry.'});return;}
          recent.push(Date.now());const data=await body(req);
          if(!safeEqual(data.code,pairingCode)){json(res,401,{error:'That pairing code did not match.'});return;}
          const token=randomBytes(24).toString('hex');phones.set(token,Date.now()+12*60*60*1000);json(res,200,{token});return;
        }
        if(url.pathname.startsWith('/api/device/')) {
          if(!isDevice){json(res,401,{error:'Device authentication required.'});return;}
          if(req.method==='GET'&&url.pathname==='/api/device/trip'){
            lastSeen=Date.now();deviceName=String(req.headers['x-device-name']||'ESP-Mosaico').slice(0,80);
            json(res,200,{trip,location:location&&Date.now()-location.timestamp<60000?location:null});return;
          }
          if(req.method==='POST'&&url.pathname==='/api/device/ack'){
            const data=await body(req);
            if(!trip||data.revision!==trip.revision){json(res,409,{error:'This revision is no longer the active trip. Fetch the newest trip.'});return;}
            lastSeen=Date.now();ackRevision=trip.revision;ackDestination=trip.destination;ackAt=new Date().toISOString();json(res,200,{status:'received',revision:ackRevision});return;
          }
          json(res,404,{error:'Unknown device endpoint.'});return;
        }
        if(!isPhone){json(res,401,{error:'Pair this phone with the relay first. Sessions expire after 12 hours.'});return;}
        if(req.method==='GET'&&url.pathname==='/api/status'){
          json(res,200,{online:Date.now()-lastSeen<15000,deviceName,lastSeen:lastSeen?new Date(lastSeen).toISOString():null,queuedRevision:trip?.revision||null,ackRevision,ackAt,ackDestination});return;
        }
        if(req.method==='PUT'&&url.pathname==='/api/trip'){
          const next=validateTrip(await body(req));
          if(trip?.revision===next.revision&&JSON.stringify(trip)!==JSON.stringify(next)){json(res,409,{error:'A revision cannot identify two different itineraries.'});return;}
          trip=next;json(res,202,{status:'queued',revision:trip.revision});return;
        }
        if(req.method==='PUT'&&url.pathname==='/api/location'){
          const next=await body(req);
          if(!Number.isFinite(next.lat)||Math.abs(next.lat)>90||!Number.isFinite(next.lng)||Math.abs(next.lng)>180||!Number.isFinite(next.accuracy)||next.accuracy<0||!Number.isFinite(next.timestamp)||Math.abs(Date.now()-next.timestamp)>120000)throw new Error('Invalid or stale location.');
          location={lat:next.lat,lng:next.lng,accuracy:next.accuracy,timestamp:next.timestamp};json(res,200,{status:'accepted'});return;
        }
        json(res,404,{error:'Unknown endpoint.'});
      }catch(error){json(res,400,{error:error.message});}
      return;
    }
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    const publicFiles=new Set(['/','/index.html','/app.css','/app.mjs','/model.mjs','/bluetooth.mjs','/sw.mjs','/services.mjs','/vendor/agora-rtc-4.24.10.mjs','/manifest.webmanifest','/assets/wandee-logo.png','/mascot.mjs',...Object.values(poses).map(([asset])=>'/assets/poses/'+asset+'.png')]);
    if(!publicFiles.has(url.pathname)){res.writeHead(404);res.end('Not found');return;}
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    try{const content=await readFile(resolve(root,file));const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.webmanifest':'application/manifest+json','.png':'image/png'};res.writeHead(200,{'Content-Type':mime[extname(file)],'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:content);}catch{res.writeHead(404);res.end('Not found');}
  });
  return {server,pairingCode,deviceToken};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const relay=createRelay();const port=Number(process.env.PORT||8787);
  relay.server.listen(port,'0.0.0.0',()=>{
    console.log(`Travel companion: http://localhost:${port}`);
    for(const addresses of Object.values(networkInterfaces()))for(const a of addresses||[])if(a.family==='IPv4'&&!a.internal)console.log(`iPhone on the same Wi-Fi: http://${a.address}:${port}`);
    console.log(`Pairing code: ${relay.pairingCode}`);
    console.log(`Device token (local demo credential): ${relay.deviceToken}`);
    console.log('Relay state is in memory. Restarting requires pairing and syncing again.');
    console.log('For a simulated device, set DEVICE_TOKEN to the token above and run node companion/device-simulator.mjs.');
  });
}
