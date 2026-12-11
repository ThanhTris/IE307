import {notification} from '../supabase/functions/push-sender/payload.mjs';
// GM20.4 owned synthetic QA only; no production activation.
import {createServer} from 'node:http';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {writeFile,chmod,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {resolve,relative,isAbsolute} from 'node:path';
const root=process.cwd();
const reportDirectory=resolve(process.env.GM_CANONICAL_REPORT_DIRECTORY||resolve(root,'.work/gm20-canonical'));
const reportRelative=relative(resolve(root,'.work'),reportDirectory);
assert.ok(reportRelative&&!reportRelative.startsWith('..')&&!isAbsolute(reportRelative),'Canonical reports must stay in the ignored workspace');
const gm03Signals=['GM03_QA_WORKDIR','GM03_QA_MANIFEST'].some(name=>Boolean(process.env[name]));
const ciSignals=['GM_V4_QA_WORKDIR','GM_V4_QA_PROJECT_ID','GM_V4_QA_CONTAINER'].some(name=>Boolean(process.env[name]));
assert.notEqual(gm03Signals,ciSignals,'Set exactly one QA interface: GM-03 manifest or GM_V4_QA_* CI environment');
const qaMode=gm03Signals?'gm03':'ci';
const qa=qaMode==='gm03'?process.env.GM03_QA_WORKDIR:process.env.GM_V4_QA_WORKDIR;
const manifestPath=qaMode==='gm03'?process.env.GM03_QA_MANIFEST:null;
const manifest=manifestPath?JSON.parse(readFileSync(manifestPath,'utf8')):null;
if(qaMode==='gm03')assert.ok(qa&&manifestPath&&manifest?.format==='gm03-qa-manifest-v1','GM-03 QA requires its sealed run manifest and workdir');
const project=qaMode==='gm03'?manifest.projectId:process.env.GM_V4_QA_PROJECT_ID;
const container=qaMode==='gm03'?manifest.containerName:(process.env.GM_V4_QA_CONTAINER||'supabase_db_'+project);
const expectedWorkdir=qaMode==='gm03'?manifest.workdir:qa;
const validProject=qaMode==='gm03'?/^gm03qa-[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(project||''):/^ie307-dish-v4-qa-\d{8}(?:-\d+-\d+)?$/.test(project||'');
assert.ok(qa&&project&&container&&validProject,'QA setup must identify an isolated project; refusing the app database');
assert.equal(container,'supabase_db_'+project,'QA container must match the exact run project');
const statusRun=spawnSync(process.execPath,[resolve(root,'node_modules/supabase/dist/supabase.js'),'status','--output','json','--workdir',qa],{encoding:'utf8',maxBuffer:1024*1024});
assert.equal(statusRun.status,0,'QA Supabase status failed; inspect the setup report');
const status=JSON.parse(statusRun.stdout);
const base=status.API_URL||status.api?.url, key=status.ANON_KEY||status.PUBLISHABLE_KEY, contractVersion='dish-session-v4/roadmap-v2/GM-07.B-supplement';
assert.ok(base&&key,'QA Supabase status omitted the local API URL or publishable key');
assert.equal(new URL(base).hostname,'127.0.0.1','QA API must bind to loopback');
const apiPort=qaMode==='gm03'?manifest.endpoint.apiPort:54361;
assert.equal(new URL(base).port,String(apiPort),'QA API must use its explicitly owned port');
if(qaMode==='gm03')assert.equal(base,manifest.endpoint.baseUrl,'QA API origin must match the sealed manifest');
const policyVersion='dish-decision-v4/ADR-019-30PCT-MIN1', pref={cuisineIds:[],categoryIds:[],temperature:null,flavor:null,budget:null,avoidRecent:false};
const spicyPref={...pref,flavor:{spicy:{present:true,intensity:'high'},salty:{present:null,intensity:'unknown'},sweet:{present:false,intensity:'none'},sour:{present:false,intensity:'none'}}};
const results=[];const users=[];const contractSamples=[];
function sqlRaw(q){return execFileSync('docker',['exec','-i',container,'psql','-X','-q','-U','postgres','-d','postgres','-v','ON_ERROR_STOP=1','-At','-c',q],{encoding:'utf8'}).trim();}
function sql(q){const inspected=JSON.parse(execFileSync('docker',['inspect',container],{encoding:'utf8'}))[0];const labels=inspected.Config.Labels||{};assert.equal(inspected.Name,'/'+container);assert.equal(labels['com.supabase.cli.project'],project);assert.equal(String(labels['com.supabase.cli.workdir']||'').replaceAll('\\','/').toLowerCase(),String(expectedWorkdir).replaceAll('\\','/').toLowerCase());assert.equal(inspected.State.Running,true);const owner=qaMode==='gm03'?sqlRaw("select owner_uuid::text from gm03_qa_private.owner_manifest where run_id='"+manifest.runId.replaceAll("'","''")+"';"):sqlRaw('select namespace::text from public.gm40_qa_owner');assert.equal(owner,qaMode==='gm03'?manifest.ownerUuid:process.env.GM_V4_OWNER_NAMESPACE,'QA owner marker must match this run');return sqlRaw(q);}
async function guest(name){const r=await fetch(base+'/auth/v1/signup',{method:'POST',headers:{apikey:key,'content-type':'application/json'},body:JSON.stringify({data:{display_name:name,gm07_v4_qa:project}})});const b=await r.json();assert.equal(r.status,200,'guest signup failed '+r.status);assert.ok(b.access_token);const u={id:b.user.id,token:b.access_token,refresh:b.refresh_token};users.push(u);return u;}
async function api(u,command,args={},options={}){const payload={contractVersion,...args},request={command,payload},wire=options.serialize?options.serialize(request):JSON.stringify(request);const r=await fetch(base+'/rest/v1/rpc/dish_session',{method:'POST',headers:{apikey:key,...(u?{authorization:'Bearer '+u.token}:{}),'content-type':'application/json'},body:wire});let body;try{body=await r.json();}catch{body={};}contractSamples.push('{"request":'+wire+',"response":'+JSON.stringify(body)+(options.requestValid===false?',"requestValid":false':'')+'}');return {status:r.status,body};}
async function legacyRpc(u,name,args={}){const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:key,...(u?{authorization:'Bearer '+u.token}:{}),'content-type':'application/json'},body:JSON.stringify(args)});let body;try{body=await r.json();}catch{body={};}return {status:r.status,body};}
function pass(name,expected,actual){assert.deepEqual(actual,expected,name);results.push({case:name,result:'Pass',expected,actual});console.log('PASS',name);}
function expectOk(response,name){assert.equal(response.status,200,name+' http '+response.status+' '+(response.body.error?.messageKey??response.body.message??''));assert.equal(response.body.ok,true,name+' rpc rejected '+(response.body.error?.messageKey??''));return response.body.data;}
function expectFail(response,code,status,name){assert.equal(response.status,status,name+' http '+response.status);assert.equal(response.body.ok,false,name+' unexpected success');assert.equal(response.body.error?.messageKey,code,name+' error code');results.push({case:name,result:'Pass',expected:{status,code},actual:{status:response.status,code:response.body.error.messageKey,details:response.body.error.details??{}}});console.log('PASS',name);return response.body.error;}
function requestId(prefix){return prefix+'-'+Date.now()+'-'+randomUUID().slice(0,8);}
async function waitWorker(){for(let i=0;i<30;i++){if(sql("select exists(select 1 from dish_v4_private.runtime where last_tick>clock_timestamp()-interval '15 seconds')")==='t'){results.push({case:'v4 worker heartbeat verified',result:'Pass',expected:true,actual:true});return;}await new Promise(r=>setTimeout(r,1000));}throw new Error('QA v4 worker did not become ready');}
async function create(u,count=10,meal='lunch'){return expectOk(await api(u,'create',{requestId:requestId('create'),displayName:'QA host',settings:{dishCount:count,mealSlot:meal,desiredAt:null},preferences:pref}),'create');}
async function snapshot(u,roomId){return expectOk(await api(u,'snapshot',{roomId}),'snapshot');}
async function join(u,code,name){
 const receipt=expectOk(await api(u,'join',{requestId:requestId('join'),code,displayName:name}),'join');
 const current=await snapshot(u,receipt.roomId);
 expectOk(await api(u,'updatePreferences',{requestId:requestId('ready-preferences'),roomId:receipt.roomId,
   expectedVersion:current.version,preferences:current.ownPreferences}),'member saves preferences before start');
 return receipt;
}
function votesFor(pool,fn){return pool.map((d,i)=>({roundDishId:d.roundDishId,choice:fn(d,i)}));}
function versionArgs(room,s,round){return {roomId:room,expectedVersion:s.version,round:s.round,poolVersion:s.poolVersion};}
async function submit(u,room,s,votes,id){return api(u,'submit',{...versionArgs(room,s,s.round),requestId:id||requestId('submit'),votes});}
async function setActive(id){sql("update dish_v3_private.catalogues set active=false where active; update dish_v3_private.catalogues set active=true where id='"+id.replaceAll("'","''")+"';");}

