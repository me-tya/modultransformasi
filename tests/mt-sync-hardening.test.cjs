const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const part=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i+1);assert(i>=0&&j>i,a);return html.slice(i,j)};
const canon=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,k)=>(o[k]=x[k],o),{}):x);
const cp=v=>JSON.parse(JSON.stringify(v));
const map=(docs)=>Object.fromEntries(Object.entries(docs).map(([c,rows])=>[c,Object.fromEntries(Object.entries(rows).map(([id,d])=>[id,canon(d)]))]));
function env(server,base,local,{quotaAt=0,onRead}={}){
 let rows=[],reads=0,writes=0,alerts=[],recovery=[];
 const db={collection:c=>({doc:id=>({c,id})}),runTransaction:async fn=>{
  const pending=[];
  const tx={get:async ({c,id})=>{reads++;if(quotaAt&&reads===quotaAt)throw Object.assign(Error('quota exceeded'),{code:'resource-exhausted'});
   const d=server[c]?.[id];if(onRead)await onRead({c,id},context);return {exists:d!==undefined,data:()=>cp(d)}},
   set:(r,d)=>pending.push([r,cp(d)]),delete:r=>pending.push([r,null])};
  const ret=await fn(tx);for(const [{c,id},d] of pending){server[c]??={};if(d===null)delete server[c][id];else server[c][id]=d;writes++}return ret
 },batch:()=>{throw Error('unexpected unguarded batch')}};
 const context=vm.createContext({FB:{db,last:map(base),ready:true,bootstrapping:false},ME:{role:'PMOK',email:'a@kemenkeu.go.id'},fsDocs:()=>cp(local),stab:canon,fsClean:x=>x,
  fsImportRead:()=>cp(rows),fsImportWrite:x=>{rows=cp(x);return true},fsImportStage:x=>{for(const r of x){if(rows.some(q=>q.c===r.c&&q.id===r.id&&q.after!==r.after))return false;rows.push(cp(r))}return true},
  fsImportAllowed:(c,id)=>c!=='log'&&!(c==='kwideLinks'&&id.startsWith('ps27wide-')),TextEncoder,document:{querySelector:()=>null},busy:()=>{},busyOff:()=>{},toast:x=>alerts.push(x),setDbBadge:()=>{},fbErr:e=>e.message,fsQueueRecovery:e=>recovery.push(e.code),console:{warn:()=>{}},Date,setTimeout,clearTimeout,fsLastAck:null,fsBlocked:new Map(),fsDeferred:new Map()});
 vm.runInContext(part('function fsSkipDirect(c,id)','function applyCol(c,docs)'),context);
 return {context,flush:()=>context.fsFlushCore(),get rows(){return cp(rows)},get reads(){return reads},get writes(){return writes},alerts,recovery}
}
test('Independent program documents: concurrent editors of A and B do not overwrite each other',async()=>{
 const base={programs:{A:{id:'A',name:'old A'},B:{id:'B',name:'old B'}}},server=cp(base),l=cp(base),r=cp(base);
 l.programs.A.name='new A';r.programs.B.name='new B';const a=env(server,base,l),b=env(server,base,r);await a.flush();await b.flush();
 assert.deepEqual(server.programs,{A:{id:'A',name:'new A'},B:{id:'B',name:'new B'}});assert.equal(a.writes+b.writes,2);assert.equal(a.reads+b.reads,2);assert.equal(a.rows.length+b.rows.length,0);
});
test('Two edits to same document: later stale write is rejected and draft retained',async()=>{
 const base={programs:{A:{id:'A',name:'old'}}},server=cp(base),l=cp(base),r=cp(base);l.programs.A.name='first';r.programs.A.name='second';
 const a=env(server,base,l),b=env(server,base,r);await a.flush();await b.flush();
 assert.equal(server.programs.A.name,'first');assert.equal(b.writes,0);assert.equal(b.rows.length,1);assert.match(b.context.FB.err,/Konflik data server/);
});
test('A stale deletion never deletes a newer server document',async()=>{
 const base={programs:{A:{id:'A',name:'old'}}},server=cp(base),local={programs:{}};server.programs.A.name='new';
 const a=env(server,base,local);await a.flush();assert.equal(server.programs.A.name,'new');assert.equal(a.rows[0].after,null);
});
test('Successful document remains acknowledged when later document hits quota',async()=>{
 const base={programs:{A:{id:'A',name:'old'},B:{id:'B',name:'old'}}},server=cp(base),local=cp(base);local.programs.A.name='one';local.programs.B.name='two';
 const a=env(server,base,local,{quotaAt:2});await a.flush();assert.equal(server.programs.A.name,'one');assert.equal(server.programs.B.name,'old');assert.equal(a.context.FB.last.programs.A,canon(local.programs.A));assert.deepEqual(a.rows.map(r=>r.id),['B']);assert.deepEqual(a.recovery,['resource-exhausted']);
});
test('No change means no reads or writes, and directly managed K-Wide records are excluded',async()=>{
 const base={programs:{A:{id:'A',name:'old'}},kwideLinks:{'ps27wide-row-2027-A-1':{rev:1}}},server=cp(base),local=cp(base);
 local.kwideLinks['ps27wide-row-2027-A-1'].rev=2;const a=env(server,base,local);await a.flush();assert.equal(a.reads,0);assert.equal(a.writes,0);assert.equal(server.kwideLinks['ps27wide-row-2027-A-1'].rev,1);
});
test('Idempotent replay of a completed transaction avoids a duplicate write',async()=>{
 const base={programs:{A:{id:'A',name:'old'}}},local=cp(base);local.programs.A.name='new';const server=cp(local);const a=env(server,base,local);await a.flush();assert.equal(a.writes,0);assert.equal(a.rows.length,0);assert.equal(a.context.FB.last.programs.A,canon(local.programs.A));
});
test('MCDA disjoint fields can merge; same-field conflict cannot overwrite',()=>{
 const ctx=vm.createContext({});vm.runInContext(part('function fsResolveImport(r, now)','async function fsImportRetry()'),ctx);
 const row={c:'psKka',id:'cfg-2027',before:canon({a:1,b:1}),after:canon({a:2,b:1})};
 assert.equal(ctx.fsResolveImport(row,canon({a:1,b:2})).after,canon({a:2,b:2}));assert.deepEqual([...ctx.fsResolveImport(row,canon({a:3,b:1})).conflicts],['a']);
});
test('Snapshot preserves pending draft but advances actual server baseline',()=>{
 const ctx=vm.createContext({FB:{last:{programs:{A:canon({id:'A',name:'old'})}},auth:{currentUser:{email:'a@kemenkeu.go.id'}}},ME:{email:'a@kemenkeu.go.id'},S:{programs:[{id:'A',name:'draft'}]},FS_MAP:[],stab:canon,fsId:(c,x)=>x.id,fsImportRead:()=>[{c:'programs',id:'A',before:canon({id:'A',name:'old'}),after:canon({id:'A',name:'draft'})}],fsImportAllowed:()=>true,MODC:null,WIDX:null,window:{}});
 vm.runInContext(part('function applyCol(c,docs)','/* Koleksi oneonone'),ctx);
 ctx.applyCol('programs',{A:{id:'A',name:'new remote'},B:{id:'B',name:'new B'}});
 assert.equal(ctx.S.programs.find(x=>x.id==='A').name,'draft');assert.equal(ctx.S.programs.find(x=>x.id==='B').name,'new B');assert.equal(ctx.FB.last.programs.A,canon({id:'A',name:'new remote'}));
});
test('Monitoring, cache opt-in, reconnect and K-Wide independent saves are wired',()=>{
 assert.match(html,/onclick="fsMonitor\(\)"/);assert.match(html,/enablePersistence\(\{synchronizeTabs:true\}\)/);assert.match(html,/mt-fs-cache-trusted/);assert.match(html,/addEventListener\('online'/);assert.match(html,/snap\.docChanges\(\)/);assert.match(html,/fsQuota\(e\)/);
 const kw=fs.readFileSync('project-selection-workflow-2027.js','utf8');assert.match(kw,/async function wideWrite/);assert.match(kw,/db\.runTransaction/);assert.match(kw,/rec\.base/);assert.match(kw,/async function wideSave/);assert.match(kw,/sessionStorage\.setItem\(wideDraftScope/);
});
test('Conflict does not consume more reads on an unrelated later save',async()=>{
 const base={programs:{A:{id:'A',name:'old'}}},server=cp(base),local=cp(base);server.programs.A.name='remote';local.programs.A.name='local';
 const a=env(server,base,local);await a.flush();assert.equal(a.reads,1);await a.flush();assert.equal(a.reads,1);assert.equal(a.rows.length,1);assert.equal(server.programs.A.name,'remote');
});
test('A newer local draft staged during network write survives acknowledgement',async()=>{
 const base={programs:{A:{id:'A',name:'old'}}},server=cp(base),local=cp(base);local.programs.A.name='first';let once=true;
 const a=env(server,base,local,{onRead:async (_,ctx)=>{if(!once)return;once=false;local.programs.A.name='second';const rows=ctx.fsImportRead();rows[0].after=canon(local.programs.A);ctx.fsImportWrite(rows)}});
 await a.flush();assert.equal(server.programs.A.name,'first');assert.equal(a.rows.length,1);assert.equal(a.rows[0].before,canon({id:'A',name:'first'}));assert.equal(a.rows[0].after,canon(local.programs.A));
 await a.flush();assert.equal(server.programs.A.name,'second');assert.equal(a.rows.length,0);
});
test('Session change during transaction aborts before writing',async()=>{
 const base={programs:{A:{id:'A',name:'old'}}},server=cp(base),local=cp(base);local.programs.A.name='new';
 const a=env(server,base,local,{onRead:async (_,ctx)=>{ctx.FB.sessionEpoch=1}});
 await a.flush();assert.equal(server.programs.A.name,'old');assert.equal(a.writes,0);assert.equal(a.rows.length,1);
});
test('Transient retry can be deferred while retry is running; quota pauses retries',()=>{
 const ctx=vm.createContext({FB:{auth:{currentUser:{email:'a@kemenkeu.go.id'}},ready:true},ME:{email:'a@kemenkeu.go.id'},navigator:{onLine:true},window:{addEventListener:()=>{}},setTimeout:(fn,ms)=>({fn,ms}),clearTimeout:()=>{}});
 vm.runInContext(part('var fsRetryTimer=','function fsMonitor(){'),ctx);
 ctx.fsRetryBusy=true;ctx.fsQueueRecovery({code:'unavailable'});assert.equal(ctx.fsRetryDeferredError.code,'unavailable');ctx.fsRetryBusy=false;ctx.fsQueueRecovery(ctx.fsRetryDeferredError);assert.equal(ctx.fsRetryTimer.ms,5000);
 ctx.fsQueueRecovery({code:'resource-exhausted'});assert.match(ctx.fsPause,/Kuota habis/);assert.equal(ctx.fsRetryTimer,null);
});
test('K-Wide program-quarter transactions isolate programs, reject stale rev and respect finalized contract',async()=>{
 const source=fs.readFileSync('project-selection-workflow-2027.js','utf8'),i=source.indexOf('async function wideWrite('),j=source.indexOf('async function wideSave(',i);
 assert(i>=0&&j>i);
 const server={},prog=[{id:'A'},{id:'B'}],db={collection:c=>({doc:id=>({c,id})}),runTransaction:async fn=>{const ops=[];const ret=await fn({get:async r=>({exists:!!server[r.id],data:()=>cp(server[r.id])}),set:(r,d)=>ops.push([r.id,cp(d)])});for(const [id,d] of ops)server[id]=d;return ret}};
 const ctx=vm.createContext({FB:{db,auth:{currentUser:{email:'a@kemenkeu.go.id',uid:'a'}}},wideReady:()=>{},wideContractKey:y=>'contract-'+y,wideAck:()=>{},list:()=>prog,can:()=>true,quarterEnd:()=> '2027-03-31',wideValidate:()=>{},Date});
 vm.runInContext(source.slice(i,j),ctx);
 const row=(id,base,targets)=>({kind:'row',programId:id,quarter:1,base,patch:{targets,targetCount:'1'}});
 await ctx.wideWrite('A-1',row('A',0,'Target A'),2027);await ctx.wideWrite('B-1',row('B',0,'Target B'),2027);
 assert.equal(server['A-1'].fields.targets,'Target A');assert.equal(server['B-1'].fields.targets,'Target B');
 await assert.rejects(ctx.wideWrite('A-1',row('A',0,'stale'),2027),/Konflik/);assert.equal(server['A-1'].fields.targets,'Target A');
 server['contract-2027']={contract:{status:'Ditetapkan'}};await assert.rejects(ctx.wideWrite('A-1',row('A',1,'locked'),2027),/Kontrak sudah ditetapkan/);
});
test('All classic inline JavaScript blocks parse before deployment',()=>{
 let count=0;
 for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
  if(/\bsrc\s*=/i.test(m[1])||(/\btype\s*=/i.test(m[1])&&!/type\s*=\s*["'](?:text|application)\/javascript["']/i.test(m[1])))continue;
  new vm.Script(m[2]);count++;
 }
 assert(count>0);
});