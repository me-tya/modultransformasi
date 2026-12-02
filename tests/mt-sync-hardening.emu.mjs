import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, runTransaction, setLogLevel } from 'firebase/firestore';

setLogLevel('error');
const env=await initializeTestEnvironment({projectId:'demo-mt',firestore:{rules:readFileSync('firestore.rules','utf8'),host:'127.0.0.1',port:8080}});
const html=readFileSync('index.html','utf8'),kw=readFileSync('project-selection-workflow-2027.js','utf8');
const cp=v=>JSON.parse(JSON.stringify(v));
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,k)=>(o[k]=x[k],o),{}):x);
const part=(source,a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+1);assert(i>=0&&j>i);return source.slice(i,j)};
const mail=id=>id+'@kemenkeu.go.id';
const actual=id=>env.authenticatedContext(id,{email:mail(id)}).firestore();
// Convert objects from the Node VM realm into the SDK realm. In the browser both are the same realm.
const adapter=db=>({
 collection:c=>({doc:id=>doc(db,c,id)}),
 runTransaction:fn=>runTransaction(db,tx=>fn({get:async ref=>{const d=await tx.get(ref);return {exists:d.exists(),data:()=>d.data()}},set:(r,d)=>tx.set(r,cp(d)),delete:r=>tx.delete(r),update:(r,d)=>tx.update(r,cp(d))})),
 batch:()=>{throw Error('Unexpected batch in ordinary sync')}
});
const initial={programs:{A:{id:'A',name:'old A'},B:{id:'B',name:'old B'},C:{id:'C',name:'old C'}}};
function editor(id,db,changes){
 let rows=[];const local=cp(initial);for(const [key,val] of Object.entries(changes))local.programs[key].name=val;
 const last={programs:Object.fromEntries(Object.entries(initial.programs).map(([k,v])=>[k,canon(v)]))};
 const ctx=vm.createContext({FB:{db:adapter(db),last,ready:true,sessionEpoch:1,auth:{currentUser:{uid:id,email:mail(id)}}},ME:{role:'PMOK',email:mail(id)},fsDocs:()=>cp(local),stab:canon,fsClean:x=>x,fsImportRead:()=>cp(rows),fsImportWrite:x=>{rows=cp(x);return true},fsImportStage:x=>{rows.push(...cp(x));return true},fsImportAllowed:()=>true,TextEncoder,document:{querySelector:()=>null},busy:()=>{},busyOff:()=>{},toast:()=>{},setDbBadge:()=>{},fbErr:e=>e.message,fsQueueRecovery:()=>{},console:{warn:()=>{}},Date,setTimeout,clearTimeout,fsLastAck:null,fsBlocked:new Map(),fsDeferred:new Map()});
 vm.runInContext(part(html,'function fsSkipDirect(c,id)','function applyCol(c,docs)'),ctx);
 return {run:()=>ctx.fsFlushCore(),pending:()=>rows,ctx}
}
function wideEditor(id,db){
 const ctx=vm.createContext({FB:{db:adapter(db),auth:{currentUser:{uid:id,email:mail(id)}},sessionEpoch:1},wideReady:()=>{},wideContractKey:y=>'ps27wide-contract-'+y,wideAck:()=>{},list:()=>[{id:'A'},{id:'B'}],can:()=>true,quarterEnd:()=> '2027-03-31',wideValidate:()=>{},Date});
 vm.runInContext(part(kw,'async function wideWrite(','async function wideSave('),ctx);return ctx.wideWrite
}
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const id of ['alpha','beta','viewer'])await setDoc(doc(db,'users',mail(id)),{email:mail(id),aktif:true,role:id==='viewer'?'KETUA':'PMOK',unit:'BaTii'});
  await setDoc(doc(db,'config','akses'),{v:{}});
  for(const [id,data] of Object.entries(initial.programs))await setDoc(doc(db,'programs',id),data);
 });
 const a=actual('alpha'),b=actual('beta');
 const read=async(c,id)=>(await getDoc(doc(a,c,id))).data();
 const e1=editor('alpha',a,{A:'alpha edit'}),e2=editor('beta',b,{B:'beta edit'});
 await Promise.all([e1.run(),e2.run()]);
 console.log('Independent save status:',e1.ctx.FB.st,e1.ctx.FB.err||'',e2.ctx.FB.st,e2.ctx.FB.err||'');
 assert.equal((await read('programs','A')).name,'alpha edit');assert.equal((await read('programs','B')).name,'beta edit');assert.equal(e1.pending().length+e2.pending().length,0);
 console.log('PASS: two authenticated PMOK accounts can save different programs concurrently');
 const e3=editor('alpha',a,{C:'alpha C'}),e4=editor('beta',b,{C:'beta C'});
 await Promise.all([e3.run(),e4.run()]);
 console.log('Concurrent save status:',e3.ctx.FB.st,e3.ctx.FB.err||'',e4.ctx.FB.st,e4.ctx.FB.err||'');
 const winner=(await read('programs','C')).name;
 assert(['alpha C','beta C'].includes(winner));assert.equal(e3.pending().length+e4.pending().length,1);
 assert.equal((e3.pending()[0]||e4.pending()[0]).id,'C');
 console.log('PASS: actual Firestore concurrent same-record conflict preserves one winning write and one pending draft');
 const wa=wideEditor('alpha',a),wb=wideEditor('beta',b),wv=wideEditor('viewer',actual('viewer'));
 const rec=(id,base,targets)=>({kind:'row',programId:id,quarter:1,base,patch:{targets,targetCount:'1'}});
 const keyA='ps27wide-row-2027-A-1',keyB='ps27wide-row-2027-B-1';
 await Promise.all([wa(keyA,rec('A',0,'A target'),2027),wb(keyB,rec('B',0,'B target'),2027)]);
 assert.equal((await read('kwideLinks',keyA)).fields.targets,'A target');assert.equal((await read('kwideLinks',keyB)).fields.targets,'B target');
 await assert.rejects(wb(keyA,rec('A',0,'stale'),2027),/Konflik/);
 await assert.rejects(wv(keyA,rec('A',1,'unauthorized'),2027));
 assert.equal((await read('kwideLinks',keyA)).fields.targets,'A target');
 console.log('PASS: K-Wide independent program records, stale revision rejection, and role restrictions in emulator');
}finally{await env.cleanup()}