await waitWorker();
const withResultMetadata=sql("select exists(select 1 from public.schema_versions where contract_id='dish-session-v4/roadmap-v2/GM-43.1')")==='t';
const withHistoryNames=sql("select to_regclass('gm42_private.history_names') is not null")==='t';
const h=await guest('canonical-host'),m=await guest('canonical-member'),x=await guest('canonical-outsider');
const setEnabled=value=>sql('update gm20_canonical_private.configuration set allow_new_sessions='+value+' where singleton');
setEnabled(false);
expectFail(await api(h,'create',{requestId:requestId('disabled'),displayName:'QA',settings:{dishCount:10,mealSlot:'lunch',desiredAt:null},preferences:pref}),'UNSUPPORTED_CONTRACT_VERSION',400,'server flag blocks new supplement creation');
setEnabled(true);
// ADR-028: all lobby members must finish preferences or explicitly become ready.
const readyRoom=await create(h);
expectOk(await api(m,'join',{requestId:requestId('ready-join'),code:readyRoom.code,displayName:'Ready member'}),'join without saving preferences');
let readyView=await snapshot(h,readyRoom.roomId);
pass('host ready and new member choosing preferences',[true,false],
 [readyView.members.find(u=>u.userId===h.id).ready,readyView.members.find(u=>u.userId===m.id).ready]);
expectFail(await api(h,'start',{requestId:requestId('not-ready-start'),roomId:readyRoom.roomId,expectedVersion:readyView.version}),
 'MEMBERS_NOT_READY',409,'start waits for member preferences');
const readyIntent={requestId:requestId('ready-on'),roomId:readyRoom.roomId,ready:true};
const readyAck=expectOk(await api(m,'setReady',readyIntent),'explicit ready');
pass('ready retry preserves version and receipt',readyAck,expectOk(await api(m,'setReady',readyIntent),'ready retry'));
readyView=await snapshot(h,readyRoom.roomId);
expectOk(await api(h,'start',{requestId:requestId('ready-start'),roomId:readyRoom.roomId,expectedVersion:readyView.version}),'ready room starts');
pass('ready gate does not skip round one','ROUND_1',(await snapshot(m,readyRoom.roomId)).state);
expectFail(await api(m,'setReady',{requestId:requestId('ready-after-start'),roomId:readyRoom.roomId,ready:false}),
 'INVALID_ROOM_STATE',409,'active round cannot be returned to choosing preferences');
// ADR-028 extra coverage: host invariant, new joiner un-readies room, pre-existing lobby, and start/setReady race.
const hostReadySnap=await snapshot(h,readyRoom.roomId);
const extraReadyRoom=await create(h);
const hostReadyAck=expectOk(await api(h,'setReady',{requestId:requestId('host-ready-false'),roomId:extraReadyRoom.roomId,ready:false}),'host setReady false stays true');
pass('host remains ready even after setReady(false) without bumping version',
 {ready:true,version:extraReadyRoom.version},{ready:hostReadyAck.ready,version:hostReadyAck.version});
expectOk(await api(m,'join',{requestId:requestId('join-m2'),code:extraReadyRoom.code,displayName:'Ready member M'}),'member M joins');
expectOk(await api(m,'setReady',{requestId:requestId('ready-m2'),roomId:extraReadyRoom.roomId,ready:true}),'member M becomes ready');
expectOk(await api(x,'join',{requestId:requestId('join-x3'),code:extraReadyRoom.code,displayName:'Late member X'}),'third member X joins');
const afterThirdJoin=await snapshot(h,extraReadyRoom.roomId);
pass('newly joined member starts not ready while earlier members keep ready',
 [true,true,false],
 [h.id,m.id,x.id].map(uid=>afterThirdJoin.members.find(u=>u.userId===uid).ready));
expectFail(await api(h,'start',{requestId:requestId('not-ready-third'),roomId:extraReadyRoom.roomId,expectedVersion:afterThirdJoin.version}),
 'MEMBERS_NOT_READY',409,'start blocks when newly joined member is not ready');
expectOk(await api(x,'setReady',{requestId:requestId('ready-x3'),roomId:extraReadyRoom.roomId,ready:true}),'third member X readies up');
// Pre-existing lobby (host and member raw columns false before 0055): host still appears ready, member still blocks start.
sql("begin;select set_config('dish_v4.writer','on',true);update public.members set ready=false,version=version+1 where room_id='"+extraReadyRoom.roomId+"';commit;");
const oldLobbySnap=await snapshot(h,extraReadyRoom.roomId);
pass('pre-existing lobby treats host as ready and non-hosts as not ready',
 [true,false,false],
 [h.id,m.id,x.id].map(uid=>oldLobbySnap.members.find(u=>u.userId===uid).ready));
expectFail(await api(h,'start',{requestId:requestId('old-lobby-start'),roomId:extraReadyRoom.roomId,expectedVersion:oldLobbySnap.version}),
 'MEMBERS_NOT_READY',409,'pre-existing lobby requires non-host members to be ready');
expectOk(await api(m,'setReady',{requestId:requestId('ready-m-old'),roomId:extraReadyRoom.roomId,ready:true}),'old lobby member M readies');
expectOk(await api(x,'setReady',{requestId:requestId('ready-x-old'),roomId:extraReadyRoom.roomId,ready:true}),'old lobby member X readies');
// Race: start vs setReady(false) serializes cleanly under room row lock.
const beforeRace=await snapshot(h,extraReadyRoom.roomId);
const [raceStart,raceUnready]=await Promise.all([
 api(h,'start',{requestId:requestId('race-start'),roomId:extraReadyRoom.roomId,expectedVersion:beforeRace.version}),
 api(m,'setReady',{requestId:requestId('race-unready'),roomId:extraReadyRoom.roomId,ready:false})
]);
const afterRace=await snapshot(h,extraReadyRoom.roomId);
const startWon=raceStart.status===200&&raceUnready.status===409&&raceUnready.body.error?.messageKey==='INVALID_ROOM_STATE'&&afterRace.state==='ROUND_1';
const unreadyWon=raceUnready.status===200&&raceStart.status===409&&raceStart.body.error?.messageKey==='MEMBERS_NOT_READY'&&afterRace.state==='LOBBY';
pass('concurrent start and setReady(false) serialize cleanly',true,startWon||unreadyWon);
pass('baseline start did not push previous active round back to LOBBY','ROUND_1',hostReadySnap.state);
const preferenceBefore=expectOk(await api(h,'getDefaultPreferences'),'supplement preference initial read');
const supplementPreferenceRequest={requestId:requestId('supplement-default-spicy'),expectedRevision:preferenceBefore.revision,preferences:spicyPref};
const supplementPreferenceAck=expectOk(await api(h,'updateDefaultPreferences',supplementPreferenceRequest),'supplement account preference spicy update');
pass('B-supplement saves explicit spicy account preference',spicyPref.flavor,expectOk(await api(h,'getDefaultPreferences'),'supplement account preference readback').preferences.flavor);
pass('B-supplement account preference retry preserves exact ACK',supplementPreferenceAck,expectOk(await api(h,'updateDefaultPreferences',supplementPreferenceRequest),'supplement account preference replay'));
const malformedSupplementPreference={...spicyPref,flavor:{spicy:spicyPref.flavor.spicy,salty:spicyPref.flavor.salty,sweet:spicyPref.flavor.sweet}};
expectFail(await api(h,'updateDefaultPreferences',{requestId:requestId('supplement-default-invalid'),expectedRevision:supplementPreferenceAck.revision,preferences:malformedSupplementPreference},{requestValid:false}),'INVALID_INPUT',400,'B-supplement rejects missing flavor axis');
pass('B-supplement invalid preference preserves revision',supplementPreferenceAck.revision,expectOk(await api(h,'getDefaultPreferences'),'supplement account preference after invalid payload').revision);
const spicySupplementRoom=expectOk(await api(h,'create',{requestId:requestId('supplement-room-spicy'),displayName:'Preference host',settings:{dishCount:10,mealSlot:'lunch',desiredAt:null},preferences:spicyPref}),'B-supplement creates room with spicy preference');
const spicySupplementSnapshot=await snapshot(h,spicySupplementRoom.roomId);
pass('B-supplement create stores explicit spicy room preference',spicyPref.flavor,spicySupplementSnapshot.ownPreferences.flavor);
const spicySupplementUpdate={requestId:requestId('supplement-room-update-spicy'),roomId:spicySupplementRoom.roomId,expectedVersion:spicySupplementSnapshot.version,preferences:spicyPref};
const spicySupplementUpdateAck=expectOk(await api(h,'updatePreferences',spicySupplementUpdate),'B-supplement room preference spicy update');
const spicySupplementAfterUpdate=await snapshot(h,spicySupplementRoom.roomId);
pass('B-supplement room preference update persists spicy value',spicyPref.flavor,spicySupplementAfterUpdate.ownPreferences.flavor);
pass('B-supplement room preference update replays ACK',spicySupplementUpdateAck,expectOk(await api(h,'updatePreferences',spicySupplementUpdate),'B-supplement room preference exact retry'));
expectFail(await api(h,'updatePreferences',{requestId:requestId('supplement-room-invalid'),roomId:spicySupplementRoom.roomId,expectedVersion:spicySupplementAfterUpdate.version,preferences:malformedSupplementPreference},{requestValid:false}),'INVALID_INPUT',400,'B-supplement rejects malformed room preference');
const real=qaMode==='gm03'?manifest.catalogues.real.releaseId:process.env.GM_V4_REAL_RELEASE_ID;
const synthetic=qaMode==='gm03'?manifest.catalogues.synthetic.releaseId:process.env.GM_V4_SYNTHETIC_RELEASE_ID;
await setActive(synthetic);
// Preserve numeric lexemes on the HTTP wire and in Python JSON Schema input.
// JS JSON.stringify({dishCount:10.0}) alone would send10 and miss the regression.
async function countLiteral(literal,expectedCount){
 const value=JSON.parse(literal);let rawRequest;
 const response=await api(h,'create',{requestId:requestId('count-literal'),displayName:'QA count host',settings:{dishCount:value,mealSlot:'dinner',desiredAt:null},preferences:pref},{
  requestValid:expectedCount!==null,
  serialize:request=>{
   const text=JSON.stringify(request),property='"dishCount":'+JSON.stringify(value);
   assert.equal(text.split(property).length,2,'one controlled dishCount field');
   rawRequest=text.replace(property,'"dishCount":'+literal);
   assert.deepEqual(JSON.parse(rawRequest),request,'raw numeric literal preserves request meaning');
   return rawRequest;
  }
 });
 return {response,rawRequest};
}
for(const [literal,count] of [['10',10],['10.0',10],['20',20],['20.0',20],['10.5',null],['5',5],['5.0',5],['9',9],['4',null],['21',null],['"10"',null],['null',null],['true',null]]){
 const {response,rawRequest}=await countLiteral(literal,count);
 if(count===null)expectFail(response,'INVALID_INPUT',400,'raw create rejects dishCount '+literal);
 else{
  const made=expectOk(response,'raw create dishCount '+literal),s=await snapshot(h,made.roomId);
  pass('raw create accepts dishCount '+literal,{status:200,dishCount:count,poolCount:count},{status:response.status,dishCount:s.settings.dishCount,poolCount:s.pool.length});
 }
 results.at(-1).input={rawRequest};
}
// A decimal integer must still honour the existing shortage guard, not fill down.
const shortId='gm20-count-shortage-'+project;
sql("insert into dish_v3_private.catalogues(id,source_sha,cards,test_only,active) select '"+shortId+"',encode(extensions.digest(subset.cards::text,'sha256'),'hex'),subset.cards,true,false from (select jsonb_agg(card order by ord) as cards from dish_v3_private.catalogues c cross join lateral jsonb_array_elements(c.cards) with ordinality t(card,ord) where c.id='"+synthetic+"' and ord<=9) subset on conflict(id) do nothing;");
await setActive(shortId);
const shortage=await countLiteral('20.0',20);
const shortageError=expectFail(shortage.response,'INSUFFICIENT_DISHES',409,'decimal create preserves shortage');
assert.deepEqual(shortageError.details,{available:9,requested:20});results.at(-1).input={rawRequest:shortage.rawRequest};
await setActive(synthetic);

