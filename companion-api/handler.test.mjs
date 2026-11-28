import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from './handler.mjs';
import agora from 'agora-token';

const env={AGORA_APP_ID:'a'.repeat(32),AGORA_APP_CERTIFICATE:'b'.repeat(32),AGORA_CUSTOMER_ID:'customer',AGORA_CUSTOMER_SECRET:'private-provider-secret',AGORA_PIPELINE_ID:'published-agent',OPENAI_API_KEY:'private-openai-key',WANDEE_ACCESS_CODE:'c'.repeat(32),WANDEE_SESSION_SECRET:'s'.repeat(32)};
const context={tripId:'trip',revision:'revision',destination:'Shanghai',stop:{id:'stop',name:'Yu Garden',notes:'Take a break',saved_fact:'Saved note',source:'Guide'}};
function req(path,body,code=env.WANDEE_ACCESS_CODE){return new Request('https://test/functions/v1/wandee-api'+path,{method:body?'POST':'GET',headers:{Origin:'https://nahiphog.github.io','Content-Type':'application/json','X-Wandee-Access':code},...(body?{body:JSON.stringify(body)}:{})});}
const json=value=>new Response(JSON.stringify(value),{headers:{'Content-Type':'application/json'}});
test('health exposes only readiness; missing credentials and unauthorized calls fail closed',async()=>{
 const handler=createHandler();const health=await (await handler(req('/health'))).json();assert.equal(health.voice.configured,false);assert.ok(health.voice.missing.includes('AGORA_APP_ID'));
 assert.equal((await handler(req('/voice/start',context))).status,503);
 const configured=createHandler({env});assert.equal((await configured(req('/voice/start',context,'wrong'))).status,401);
 const denied=await configured(new Request('https://test/wandee-api/health',{headers:{Origin:'https://evil.example'}}));assert.equal(denied.status,403);
 assert.equal((await configured(req('/voice/start'))).status,405);
});
test('voice scopes tokens, pins context, signs session and supports status/end without leaking secrets',async()=>{
 const calls=[],tokens=[];let time=1000000;
 const handler=createHandler({env,now:()=>time,uuid:()=> 'unique-channel',rtcToken:(...args)=>{tokens.push(args);return 'rtc-token';},fetcher:async(url,options)=>{calls.push({url,options});if(url.endsWith('/join'))return json({agent_id:'agent-one'});if(url.endsWith('/history'))return json({contents:[{role:'assistant',content:'Hello from your guide.'}]});if(url.endsWith('/leave'))return json({});return json({status:'RUNNING'});}});
 const response=await handler(req('/voice/start',context));assert.equal(response.status,201);const session=await response.json();
 assert.equal(tokens[0][3],1);assert.equal(tokens[1][3],2);assert.equal(tokens[0][4],600);
 assert.equal(session.context.stopId,'stop');assert.equal(session.context.revision,'revision');
 const join=JSON.parse(calls[0].options.body);assert.equal(join.pipeline_id,'published-agent');assert.deepEqual(join.properties.remote_rtc_uids,['1']);assert.match(join.properties.llm.system_messages[0].content,/Saved note/);
 assert.ok(!JSON.stringify(session).includes(env.AGORA_CUSTOMER_SECRET));assert.ok(!JSON.stringify(session).includes(env.AGORA_APP_CERTIFICATE));
 const status=await (await handler(req('/voice/status',{session:session.session}))).json();assert.equal(status.messages[0].text,'Hello from your guide.');
 assert.equal((await handler(req('/voice/status',{session:session.session+'x'}))).status,401);
 time+=601000;assert.equal((await handler(req('/voice/status',{session:session.session}))).status,401);
 assert.equal((await handler(req('/voice/end',{session:session.session}))).status,200);
 assert.ok(calls.at(-1).url.endsWith('/agents/agent-one/leave'));
});
test('translation sends one JPEG, validates structured output and handles unreadable signs',async()=>{
 let sent,readable=true;
 const handler=createHandler({env,fetcher:async(url,options)=>{sent=JSON.parse(options.body);assert.equal(url,'https://api.openai.com/v1/chat/completions');return json({choices:[{message:{content:JSON.stringify({readable,originalText:'出口',translatedText:'Exit',sourceLanguage:'Chinese'})}}]});}});
 const body={image:'data:image/jpeg;base64,'+Buffer.from([255,216,255,1,255,217]).toString('base64'),targetLanguage:'English'};
 const result=await (await handler(req('/translate',body))).json();assert.equal(result.translatedText,'Exit');assert.equal(sent.store,false);assert.equal(sent.messages[1].content[1].image_url.url,body.image);
 readable=false;const blank=await (await handler(req('/translate',body))).json();assert.equal(blank.translatedText,'');assert.equal(blank.readable,false);
 assert.equal((await handler(req('/translate',{...body,image:'https://private.local/image'}))).status,400);
 assert.equal((await handler(req('/translate',{...body,targetLanguage:'injected instruction'}))).status,400);
 assert.equal((await handler(req('/translate',{...body,image:'x'.repeat(2900001)}))).status,413);
});
test('provider errors are sanitized and requests are bounded',async()=>{
 const handler=createHandler({env,rtcToken:()=> 'token',fetcher:async()=>new Response(env.AGORA_CUSTOMER_SECRET,{status:401})});
 const result=await handler(req('/voice/start',context));assert.equal(result.status,502);assert.ok(!(await result.text()).includes(env.AGORA_CUSTOMER_SECRET));
 await handler(req('/voice/start',context));await handler(req('/voice/start',context));assert.equal((await handler(req('/voice/start',context))).status,429);
});
test('official token builder accepts relative ten-minute TTL',()=>{
 const token=agora.RtcTokenBuilder.buildTokenWithUid(env.AGORA_APP_ID,env.AGORA_APP_CERTIFICATE,'wandee-test',1,agora.RtcRole.PUBLISHER,600,600);
 assert.match(token,/^007/);assert.ok(token.length>100);
});
