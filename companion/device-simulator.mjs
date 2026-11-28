// Explicit simulator: receives and acknowledges a trip; does not emulate maps, audio, or firmware.
const base = (process.env.RELAY_URL || 'http://localhost:8787').replace(/\/$/,'');
const token = process.env.DEVICE_TOKEN;
if(!token) {console.error('Set DEVICE_TOKEN to the credential printed by the relay.');process.exit(1);}
const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json','X-Device-Name':'Demo simulator (not hardware)'};
let revision=null;
async function poll(){
  try{
    const response=await fetch(`${base}/api/device/trip`,{headers,signal:AbortSignal.timeout(5000)});
    if(!response.ok)throw new Error(`Relay returned ${response.status}`);
    const {trip}=await response.json();
    if(trip&&trip.revision!==revision){
      const ack=await fetch(`${base}/api/device/ack`,{method:'POST',headers,body:JSON.stringify({revision:trip.revision}),signal:AbortSignal.timeout(5000)});
      if(!ack.ok)throw new Error(`Receipt returned ${ack.status}`);
      revision=trip.revision;console.log(`SIMULATOR received ${trip.destination}: ${trip.stops.length} stops, revision ${revision}`);
    }
  }catch(error){console.error(error.message);}
}
console.log('Demo simulator running. No physical device is connected by this process.');
await poll();setInterval(poll,3000);