const oldB=JSON.parse(sql("select coalesce(jsonb_object_agg(id::text,projection),'{}'::jsonb) from dish_v4_private.results"));
async function room(people=[h,m],count=10){
 const made=await create(people[0],count);for(const u of people.slice(1))await join(u,made.code,'Canonical member');
 const s=await snapshot(people[0],made.roomId);
 expectOk(await api(people[0],'start',{requestId:requestId('start'),roomId:made.roomId,expectedVersion:s.version}),'start supplement');
 return {id:made.roomId,people};
}
async function send(u,r,choice,id){const s=await snapshot(u,r.id);const request={...versionArgs(r.id,s),requestId:id||requestId('submit'),votes:votesFor(s.pool,choice)};const response=await api(u,'submit',request);expectOk(response,'complete ballot');return {request,response};}
async function waiting(u,r,id){const s=await snapshot(u,r.id);const request={...versionArgs(r.id,s),requestId:id||requestId('waiting')};const response=await api(u,'waiting',request);expectOk(response,'enter waiting after ACK');return {request,response};}
async function allWait(r){r.waitingReceipts??=[];for(const u of r.people)r.waitingReceipts.push(await waiting(u,r));return snapshot(r.people[0],r.id);}
async function result(u,r){return expectOk(await api(u,'result',{roomId:r.id}),'persisted canonical result');}
if (sql("select exists(select 1 from public.schema_versions where contract_id='dish-session-v4/roadmap-v2/GM-44.1')")==='t') {
 const host=await guest('Discovery host'), member=await guest('Discovery member'), stranger=await guest('Discovery stranger');
 const active=async user=>expectOk(await api(user,'activeRoom'),'activeRoom');
 const view=s=>({roomId:s.roomId,code:s.code,state:s.state,version:s.version});
 pass('GM-44 no eligible membership',null,await active(member));
 const older=await create(host);
 await join(member,older.code,'Discovery member');
 const newer=await create(host);
 await join(member,newer.code,'Discovery member');
 const latest=await snapshot(member,newer.roomId);
 pass('GM-44 latest joined lobby and exact projection',view(latest),await active(member));
 pass('GM-44 read leaves version unchanged',view(latest),await active({...member}));
 pass('GM-44 outsider sees no room',null,await active(stranger));
 sql(`begin;select set_config('dish_v4.writer','on',true);
   update public.members set joined_at=statement_timestamp()-interval '5 minutes',version=version+1
   where user_id='${member.id}' and room_id in ('${older.roomId}','${newer.roomId}');commit;`);
 pass('GM-44 stable tie by room ID',[older.roomId,newer.roomId].sort()[0],(await active(member)).roomId);
 expectOk(await legacyRpc(host,'remove_room_member',{
  requestId:requestId('kick'),room_ref:newer.roomId,member_ref:member.id,expected_version:latest.version
 }),'GM-44 kick newer membership');
 pass('GM-44 kicked member finds the other eligible room',older.roomId,(await active(member)).roomId);
 const beforeLeave=await snapshot(member,older.roomId);
 expectOk(await api(member,'leave',{requestId:requestId('leave'),roomId:older.roomId,expectedVersion:beforeLeave.version}),'GM-44 member leaves');
 pass('GM-44 left and kicked memberships excluded',null,await active(member));
 const played=await room([host,member]);
 pass('GM-44 live round one',view(await snapshot(member,played.id)),await active(member));
 await send(host,played,()=> 'OK');
 await waiting(host,played);
 const waitingOne=await snapshot(member,played.id);
 pass('GM-44 first waiting state',view(waitingOne),await active(member));
 expectOk(await api(member,'join',{requestId:requestId('rejoin'),code:waitingOne.code,displayName:'Discovery member'}),'GM-44 R1 member can rejoin');
 pass('GM-44 rejoin keeps room unchanged',view(waitingOne),view(await snapshot(member,played.id)));
 await send(member,played,()=> 'OK');
 await waiting(member,played);
 pass('GM-44 round two summary',view(await snapshot(member,played.id)),await active(member));
 expectFail(await api(member,'join',{requestId:requestId('locked'),code:waitingOne.code,displayName:'Discovery member'}),'ROOM_LOCKED',409,'GM-44 R2 cannot rejoin');
 await send(host,played,()=> 'KEEP');
 await waiting(host,played);
 pass('GM-44 R2 waiting summary','WAITING_2',(await active(member)).state);
 await send(member,played,()=> 'KEEP');
 await waiting(member,played);
 pass('GM-44 terminal rooms excluded',null,await active(member));
 const stale=await create(host);
 await join(member,stale.code,'Discovery member');
 sql(`begin;select set_config('dish_v4.writer','on',true);
   update public.rooms set created_at=clock_timestamp()-interval '5 minutes',
    expires_at=clock_timestamp()-interval '1 second',version=version+1 where id='${stale.roomId}';commit;`);
 pass('GM-44 expired rooms excluded',null,await active(member));
 expectFail(await api(member,'activeRoom',{userId:stranger.id},{requestValid:false}),'INVALID_INPUT',400,'GM-44 no account override');
 expectFail(await api(member,'activeRoom',{contractVersion:'legacy'},{requestValid:false}),'UNSUPPORTED_CONTRACT_VERSION',400,'GM-44 supplement contract only');
 sql(`update gm19_private.rate_windows set hits=120,expires_at=clock_timestamp()+interval '1 minute'
   where user_id='${member.id}' and operation='dish_v4_activeRoom'`);
 expectFail(await api(member,'activeRoom'),'RATE_LIMITED',429,'GM-44 uses read budget');
 pass('GM-44 authenticated RPC and private predecessor',[true,false,false],
  JSON.parse(sql(`select json_build_array(
    has_function_privilege('authenticated','public.dish_session(text,jsonb)','EXECUTE'),
    has_function_privilege('anon','public.dish_session(text,jsonb)','EXECUTE'),
    has_function_privilege('authenticated','public.dish_session_before_gm44(text,jsonb)','EXECUTE'))`)));
}
const canonicalNotificationIdentities=new Map();
function canonicalNotificationState(r,terminal){
 const query=`select json_build_object(
  'mappingCount',(select count(*)::int from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}'),
  'roomResultEventCount',(select count(*)::int from public.events e where e.room_id='${r.id}' and e.kind='ROOM_RESULT_READY'),
  'joinedCanonicalRows',(select count(*)::int from gm23_private.canonical_notifications n
    join public.events e on e.id=n.event_id
    join gm20_canonical_private.terminal_outbox o on o.result_id=n.result_id
    join gm06_canonical.results cr on cr.result_id=n.result_id
    join gm20_canonical_private.sessions s on s.room_id=o.room_ref_id and s.result_id=o.result_id
    where n.result_id='${terminal.resultId}' and e.result_id=n.result_id and e.room_id=o.room_ref_id
      and e.kind='ROOM_RESULT_READY' and e.invitation_id is null and e.friend_invitation_id is null
      and e.dish_v4_result_id is null and n.status=o.status and o.status=cr.status
      and n.contract_version=o.contract_version and o.contract_version=s.contract_version
      and n.event_version=o.version and e.version=o.version
      and e.dedupe_key='gm23-canonical-result:'||n.result_id::text
      and e.created_at=o.created_at and e.expires_at=least(o.expires_at,o.created_at+interval '7 days')),
  'eventId',(select n.event_id::text from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}'),
  'canonicalStatus',(select cr.status from gm06_canonical.results cr where cr.result_id='${terminal.resultId}'),
  'outboxStatus',(select o.status from gm20_canonical_private.terminal_outbox o where o.result_id='${terminal.resultId}'),
  'mappingStatus',(select n.status from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}'),
  'sessionContract',(select s.contract_version from gm20_canonical_private.sessions s where s.room_id='${r.id}' and s.result_id='${terminal.resultId}'),
  'outboxContract',(select o.contract_version from gm20_canonical_private.terminal_outbox o where o.result_id='${terminal.resultId}'),
  'mappingContract',(select n.contract_version from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}'),
  'outboxVersion',(select o.version from gm20_canonical_private.terminal_outbox o where o.result_id='${terminal.resultId}'),
  'mappingEventVersion',(select n.event_version from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}'),
  'eventVersion',(select e.version from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'eventKind',(select e.kind from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'eventResultId',(select e.result_id::text from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'eventRoomId',(select e.room_id::text from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'eventInvitationId',(select e.invitation_id::text from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'eventFriendInvitationId',(select e.friend_invitation_id::text from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'eventDishV4ResultId',(select e.dish_v4_result_id::text from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'eventRecipients',(select coalesce(json_agg(q.user_id::text order by q.user_id),'[]'::json) from (select unnest(e.recipient_user_ids) user_id from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')) q),
  'outboxRecipients',(select coalesce(json_agg(a.user_id::text order by a.user_id),'[]'::json) from gm20_canonical_private.outbox_audience a where a.result_id='${terminal.resultId}'),
  'lockedRoster',(select coalesce(json_agg(m.user_id::text order by m.user_id),'[]'::json) from gm06_canonical.result_members m where m.result_id='${terminal.resultId}'),
  'inboxCount',(select count(*)::int from public.inbox i where i.event_id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'inboxRecipients',(select coalesce(json_agg(i.owner_user_id::text order by i.owner_user_id),'[]'::json) from public.inbox i where i.event_id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'inboxOutsiderCount',(select count(*)::int from public.inbox i where i.event_id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}') and not exists(select 1 from gm20_canonical_private.outbox_audience a where a.result_id='${terminal.resultId}' and a.user_id=i.owner_user_id)),
  'eventTtlExact',coalesce((select e.expires_at=least(o.expires_at,o.created_at+interval '7 days') from gm23_private.canonical_notifications n join public.events e on e.id=n.event_id join gm20_canonical_private.terminal_outbox o on o.result_id=n.result_id where n.result_id='${terminal.resultId}'),false),
  'inboxMismatchCount',(select count(*)::int from public.inbox i join gm23_private.canonical_notifications n on n.event_id=i.event_id join public.events e on e.id=n.event_id join gm20_canonical_private.terminal_outbox o on o.result_id=n.result_id where n.result_id='${terminal.resultId}' and (i.created_at is distinct from o.created_at or i.expires_at is distinct from least(o.expires_at,o.created_at+interval '7 days') or i.version is distinct from e.version)),
  'legacyEventResultReferenceCount',(select count(*)::int from public.events e where e.room_id='${r.id}' and e.kind='ROOM_RESULT_READY' and e.dish_v4_result_id is not null),
  'legacyPublicResultCount',(select count(*)::int from public.results z where z.room_id='${r.id}'),
  'legacyDishV4ResultCount',(select count(*)::int from dish_v4_private.results z where z.room_id='${r.id}')
 )`;
 return JSON.parse(sql(query));
}
function authority(r,terminal){
 const counts=JSON.parse(sql("select json_build_object('canonical',(select count(*) from gm06_canonical.results where room_ref_id='"+r.id+"'),'legacy',(select count(*) from dish_v4_private.results where room_id='"+r.id+"'),'registry',(select count(*) from gm17_private.result_refs where id='"+terminal.resultId+"'),'outbox',(select count(*) from gm20_canonical_private.terminal_outbox where result_id='"+terminal.resultId+"'),'audience',(select count(*) from gm20_canonical_private.outbox_audience where result_id='"+terminal.resultId+"'))"));
 pass('single canonical authority / registry / outbox '+r.id,{canonical:1,legacy:0,registry:1,outbox:1,audience:r.people.length},counts);
 pass('seed stays private with pinned selector '+r.id,'t',sql("select algorithm='u32-murmur3-rejection-v1' and seed~'^[0-9a-f]{8}$' from gm20_canonical_private.selection_secrets where result_id='"+terminal.resultId+"'"));
 pass('terminal result pins canonical contract '+r.id,contractVersion,terminal.contractVersion);
 const actual=canonicalNotificationState(r,terminal),{eventId,...projection}=actual;
 const recipientIds=r.people.map(person=>person.id).sort();
 pass('one canonical result event matches result/outbox '+r.id,{
  mappingCount:1,roomResultEventCount:1,joinedCanonicalRows:1,canonicalStatus:terminal.status,outboxStatus:terminal.status,mappingStatus:terminal.status,
  sessionContract:contractVersion,outboxContract:contractVersion,mappingContract:contractVersion,outboxVersion:1,mappingEventVersion:1,eventVersion:1,
  eventKind:'ROOM_RESULT_READY',eventResultId:terminal.resultId,eventRoomId:r.id,eventInvitationId:null,eventFriendInvitationId:null,eventDishV4ResultId:null,
  eventRecipients:recipientIds,outboxRecipients:recipientIds,lockedRoster:recipientIds,inboxCount:recipientIds.length,inboxRecipients:recipientIds,
  inboxOutsiderCount:0,eventTtlExact:true,inboxMismatchCount:0,legacyEventResultReferenceCount:0,legacyPublicResultCount:0,legacyDishV4ResultCount:0
 },projection);
 pass('canonical event has a stable mapped UUID '+r.id,true,typeof eventId==='string'&&/^[0-9a-f-]{36}$/.test(eventId));
 const identity=JSON.parse(sql(`select json_build_object(
  'mapping',(select json_build_object('resultId',n.result_id::text,'eventId',n.event_id::text,'status',n.status,'contractVersion',n.contract_version,'eventVersion',n.event_version) from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}'),
  'event',(select json_build_object('id',e.id::text,'kind',e.kind,'roomId',e.room_id::text,'resultId',e.result_id::text,'recipients',e.recipient_user_ids,'dedupeKey',e.dedupe_key,'createdAt',e.created_at,'expiresAt',e.expires_at,'version',e.version) from public.events e where e.id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}')),
  'inbox',(select coalesce(json_agg(json_build_object('id',i.id::text,'ownerId',i.owner_user_id::text,'eventId',i.event_id::text,'createdAt',i.created_at,'expiresAt',i.expires_at,'version',i.version) order by i.owner_user_id),'[]'::json) from public.inbox i where i.event_id=(select n.event_id from gm23_private.canonical_notifications n where n.result_id='${terminal.resultId}'))
 )`));
 const previous=canonicalNotificationIdentities.get(terminal.resultId);
 if(previous)pass('canonical event/mapping/inbox IDs stay stable '+r.id,previous,identity);
 else canonicalNotificationIdentities.set(terminal.resultId,identity);
}

