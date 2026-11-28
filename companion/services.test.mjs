import test from 'node:test';
import assert from 'node:assert/strict';
import {WandeeServices} from './services.mjs';
const result=data=>new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}});
const context={tripId:'trip',revision:'v1',destination:'Shanghai',stop:{id:'stop',name:'Garden'}};
function mocks(){
 const events={},calls=[],track={closed:false,muted:false,close(){this.closed=true;},async setMuted(value){this.muted=value;}};
 const client={on(name,fn){events[name]=fn;},async join(){calls.push('join');},async publish(){calls.push('publish');},async leave(){calls.push('leave');}};
 const rtc={setLogLevel(){},async createMicrophoneAudioTrack(){return track;},createClient(){return client;}};
 const fetcher=async(url,options)=>{calls.push(url.split('/').at(-1));if(url.endsWith('/start'))return result({session:'signed-session',appId:'id',uid:1,agentUid:2,channel:'c',token:'token',expiresAt:Date.now()+600000});return result({stopped:true});};
 const services=new WandeeServices({fetcher,loadRtc:async()=>({default:rtc})});services.access='private-code';return {services,track,client,calls,events,rtc};
}
test('voice connects, mutes the actual track and ends both microphone and server session',async()=>{
 const {services,track,calls}=mocks();await services.start(context);assert.equal(services.state,'connected');assert.equal(services.context.stop.id,'stop');assert.ok(calls.includes('publish'));
 await services.toggleMute();assert.equal(track.muted,true);assert.equal(services.muted,true);
 await services.end();assert.equal(track.closed,true);assert.ok(calls.includes('end'));assert.ok(calls.includes('leave'));assert.equal(services.session,null);
});
test('cancel during microphone permission closes a late track without creating a server session',async()=>{
 const {services,track,calls,rtc}=mocks();let resolve;rtc.createMicrophoneAudioTrack=()=>new Promise(r=>resolve=r);
 const start=services.start(context);await Promise.resolve();await services.end();resolve(track);await start;
 assert.equal(track.closed,true);assert.ok(!calls.includes('start'));assert.equal(services.state,'inactive');
});
test('cancel during server start cleans up a late agent',async()=>{
 const {services,track,calls}=mocks();let resolve;const original=services.fetcher;
 services.fetcher=async(url,options)=>url.endsWith('/start')?new Promise(r=>resolve=r):original(url,options);
 const start=services.start(context);await Promise.resolve();await Promise.resolve();await services.end();resolve(result({session:'late-session'}));await start;
 assert.equal(track.closed,true);assert.ok(calls.includes('end'));assert.equal(services.session,null);
});
test('API failures stay visible and access is required before microphone capture',async()=>{
 const {services,rtc}=mocks();services.access='';let called=false;rtc.createMicrophoneAudioTrack=async()=>{called=true;};
 await assert.rejects(()=>services.start(context),/access code/);assert.equal(called,false);
 services.fetcher=async()=>new Response(JSON.stringify({error:'Provider unavailable'}),{status:503});await assert.rejects(()=>services.translate('jpeg','English'),/Provider unavailable/);
});
