export const API_URL = 'https://vgptvmgintvwuglszmdw.supabase.co/functions/v1/wandee-api';
export class WandeeServices {
  constructor({fetcher=(...args)=>globalThis.fetch(...args),onChange=()=>{},loadRtc=()=>import('./vendor/agora-rtc-4.24.10.mjs')}={}) {
    Object.assign(this,{fetcher,onChange,loadRtc,access:'',health:null,error:'',state:'inactive',muted:false,session:null,client:null,mic:null,messages:[],context:null,generation:0,starting:false,ending:false,timer:null,expiryTimer:null});
  }
  async request(path,body,options={}) {
    let response;
    try {response=await this.fetcher(API_URL+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(this.access?{'X-Wandee-Access':this.access}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(35000),...options});}
    catch {throw new Error('Service could not be reached. Check your connection and retry.');}
    let result;try{result=await response.json();}catch{throw new Error('Service returned an unreadable response.');}
    if(!response.ok)throw new Error(result.error || 'Service request failed.');
    return result;
  }
  async check(){try{this.health=await this.request('/health');this.healthError='';}catch(error){this.health=null;this.healthError=error.message;}this.onChange();}
  label(kind){return !this.health?(this.healthError?'Service unreachable':'Checking service…'):this.health[kind]?.configured?'Configured · ready to connect':'Setup required';}
  async start(context){
    if(this.starting||this.ending||this.session)return;
    if(!this.access)throw new Error('Enter your private demo access code in Companion first.');
    this.starting=true;this.error='';this.messages=[];this.context=structuredClone(context);this.state='connecting';const generation=++this.generation;this.onChange();
    let session,client,mic;
    const stale=()=>generation!==this.generation;
    try {
      const {default:rtc}=await this.loadRtc();if(stale())return;
      rtc.setLogLevel(4);
      mic=await rtc.createMicrophoneAudioTrack();if(stale()){mic.close();return;}this.mic=mic;
      session=await this.request('/voice/start',context);if(stale()){mic.close();await this.request('/voice/end',{session:session.session}).catch(()=>{});return;}
      this.session=session;
      client=rtc.createClient({mode:'rtc',codec:'vp8'});this.client=client;
      client.on('user-published',async(user,type)=>{
        if(stale()||String(user.uid)!==String(session.agentUid)||type!=='audio')return;
        try{await client.subscribe(user,type);if(!stale())user.audioTrack?.play();}catch{if(!stale()){this.error='Audio playback failed. End and reconnect.';this.onChange();}}
      });
      client.on('connection-state-change',(state)=>{if(stale())return;if(state==='DISCONNECTED'&&!this.ending)void this.end('Voice connection ended.');else if(state==='RECONNECTING'){this.state='reconnecting';this.onChange();}});
      client.on('token-privilege-will-expire',()=>{if(!stale())void this.end('Session time limit reached. Start a new conversation.');});
      client.on('token-privilege-did-expire',()=>{if(!stale())void this.end('Session expired.');});
      await client.join(session.appId,session.channel,session.token,session.uid);
      if(stale()){await client.leave();return;}
      await client.publish([mic]);if(stale()){mic.close();await client.leave();return;}
      this.state='connected';this.muted=false;
      this.expiryTimer=setTimeout(()=>void this.end('Session time limit reached.'),Math.max(0,session.expiresAt-Date.now()));
      this.timer=setTimeout(()=>void this.poll(generation),1000);
    }catch(error){
      mic?.close();await client?.leave().catch(()=>{});
      if(session)await this.request('/voice/end',{session:session.session}).catch(()=>{});
      if(!stale()){this.session=null;this.mic=null;this.client=null;this.state='inactive';this.error=error.code==='PERMISSION_DENIED'?'Microphone permission was denied. Allow it in your browser to try again.':error.message || 'Voice could not start.';}
    }finally{this.starting=false;this.onChange();}
  }
  async poll(generation){
    if(generation!==this.generation||!this.session)return;
    try{const result=await this.request('/voice/status',{session:this.session.session});if(generation!==this.generation)return;
      if(['FAILED','STOPPED','STOPPING'].includes(result.status)){await this.end('Agent '+result.status.toLowerCase()+'.');return;}
      this.messages=result.messages;this.historyAvailable=result.historyAvailable;this.state=result.status==='RUNNING'?'connected':'connecting';this.error='';
    }catch(error){if(generation!==this.generation)return;this.error=error.message;}
    this.onChange();if(generation===this.generation)this.timer=setTimeout(()=>void this.poll(generation),5000);
  }
  async toggleMute(){if(!this.mic||this.starting||this.ending)return;const next=!this.muted;await this.mic.setMuted(next);this.muted=next;this.onChange();}
  async end(reason='',keepalive=false){
    if(this.ending)return;
    ++this.generation;clearTimeout(this.timer);clearTimeout(this.expiryTimer);
    this.ending=true;this.state='ending';this.mic?.close();this.mic=null;
    const session=this.session,client=this.client;this.session=null;this.client=null;this.onChange();
    let stopError='';
    await Promise.all([client?.leave().catch(()=>{}),session?this.request('/voice/end',{session:session.session},{keepalive}).catch(()=>{stopError='Microphone stopped. Server stop was not confirmed; the agent will expire after leaving the channel.';}):null]);
    this.ending=false;this.muted=false;this.state='inactive';this.error=stopError || reason;this.onChange();
  }
  translate(image,targetLanguage,signal){return this.request('/translate',{image,targetLanguage},{signal});}
}