pass('all private candidate tables force RLS','t',sql("select count(*)=7 and bool_and(c.relrowsecurity and c.relforcerowsecurity) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='gm20_canonical_private' and c.relkind='r'"));
const aliasCall=await legacyRpc(h,'dish_session_baseline_0111',{command:'history',payload:{contractVersion:'dish-session-v4/roadmap-v2/GM-07.B'}});
pass('private baseline alias cannot bypass routing',403,aliasCall.status);
// R1 winner, all ties, canonical projection and separate ACK/version namespace.
// Personal history is on by default (0019): these two opt out so the no-consent cases below stay meaningful.
await consent(h,'personal',false);await consent(m,'personal',false);
const first=await room();const sFirst=await snapshot(h,first.id);
const accepted=await send(h,first,()=> 'WANT');await send(m,first,()=> 'WANT');
let terminal=(await allWait(first)).result;
pass('R1 unanimous terminal pairing',['DECIDED',1,'UNANIMOUS_WANT',2],[terminal.status,terminal.round,terminal.reasonCode,terminal.round1BallotCount]);
pass('Top3 bounded and contains winner',true,terminal.topDishes.length===3&&terminal.topDishes.some(t=>t.isWinner&&t.dish.dishId===terminal.winner.dishId));
pass('R1 top3 points/dense rank',true,terminal.topDishes.every(t=>t.score===4&&t.rank===1));
pass('R1 final row identity retained',sFirst.pool.find(d=>d.dishId===terminal.winner.dishId).roundDishId,terminal.winner.roundDishId);
authority(first,terminal);
pass('result reads actual canonical bytes',terminal,await result(m,first));
authority(first,terminal);
pass('no consent means no canonical history','0',sql("select count(*) from gm06_canonical.histories where result_id='"+terminal.resultId+"'"));
pass('terminal DTO never exposes private evaluator/seed',false,['seed','eligibleIds','candidateIds','round1','round2','member_fingerprint'].some(k=>Object.hasOwn(terminal,k)));
pass('old submit receipt replays after terminal',accepted.response,await api(h,'submit',accepted.request));
authority(first,terminal);
const terminalWaitingAck=first.waitingReceipts.at(-1);
pass('old waiting receipt replays after terminal',terminalWaitingAck.response,await api(first.people.at(-1),'waiting',terminalWaitingAck.request));
authority(first,terminal);
expectFail(await api(h,'submit',{...accepted.request,votes:accepted.request.votes.map(v=>({...v,choice:'OK'}))}),'REQUEST_ID_REUSED',409,'same ID cannot change ballot payload');
expectFail(await api(x,'result',{roomId:first.id}),'NOT_MEMBER',403,'outsider cannot read canonical result');
expectFail(await legacyRpc(h,'dish_session',{command:'snapshot',payload:{contractVersion:'dish-session-v4/roadmap-v2/GM-07.B',roomId:first.id}}),'CONTRACT_MISMATCH',409,'B route cannot read supplement room');
const legacyMade=expectOk(await legacyRpc(h,'dish_session',{command:'create',payload:{contractVersion:'dish-session-v4/roadmap-v2/GM-07.B',requestId:requestId('legacy'),displayName:'B host',settings:{dishCount:10,mealSlot:'lunch',desiredAt:null},preferences:spicyPref}}),'existing B creation');
const legacyBRoom=expectOk(await legacyRpc(h,'dish_session',{command:'snapshot',payload:{contractVersion:'dish-session-v4/roadmap-v2/GM-07.B',roomId:legacyMade.roomId}}),'existing B room snapshot');
pass('GM-07.B create stores explicit spicy room preference',spicyPref.flavor,legacyBRoom.ownPreferences.flavor);
expectFail(await api(h,'snapshot',{roomId:legacyMade.roomId}),'CONTRACT_MISMATCH',409,'supplement cannot reinterpret B room');
setEnabled(false);pass('disable creation retains pinned reader',terminal,await result(h,first));setEnabled(true);
await setActive(real);pass('catalogue switch cannot alter saved result',terminal,await result(m,first));await setActive(synthetic);
pass('private evaluator/seed/model inaccessible','t',sql("select not has_schema_privilege('authenticated','gm20_canonical_private','USAGE') and not has_schema_privilege('service_role','gm20_canonical_private','USAGE') and not has_schema_privilege('authenticated','gm06_canonical','USAGE')"));

// Controlled PostgreSQL failure after canonical/registry/member/history inserts.
await consent(h,'personal',true);await consent(m,'personal',true);await consent(h,'group',true);await consent(m,'group',true);
const faulted=await room();await send(h,faulted,()=> 'WANT');await send(m,faulted,()=> 'WANT');await waiting(h,faulted);
const preFault=await snapshot(m,faulted.id);const faultRequest={...versionArgs(faulted.id,preFault),requestId:requestId('fault-last-wait')};
const registryBefore=sql('select count(*) from gm17_private.result_refs');
const historyBefore=sql('select json_build_array((select count(*) from gm06_canonical.histories),(select count(*) from gm06_canonical.history_receipts),(select count(*) from gm06_canonical.history_audience))');
sql("create function gm20_canonical_private.qa_fault() returns trigger language plpgsql as $$begin if new.room_ref_id='"+faulted.id+"' then raise exception 'GM20_QA_ROLLBACK';end if;return new;end$$; create trigger gm20_qa_fault before insert on gm20_canonical_private.terminal_outbox for each row execute function gm20_canonical_private.qa_fault();");
const failed=await legacyRpc(m,'dish_session',{command:'waiting',payload:{contractVersion,...faultRequest}});
pass('controlled database failure reaches HTTP',false,failed.status===200);
pass('registry rolled back',registryBefore,sql('select count(*) from gm17_private.result_refs'));
pass('scoped history payload/receipt/audience rolled back',historyBefore,sql('select json_build_array((select count(*) from gm06_canonical.histories),(select count(*) from gm06_canonical.history_receipts),(select count(*) from gm06_canonical.history_audience))'));
pass('canonical/result/outbox rolled back','0',sql("select (select count(*) from gm06_canonical.results where room_ref_id='"+faulted.id+"')+(select count(*) from gm20_canonical_private.terminal_outbox where room_ref_id='"+faulted.id+"')"));
pass('canonical notification mapping/event/inbox rolled back',{mappings:0,events:0,inbox:0},JSON.parse(sql("select json_build_object('mappings',(select count(*) from gm23_private.canonical_notifications n join gm06_canonical.results cr using(result_id) where cr.room_ref_id='"+faulted.id+"'),'events',(select count(*) from public.events e where e.room_id='"+faulted.id+"' and e.kind='ROOM_RESULT_READY'),'inbox',(select count(*) from public.inbox i join public.events e on e.id=i.event_id where e.room_id='"+faulted.id+"' and e.kind='ROOM_RESULT_READY'))")));
pass('failed request did not save ACK','0',sql("select count(*) from gm20_canonical_private.request_acks where user_id='"+m.id+"' and request_id='"+faultRequest.requestId+"'"));
pass('failed last waiting did not change room version',preFault.version,(await snapshot(m,faulted.id)).version);
sql('drop trigger gm20_qa_fault on gm20_canonical_private.terminal_outbox; drop function gm20_canonical_private.qa_fault();');
expectOk(await api(m,'waiting',faultRequest),'retry after rollback');authority(faulted,await result(h,faulted));
pass('retry writes scoped history exactly once','3',sql("select count(*) from gm06_canonical.histories h join gm06_canonical.results r using(result_id) where r.room_ref_id='"+faulted.id+"'"));
await consent(h,'personal',false);await consent(m,'personal',false);await consent(h,'group',false);await consent(m,'group',false);

// Server commits a ballot; a local proxy drops its response before client receives it.
const lost=await room();const lostSnap=await snapshot(h,lost.id);
const lostRequest={...versionArgs(lost.id,lostSnap),requestId:requestId('response-loss'),votes:votesFor(lostSnap.pool,()=> 'WANT')};
const proxy=createServer(async(req,res)=>{
 try{const parts=[];for await(const chunk of req)parts.push(chunk);
  const upstream=await fetch(base+'/rest/v1/rpc/dish_session',{method:'POST',headers:{apikey:key,authorization:'Bearer '+h.token,'content-type':'application/json'},body:Buffer.concat(parts)});
  await upstream.arrayBuffer();res.destroy();
 }catch{res.destroy();}
});
await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
let dropped=false;
try{await fetch('http://127.0.0.1:'+proxy.address().port,{method:'POST',body:JSON.stringify({command:'submit',payload:{contractVersion,...lostRequest}})});}catch{dropped=true;}
await new Promise(resolve=>proxy.close(resolve));
pass('actual response-loss transport failed locally',true,dropped);
expectOk(await api(h,'submit',lostRequest),'retry after actual lost response');
pass('lost response retry keeps one ballot','1',sql("select count(*) from dish_v4_private.ballots where room_id='"+lost.id+"' and user_id='"+h.id+"' and round=1"));
pass('lost response retry keeps one ACK','1',sql("select count(*) from gm20_canonical_private.request_acks where user_id='"+h.id+"' and request_id='"+lostRequest.requestId+"'"));

// Distinct attempts for the same accepted content do not append ballots.
const partial=await room();const p0=await snapshot(h,partial.id);
const votes=votesFor(p0.pool,()=> 'OK'),same={...versionArgs(partial.id,p0),requestId:requestId('content'),votes};
const dup=await Promise.all(Array.from({length:5},()=>api(h,'submit',same)));dup.forEach(r=>expectOk(r,'duplicate submit'));
pass('five submit retries same ACK',true,dup.every(r=>JSON.stringify(r)===JSON.stringify(dup[0])));
expectOk(await api(h,'submit',{...same,requestId:requestId('same-content')}),'new request same accepted content');
pass('one accepted ballot row','1',sql("select count(*) from dish_v4_private.ballots where room_id='"+partial.id+"' and round=1"));
expectFail(await api(h,'submit',{...same,requestId:requestId('changed-content'),votes:votesFor(p0.pool,()=> 'WANT')}),'ALREADY_SUBMITTED',409,'accepted intent cannot change votes');
await send(m,partial,()=> 'OK');let r2=await allWait(partial);
pass('all OK opens real R2',[2,10,3,null],[r2.round,r2.pool.length,r2.removalCap,r2.result]);
expectFail(await api(h,'submit',{...versionArgs(partial.id,r2),requestId:requestId('cap-plus-one'),votes:votesFor(r2.pool,(_,i)=>i<4?'REMOVE':'KEEP')}),'REMOVE_LIMIT',409,'actual R2 cap plus one rejected');
pass('invalid cap adds no R2 ACK/ballot','0',sql("select count(*) from dish_v4_private.ballots where room_id='"+partial.id+"' and round=2"));
await send(h,partial,(_,i)=>i<3?'REMOVE':'KEEP');await send(m,partial,()=> 'KEEP');r2=await allWait(partial);terminal=r2.result;
pass('R2 KEEP does not add points',true,terminal.topDishes.every(t=>t.score===2));
pass('R2 scoring cohort persisted',2,terminal.round1BallotCount);authority(partial,terminal);

async function singleton(remove){
 const r=await room();let before=await snapshot(h,r.id);const retained=before.pool[0].dishId;
 await send(h,r,d=>d.dishId===retained?'OK':'NO');await send(m,r,()=> 'OK');let second=await allWait(r);
 pass('singleton opens real R2 '+remove,[2,1,1,null],[second.round,second.pool.length,second.removalCap,second.result]);
 pass('singleton R2 gets new row ID '+remove,false,before.pool.some(d=>d.roundDishId===second.pool[0].roundDishId));
 pass('no implicit R2 ballots '+remove,'0',sql("select count(*) from dish_v4_private.ballots where room_id='"+r.id+"' and round=2"));
 await send(h,r,()=>remove?'REMOVE':'KEEP');await send(m,r,()=> 'KEEP');terminal=(await allWait(r)).result;
 pass('singleton terminal pairing '+remove,remove?['NO_CONSENSUS','ALL_REMOVED',0]:['DECIDED','ACCEPTABLE_FINAL',1],[terminal.status,terminal.reasonCode,terminal.topDishes.length]);
 if(!remove)pass('singleton winner uses final-round row',second.pool[0].roundDishId,terminal.winner.roundDishId);
 else pass('all removed has no fabricated winner',null,terminal.winner);
 authority(r,terminal);return {r,terminal};
}
await singleton(true);await singleton(false);
const empty=await room();await send(h,empty,()=> 'NO');await send(m,empty,()=> 'OK');terminal=(await allWait(empty)).result;
pass('empty R1 persists no-consensus',[1,'EMPTY_INTERSECTION',null,[],null,null],[terminal.round,terminal.reasonCode,terminal.winner,terminal.topDishes,terminal.scoreVersion,terminal.rankingVersion]);authority(empty,terminal);

// Host quorum uses current round denominator; timeout uses min1, not majority.
const u3=await guest('third'),u4=await guest('fourth');const q=await room([h,m,u3,u4]);
await send(h,q,()=> 'OK');await waiting(h,q);await send(m,q,()=> 'OK');let qs=await snapshot(h,q.id);
expectFail(await api(h,'finalize',{requestId:requestId('half'),roomId:q.id,expectedVersion:qs.version}),'NOT_READY',409,'exactly half cannot end waiting');
await send(u3,q,()=> 'OK');qs=await snapshot(h,q.id);
const majorityRequest={requestId:requestId('majority'),roomId:q.id,expectedVersion:qs.version};
const majorityAck=await api(h,'finalize',majorityRequest);expectOk(majorityAck,'host current-round majority');
qs=await snapshot(h,q.id);pass('majority R1 advances with zero R2 ACK',[2,0,null],[qs.round,qs.submittedCount,qs.waitingStartedAt]);
expectFail(await api(h,'finalize',{requestId:requestId('r2-no-ack'),roomId:q.id,expectedVersion:qs.version}),'NOT_READY',409,'R1 majority cannot finalize empty R2');
await send(u4,q,()=> 'KEEP');await waiting(u4,q);qs=await snapshot(h,q.id);
expectFail(await api(h,'finalize',{requestId:requestId('r2-minority'),roomId:q.id,expectedVersion:qs.version}),'NOT_READY',409,'one R2 ballot not host majority');
sql("update dish_v4_private.sessions set waiting_started_at=clock_timestamp()-interval '61 seconds' where room_id='"+q.id+"';");
for(let i=0;i<30;i++){qs=await snapshot(h,q.id);if(qs.result)break;await new Promise(r=>setTimeout(r,1000));}
pass('real worker timeout accepts minority cohort','DECIDED',qs.result?.status);
pass('R1 score cohort differs from R2 submittedCount',[3,1],[qs.result.round1BallotCount,qs.submittedCount]);
pass('timeout R2 points use only R1',true,qs.result.topDishes.every(t=>t.score===3));authority(q,qs.result);
pass('accepted finalize receipt replays after terminal',majorityAck,await api(h,'finalize',majorityRequest));authority(q,qs.result);

// Boundary denominators beyond the four-person timeout case above.
const quorumPeople=[h,m,u3,u4];while(quorumPeople.length<20)quorumPeople.push(await guest('quorum-'+quorumPeople.length));
for(const size of [2,3,5,20]){
 if(size===20)for(const person of quorumPeople){await consent(person,'personal',true);await consent(person,'group',true);}
 const qr=await room(quorumPeople.slice(0,size));const half=Math.floor(size/2);
 for(const person of qr.people.slice(0,half))await send(person,qr,()=> 'OK');
 await waiting(h,qr);let before=await snapshot(h,qr.id);
 expectFail(await api(h,'finalize',{requestId:requestId('boundary-half'),roomId:qr.id,expectedVersion:before.version}),'NOT_READY',409,'host half rejected M='+size);
 await send(qr.people[half],qr,()=> 'OK');before=await snapshot(h,qr.id);
 expectOk(await api(h,'finalize',{requestId:requestId('boundary-majority'),roomId:qr.id,expectedVersion:before.version}),'host majority M='+size);
 const after=await snapshot(h,qr.id);
 pass('host majority locks denominator M='+size,[size,2,0],[after.memberCount,after.round,after.submittedCount]);
 if(size===20){
  await send(h,qr,()=> 'KEEP');await waiting(h,qr);
  sql("update dish_v4_private.sessions set waiting_started_at=clock_timestamp()-interval '61 seconds' where room_id='"+qr.id+"';");
  let finished;for(let i=0;i<30;i++){finished=await snapshot(h,qr.id);if(finished.result)break;await new Promise(r=>setTimeout(r,1000));}
  pass('20-member actual terminal keeps R1 cohort',[20,11,1],[finished.memberCount,finished.result?.round1BallotCount,finished.submittedCount]);
  authority(qr,finished.result);
  pass('20-member group consent audience persists atomically','20',sql("select count(*) from gm06_canonical.history_audience a join gm06_canonical.histories h using(history_id,result_id) where h.result_id='"+finished.result.resultId+"' and h.scope='group'"));
  if(withHistoryNames){
   const group=expectOk(await api(h,'history'),'GM-42 maximum roster').items.find(i=>i.roomId===qr.id&&i.scope==='group');
   pass('GM-42 locked roster contains 20 names despite 11 ballots',[
    {displayName:'QA host',role:'HOST'},...Array.from({length:19},()=>({displayName:'Canonical member',role:'MEMBER'}))
   ],group?.participants);
  }
 }

}

// Actual last-submit / host / worker race at the current deadline boundary.
const raced=await room([h,m,u3]);await send(h,raced,()=> 'WANT');await send(m,raced,()=> 'WANT');await waiting(h,raced);
const raceSnap=await snapshot(h,raced.id);
sql("update dish_v4_private.sessions set waiting_started_at=clock_timestamp()-interval '59.95 seconds' where room_id='"+raced.id+"';");
const raceReplies=await Promise.all([
 api(u3,'submit',{...versionArgs(raced.id,raceSnap),requestId:requestId('race-last-submit'),votes:votesFor(raceSnap.pool,()=> 'WANT')}),
 api(h,'finalize',{requestId:requestId('race-host'),roomId:raced.id,expectedVersion:raceSnap.version})]);
pass('race replies are ACK or explicit conflict/closed',true,raceReplies.every(r=>r.body.ok||['VERSION_CONFLICT','INVALID_ROOM_STATE','ROUND_CLOSED','NOT_READY'].includes(r.body.error?.messageKey)));
let raceFinal;for(let i=0;i<30;i++){raceFinal=await snapshot(h,raced.id);if(raceFinal.result)break;await new Promise(r=>setTimeout(r,1000));}
pass('host-submit-timeout race reaches terminal','DECIDED',raceFinal.result?.status);authority(raced,raceFinal.result);
pass('race result refetch keeps canonical projection',raceFinal.result,await result(m,raced));authority(raced,raceFinal.result);
pass('race scores use committed R1 cohort',true,raceFinal.result.topDishes.every(t=>t.score===2*raceFinal.result.round1BallotCount));
pass('race terminal cohort matches stored ACK count',Number(sql("select count(*) from dish_v4_private.ballots where room_id='"+raced.id+"' and round=1")),raceFinal.result.round1BallotCount);
expectFail(await api(h,'finalize',{requestId:requestId('choose-winner'),roomId:raced.id,expectedVersion:raceFinal.version,winner:raceFinal.result.winner.dishId},{requestValid:false}),'UNSUPPORTED_FIELD',400,'host cannot supply winner');

// Expired WAITING is rejected even before the worker's next tick; exact old ACK
// remains a historical receipt and does not re-open or mutate the room.
const expired=await room();const expReceipt=await send(h,expired,()=> 'OK');await waiting(h,expired);const expSnap=await snapshot(m,expired.id);
sql("begin;select set_config('dish_v4.writer','on',true);update public.rooms set created_at=clock_timestamp()-interval '2 hours',expires_at=clock_timestamp()-interval '1 hour',version=version+1 where id='"+expired.id+"';commit;");
expectFail(await api(m,'submit',{...versionArgs(expired.id,expSnap),requestId:requestId('expired-submit'),votes:votesFor(expSnap.pool,()=> 'OK')}),'ROOM_EXPIRED',410,'expired WAITING rejects new ballot');
pass('expired WAITING adds no ballot','1',sql("select count(*) from dish_v4_private.ballots where room_id='"+expired.id+"'"));
pass('old receipt after expiry replays without resurrection',expReceipt.response,await api(h,'submit',expReceipt.request));
pass('expired state remains terminal','EXPIRED',sql("select state from public.rooms where id='"+expired.id+"'"));

// Scoped consent is copied at start and checked live before/after finalization.
async function consent(u,scope,value){expectOk(await legacyRpc(u,'update_history_consent',{requestId:randomUUID(),scope,consent:value}),'scoped consent');}
await consent(h,'personal',true);await consent(m,'personal',true);await consent(h,'group',true);await consent(m,'group',true);
const noHistoryWinner=await room();await send(h,noHistoryWinner,()=> 'NO');await send(m,noHistoryWinner,()=> 'OK');
const noHistoryResult=(await allWait(noHistoryWinner)).result;
pass('no-consensus history retains null winner and empty podium',true,expectOk(await api(h,'history'),'no-consensus history').items.filter(i=>i.roomId===noHistoryWinner.id).every(i=>i.result.status==='NO_CONSENSUS'&&i.result.winner===null&&i.result.topDishes.length===0));
pass('no-consensus scoped histories really persisted','3',sql("select count(*) from gm06_canonical.histories where result_id='"+noHistoryResult.resultId+"'"));
const revokedBefore=await room();await consent(m,'personal',false);await send(h,revokedBefore,()=> 'WANT');await send(m,revokedBefore,()=> 'WANT');
const revokedResult=(await allWait(revokedBefore)).result;
pass('revoked before finalize prevents personal write','0',sql("select count(*) from gm06_canonical.histories where result_id='"+revokedResult.resultId+"' and scope='personal' and owner_user_id='"+m.id+"'"));
pass('personal revoke does not suppress valid group consent','1',sql("select count(*) from gm06_canonical.histories where result_id='"+revokedResult.resultId+"' and scope='group'"));
await consent(m,'personal',true);
const historyRoom=await room();
if(withHistoryNames)sql("begin;select set_config('dish_v4.writer','on',true);update public.members set nickname='Changed after lock',version=version+1 where room_id='"+historyRoom.id+"' and user_id='"+m.id+"';commit;");
await send(h,historyRoom,()=> 'WANT');await send(m,historyRoom,()=> 'WANT');const hr=(await allWait(historyRoom)).result;
const page=expectOk(await api(h,'history'),'canonical history');const items=page.items.filter(i=>i.roomId===historyRoom.id);
pass('personal and group writer share canonical result',2,items.length);pass('history reads writer projection exactly',true,items.every(i=>JSON.stringify(i.result)===JSON.stringify(hr)));
const personal=items.find(i=>i.scope==='personal'),group=items.find(i=>i.scope==='group');
if(withHistoryNames){
 const expectedNames=[{displayName:'QA host',role:'HOST'},{displayName:'Canonical member',role:'MEMBER'}];
 pass('GM-42 history keeps lock-time names on personal and group entries',[expectedNames,expectedNames],items.map(i=>i.participants));
 pass('GM-42 outsider has no matching history',false,expectOk(await api(x,'history'),'outsider history').items.some(i=>i.roomId===historyRoom.id));
 pass('GM-42 raw snapshot tables are private','t',sql("select not has_schema_privilege('authenticated','gm42_private','USAGE') and not has_schema_privilege('service_role','gm42_private','USAGE')"));
}
expectOk(await api(h,'deleteHistory',{requestId:requestId('delete-personal'),historyId:personal.historyId}),'delete personal payload');
pass('deleted payload receipt survives','1',sql("select count(*) from gm06_canonical.history_receipts where result_id='"+hr.resultId+"' and scope='personal' and owner_user_id='"+h.id+"'"));
pass('reconnect does not recreate history',false,expectOk(await api(h,'history'),'history after delete').items.some(i=>i.historyId===personal.historyId));
pass('deleted history does not affect terminal',hr,await result(h,historyRoom));
// 0015 soft delete: the app's delete_history hides a group meal only for the person who deleted it.
const hideGroup={requestId:requestId('hide-group'),history_id:group.historyId};
const hiddenAck=await legacyRpc(m,'delete_history',hideGroup);expectOk(hiddenAck,'member deletes the group meal');
pass('the deleter no longer sees the group meal',false,expectOk(await api(m,'history'),'member after delete').items.some(i=>i.historyId===group.historyId));
pass('the other member keeps the group meal',true,expectOk(await api(h,'history'),'host after delete').items.some(i=>i.historyId===group.historyId));
pass('the shared group row stays stored','1',sql("select count(*) from gm06_canonical.histories where history_id='"+group.historyId+"'"));
pass('the delete is recorded for the deleter only','1',sql("select count(*) from gm21_private.canonical_history_hidden where history_id='"+group.historyId+"' and user_id='"+m.id+"'"));
pass('repeating the delete replays the same answer',hiddenAck,await legacyRpc(m,'delete_history',hideGroup));
expectOk(await api(m,'deleteHistory',{requestId:requestId('hide-group-again'),historyId:group.historyId}),'deleting it again is a no-op');
pass('a second delete changes nothing for others',true,expectOk(await api(h,'history'),'host after second delete').items.some(i=>i.historyId===group.historyId));
await consent(m,'group',false);
pass('group revoke hides history live',false,expectOk(await api(h,'history'),'history after revoke').items.some(i=>i.historyId===group.historyId));
// Operational room cleanup leaves retained canonical projection available via history.
const memberPersonal=expectOk(await api(m,'history'),'member personal history').items.find(i=>i.roomId===historyRoom.id&&i.scope==='personal');
if(withHistoryNames)pass('GM-42 group revoke leaves personal result without the roster',false,Object.hasOwn(memberPersonal,'participants'));
if(withHistoryNames){
 // The base GM-20 flow already uses the shared pair's snapshot allowance.
 const historyHost=await guest('GM-42 history host'),historyMember=await guest('GM-42 history member');
 const historyPair=[historyHost,historyMember];
 await consent(historyHost,'personal',true);
 await consent(historyMember,'personal',true);
 await consent(historyHost,'group',true);
 const lateRoom=await room(historyPair);
 await consent(historyMember,'group',true);
 await send(historyHost,lateRoom,()=> 'WANT');await send(historyMember,lateRoom,()=> 'WANT');await allWait(lateRoom);
 const late=expectOk(await api(historyHost,'history'),'late consent history').items.filter(i=>i.roomId===lateRoom.id);
 pass('GM-42 opt-in after lock keeps only the personal result',[['personal',false]],late.map(i=>[i.scope,Object.hasOwn(i,'participants')]));
 const previouslyLocked=await room(historyPair);
 // Simulate a room that acquired its roster on 0057, before lock-time names existed.
 sql("delete from gm42_private.locked_names where room_id='"+previouslyLocked.id+"'");
 await send(historyHost,previouslyLocked,()=> 'WANT');await send(historyMember,previouslyLocked,()=> 'WANT');await allWait(previouslyLocked);
 const oldItems=expectOk(await api(historyHost,'history'),'history for previously locked room').items.filter(i=>i.roomId===previouslyLocked.id);
 pass('GM-42 pre-snapshot history still has both scopes without names',{
  scopes:['group','personal'],withNames:0
 },{scopes:oldItems.map(i=>i.scope).sort(),withNames:oldItems.filter(i=>Object.hasOwn(i,'participants')).length});
 const deletable=await room(historyPair);await send(historyHost,deletable,()=> 'WANT');await send(historyMember,deletable,()=> 'WANT');await allWait(deletable);
 const deletableGroup=expectOk(await api(historyHost,'history'),'group history before delete').items.find(i=>i.roomId===deletable.id&&i.scope==='group');
 const deletionRequest={requestId:requestId('delete-group'),historyId:deletableGroup.historyId};
 const deletion=expectOk(await api(historyHost,'deleteHistory',deletionRequest),'group history delete');
 pass('GM-42 group delete replay keeps the same ACK',deletion,expectOk(await api(historyHost,'deleteHistory',deletionRequest),'group history replay'));
 // 0015: the host's delete only hides it for the host, so the other member keeps the entry with its names.
 const keptForMember=expectOk(await api(historyMember,'history'),'member after group delete').items.find(i=>i.historyId===deletableGroup.historyId);
 pass('GM-42 group delete keeps the entry and names for the other member',[false,true,'1'],[
  expectOk(await api(historyHost,'history'),'host after group delete').items.some(i=>i.historyId===deletableGroup.historyId),
  Object.hasOwn(keptForMember??{},'participants'),
  sql("select count(*) from gm42_private.history_names where history_id='"+deletableGroup.historyId+"'")]);
 pass('GM-42 hidden group entry also drops the roster from the deleter\'s personal entry',[['personal',false]],
  expectOk(await api(historyHost,'history'),'host personal after group delete').items.filter(i=>i.roomId===deletable.id).map(i=>[i.scope,Object.hasOwn(i,'participants')]));
 // 0015 + GM-46: soft-deleting a user's personal history excludes it from hasRecentHistory and avoid-recent.
 const avoidUser=await guest('Avoid Soft Delete Host'),avoidPeer=await guest('Avoid Soft Delete Peer');
 await consent(avoidUser,'personal',true);
 const avoidRoom=await room([avoidUser,avoidPeer]);
 await send(avoidUser,avoidRoom,()=> 'WANT');await send(avoidPeer,avoidRoom,()=> 'WANT');await allWait(avoidRoom);
 const avoidEntry=expectOk(await api(avoidUser,'history'),'personal history before soft delete').items.find(i=>i.roomId===avoidRoom.id&&i.scope==='personal');
 pass('GM-46 hasRecentHistory true before personal soft delete',true,expectOk(await api(avoidUser,'getDefaultPreferences'),'default prefs before soft delete').hasRecentHistory);
 expectOk(await api(avoidUser,'deleteHistory',{requestId:requestId('delete-personal-avoid'),historyId:avoidEntry.historyId}),'soft delete personal history');
 pass('GM-46 hasRecentHistory false after personal soft delete',false,expectOk(await api(avoidUser,'getDefaultPreferences'),'default prefs after soft delete').hasRecentHistory);
 const expiring=await room(historyPair);await send(historyHost,expiring,()=> 'WANT');await send(historyMember,expiring,()=> 'WANT');await allWait(expiring);
 const expiringGroup=expectOk(await api(historyHost,'history'),'group before expiry').items.find(i=>i.roomId===expiring.id&&i.scope==='group');
 sql("begin; update public.consents set expires_at=clock_timestamp(),version=version+1 where id in (select consent_id from gm06_canonical.history_audience where history_id='"+expiringGroup.historyId+"'); select gm17_private.cleanup(); commit;");
 const afterExpiry=expectOk(await api(historyHost,'history'),'group after expiry').items.filter(i=>i.roomId===expiring.id);
 pass('GM-42 group expiry hides names on remaining personal history',[['personal',false]],afterExpiry.map(i=>[i.scope,Object.hasOwn(i,'participants')]));
}
sql("begin;select set_config('dish_v4.writer','on',true);update public.rooms set created_at=clock_timestamp()-interval '3 days',expires_at=clock_timestamp()-interval '2 days',version=version+1 where id='"+historyRoom.id+"';select set_config('dish_v4.writer','off',true);select gm17_private.cleanup();commit;");
const retained=expectOk(await api(m,'history'),'retained history after room cleanup').items.find(i=>i.historyId===memberPersonal.historyId);
pass('history after room cleanup keeps exact projection',hr,retained?.result);
pass('canonical card mapping retained without operational room','t',sql("select exists(select 1 from gm20_canonical_private.result_round_rows where result_id='"+hr.resultId+"') and not exists(select 1 from public.rooms where id='"+historyRoom.id+"')"));

const afterB=JSON.parse(sql("select coalesce(jsonb_object_agg(id::text,projection),'{}'::jsonb) from dish_v4_private.results"));
pass('pre-existing B result projections retain exact IDs/bytes',true,Object.entries(oldB).every(([id,projection])=>JSON.stringify(projection)===JSON.stringify(afterB[id])));

if(withResultMetadata){
 const baseline='dish-session-v4/roadmap-v2/GM-07.B';
 const baselineApi=async (user,command,args={})=>expectOk(await legacyRpc(user,'dish_session',{
  command,payload:{contractVersion:baseline,...args}
 }),`GM-43 baseline ${command}`);
 const owner=await guest('GM43 host'),member=await guest('GM43 member');
 expectOk(await legacyRpc(owner,'register_push_device',{requestId:requestId('register'),device_id:randomUUID(),
  token:'ExponentPushToken[gm43-synthetic]',permission:'granted'}),'register synthetic sender destination');
 for(const status of ['DECIDED','NO_CONSENSUS']){
  const {roomId,code}=await baselineApi(owner,'create',{requestId:requestId('create'),displayName:'GM43 host',
   settings:{dishCount:10,mealSlot:'lunch',desiredAt:null},preferences:pref});
  await baselineApi(member,'join',{requestId:requestId('join'),code,displayName:'GM43 member'});
  const guestView=await baselineApi(member,'snapshot',{roomId});
  await baselineApi(member,'updatePreferences',{requestId:requestId('ready'),roomId,expectedVersion:guestView.version,preferences:guestView.ownPreferences});
  const ready=await baselineApi(owner,'snapshot',{roomId});
  await baselineApi(owner,'start',{requestId:requestId('start'),roomId,expectedVersion:ready.version});
  for(const user of [owner,member]){
   const view=await baselineApi(user,'snapshot',{roomId});
   const intent={...versionArgs(roomId,view),requestId:requestId('submit'),
    votes:votesFor(view.pool,()=>status==='DECIDED'?'WANT':'NO')};
   const ack=await baselineApi(user,'submit',intent);
   pass(`GM-43 ${status} submit ACK replay`,ack,await baselineApi(user,'submit',intent));
  }
  const {resultId}=await baselineApi(owner,'result',{roomId});
  for(const [user,recipient] of [[owner,'host'],[member,'member'],[x,'outsider']]){
   const inbox=await legacyRpc(user,'list_partner_inbox',{});
   assert.equal(inbox.status,200);
   const rows=inbox.body.filter(item=>item.metadata?.resultId===resultId);
   pass(`GM-43 ${status} ${recipient} final inbox metadata`,recipient==='outsider'?[]:[{
    roomId,resultId,status,contractVersion:baseline,eventVersion:1
   }],rows.map(item=>item.metadata));
  }
  pass(`GM-43 ${status} one baseline event after replay`,'1',sql("select count(*) from public.events where dish_v4_result_id='"+resultId+"'"));
  const claims=JSON.parse(sql("begin; set local request.jwt.claim.role='service_role'; select public.claim_push_deliveries(100); commit;"));
  const claim=claims.find(d=>d.resultId===resultId);
  assert.ok(claim,`GM-43 ${status} is claimable`);
  pass(`GM-43 ${status} sender payload contains only typed references`,{
   type:'room_result',eventId:claim.eventId,roomId,resultId,status,contractVersion:baseline,eventVersion:1
  },notification(claim).data);
 }
}

const schema=spawnSync(process.env.GM_V4_PYTHON||'python',['scripts/validate_dish_v4_schema.py','--schema','docs/architecture/schemas/dish-session-v4b-supplement.schema.json','--stdin'],{cwd:root,encoding:'utf8',input:'['+contractSamples.join(',')+']',maxBuffer:2*1024*1024});
assert.equal(schema.status,0,'B-supplement schema validation: '+schema.stderr.slice(0,1500));const validated=JSON.parse(schema.stdout);
if(process.env.GM20_CANONICAL_BRUNO==='1'){
 const bh=await guest('Bruno canonical host'),bm=await guest('Bruno canonical member'),bx=await guest('Bruno canonical outsider');
 const br=await room([bh,bm]);const bs=await snapshot(bh,br.id);
 const dir=resolve(root,'supabase/tests/bruno/GM-20-canonical/environments');await mkdir(dir,{recursive:true});
 const env={runId:project,baseUrl:base,anonKey:key,hostToken:bh.token,memberToken:bm.token,outsiderToken:bx.token,roomId:br.id,roomVersion:bs.version,poolVersion:bs.poolVersion,round:bs.round};
 assert.ok(Object.values(env).every(v=>!/[\r\n]/.test(String(v))));
 const path=resolve(dir,'Local.runtime.private.bru');
 await writeFile(path,'vars {\n'+Object.entries(env).map(([k,v])=>'  '+k+': '+v).join('\n')+'\n}\n',{mode:0o600});await chmod(path,0o600);
 console.log('BRUNO_READY: select ignored Local.runtime.private; credentials not printed');
}
const migrationPaths=readdirSync(resolve(root,'supabase/archive/migrations-2026-11')).filter(name=>/^(?:003[5-9]|0040)_.*\.sql$/.test(name)).sort().map(name=>'supabase/archive/migrations-2026-11/'+name);
assert.deepEqual(migrationPaths.map(path=>path.slice(path.lastIndexOf('/')+1)),['0035_gm20_canonical_writer.sql','0036_gm21_canonical_history.sql','0037_gm22_invitation_admission.sql','0038_gm23_canonical_notifications.sql','0039_history_consent_read.sql','0040_v4_preference_validation.sql'],'full producer/consumer and preference hotfix migration chain');
const paths=[...migrationPaths,'scripts/gm20_canonical_http.mjs','scripts/gm20_canonical_check.py','scripts/dish_policy_worker.py','tests/fixtures/decision-v4/cases.json'];
const databaseSchemaVersion=sql("select schema_version from public.schema_versions where schema_version='0.16.0' and contract_id='food-v1/roadmap-v2/GM-21.4' and upstream_revision='GM21.4/0039_history_consent_read' order by installed_at desc limit 1");
pass('caller-consent read migration record is installed','0.16.0',databaseSchemaVersion);
const latestDatabaseSchemaVersion=sql("select schema_version from public.schema_versions where schema_version='0.16.1' and contract_id='dish-session-v4/roadmap-v2/GM-07.B' and upstream_revision='GM07.B/0040_v4_preference_validation'");
pass('GM-07.B preference validation hotfix migration is installed','0.16.1',latestDatabaseSchemaVersion);
const report={fixtureOnly:true,result:'Pass',scope:'owned synthetic Auth/REST QA; no real votes or production',caseCount:results.length,cases:results,schema:validated,
 contractVersion,policyVersion,producer:{task:'GM-20',version:'GM-20.4',migration:'0035_gm20_canonical_writer.sql',schemaVersion:'0.12.0'},schemaVersion:databaseSchemaVersion,databaseSchemaVersion,latestDatabaseSchemaVersion,
 applicationDatabaseChanged:false,privateBrunoEnvironmentWritten:process.env.GM20_CANONICAL_BRUNO==='1',credentialsInEvidence:false,
 sourceHashes:Object.fromEntries(paths.map(p=>[p,createHash('sha256').update(readFileSync(p)).digest('hex')]))};
await mkdir(reportDirectory,{recursive:true});
await writeFile(resolve(reportDirectory,'http-results.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({result:'Pass',cases:results.length,envelopes:validated.envelopesValidated}));
