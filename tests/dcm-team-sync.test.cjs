/* Sinkron Tim Pusmantap MT ⇄ Dashboard CM: aturan gabung + putaran dengan Firestore tiruan. */
const {test}=require('node:test');const A=require('node:assert/strict');const fs=require('fs');const vm=require('vm');
const {plan}=require('../mt-dcm-team-sync.js');const c=v=>JSON.parse(JSON.stringify(v));
const mk=(pic,kp={},tim={},contacts=[],ag=[])=>[{id:'cfg-master',kind:'cfg',master:{pic,kat:['x']}},{id:'cfg-kp',kind:'cfg',kp},{id:'cfg-tim',kind:'cfg',tim},{id:'cfg-agpim',kind:'cfg',agpim:ag},...contacts.map(([id,k])=>({id,kind:'cfg',kp:k}))];
const pic=(d)=>d.find(x=>x.id==='cfg-master').master.pic,by=(d,n)=>pic(d).find(p=>p.n===n);
const N1='1'.repeat(18),N2='2'.repeat(18);
const again=(r,d=r.dcm,m=r.mt)=>plan(d,m,r.base);
test('pertama: gabungan tanpa hapus, isian kosong dilengkapi, konflik ikut pilihan, stabil di putaran kedua',()=>{
 const D=mk([{n:'Ani',hp:'1',jab:'A',nik:'3'.repeat(16)},{n:'Budi'}],{pt:{Ani:'Tim CM'},tims:['Tim CM','Tim X']}),M=mk([{n:'Ani',jab:'B',foto:'f'},{n:'Cici'}],{pt:{Cici:'Tim DOA'},tims:['Tim CM','Tim Y']});
 const r=plan(D,M,null,'dcm');A.equal(by(r.mt,'Ani').hp,'1');A.equal(by(r.mt,'Ani').jab,'A');A.equal(by(r.dcm,'Ani').foto,'f');A.equal(pic(r.mt).length,3);A.equal(pic(r.dcm).length,3);
 A.equal(by(r.mt,'Ani').nik,undefined);A.equal(by(r.dcm,'Ani').nik,'3'.repeat(16));A.equal(r.toD.del.length+r.toM.del.length,0);
 A.deepEqual(r.mt[1].kp.pt,{Ani:'Tim CM',Cici:'Tim DOA'});A.deepEqual([...r.mt[1].kp.tims].sort(),['Tim CM','Tim X','Tim Y']);
 A.equal(by(plan(D,M,null,'mt').dcm,'Ani').jab,'B');const q=again(r);A.equal(q.toD.n+q.toM.n,0)});
test('ubah isian berbeda di dua sisi: keduanya terpakai; isian dikosongkan ikut kosong',()=>{
 const r=plan(mk([{n:'Ani',hp:'1',jab:'A'}]),mk([{n:'Ani',hp:'1',jab:'A'}]),null);const D=c(r.dcm),M=c(r.mt);by(D,'Ani').hp='9';by(M,'Ani').jab='';by(M,'Ani').nk='An';
 const q=again(r,D,M);for(const x of [q.dcm,q.mt]){A.equal(by(x,'Ani').hp,'9');A.equal(by(x,'Ani').jab,'');A.equal(by(x,'Ani').nk,'An')}A.equal(q.conf.length,0)});
test('hapus pegawai, penempatan, kontak, kehadiran, agenda menyebar; yang diubah di sisi lain dipertahankan',()=>{
 const f=()=>mk([{n:'Ani',hp:'1'},{n:'Budi',hp:'2'}],{pt:{Ani:'T',Budi:'T'}},{ovr:{'Ani|2026-12-30':{c:'h'}}},[['cfg-kp-1',{nama:'K',unit:'DJP'}]],[{id:'a1',nama:'Rapat'}]);
 const r=plan(f(),f(),null);const D=c(r.dcm).filter(d=>d.id!=='cfg-kp-1'),M=c(r.mt);D[0].master.pic=[];D[1].kp.pt={};D[2].tim.ovr={};D[3].agpim=[];by(M,'Budi').hp='3';
 const q=again(r,D,M);A.deepEqual(pic(q.mt).map(p=>p.n),['Budi']);A.equal(by(q.dcm,'Budi').hp,'3');A.deepEqual(q.mt[1].kp.pt,{});A.deepEqual(q.mt[2].tim.ovr,{});A.deepEqual(q.mt[3].agpim,[]);A.ok(!q.mt.some(d=>d.id==='cfg-kp-1'));A.deepEqual(q.mt[0].master.kat,['x'])});
test('nama beda NIP sama: satu orang, nama masing-masing aplikasi tetap; stabil',()=>{
 const D=mk([{n:'J. Pandu',nip:N1,hp:'1'}],{pt:{'J. Pandu':'T'},asg:{DJP:['J. Pandu']}},{ovr:{'J. Pandu|2026-12-30':{c:'h'}}}),M=mk([{n:'Johan Pandu',nip:N1,nk:'Johan'}]);
 const r=plan(D,M,null);A.equal(pic(r.mt).length,1);A.equal(pic(r.dcm).length,1);A.equal(by(r.dcm,'J. Pandu').nk,'Johan');A.deepEqual(r.mt[1].kp.asg,{DJP:['Johan Pandu']});A.ok(r.mt[2].tim.ovr['Johan Pandu|2026-12-30']);A.deepEqual(r.dcm[1].kp.pt,{'J. Pandu':'T'});
 let q=again(r);A.equal(q.toD.n+q.toM.n,0);const M2=c(r.mt);by(M2,'Johan Pandu').hp='7';q=again(r,r.dcm,M2);A.equal(by(q.dcm,'J. Pandu').hp,'7');A.equal(q.toM.n,0)});
test('nama sama persis setelah dirapikan tetapi NIP berbeda tidak disatukan',()=>{const r=plan(mk([{n:'ANI',nip:N1}]),mk([{n:'Ani',nip:N2}]),null);A.equal(pic(r.mt).length,2)});
test('ganti nama di satu sisi menyebar tanpa menggandakan',()=>{const f=()=>mk([{n:'Ani',nip:N1}],{pt:{Ani:'T'}});const r=plan(f(),f(),null),D=c(r.dcm);D[0].master.pic[0].n='Ani S';D[1].kp.pt={'Ani S':'T'};const q=again(r,D,r.mt);A.deepEqual(pic(q.mt).map(p=>p.n),['Ani S']);A.deepEqual(q.mt[1].kp.pt,{'Ani S':'T'})});
test('kontak sama dengan ID berbeda tidak digandakan',()=>{const r=plan(mk([],{},{},[['cfg-kp-d',{nama:'K',unit:'DJP',peran:'pmo',hp:'1'}]]),mk([],{},{},[['cfg-kp-m',{nama:'K',unit:'DJP',peran:'pmo'}]]),null);A.equal(r.mt.filter(d=>/^cfg-kp-/.test(d.id)).length,1);A.equal(r.mt.at(-1).id,'cfg-kp-m');A.equal(r.mt.at(-1).kp.hp,'1');A.ok(r.dcm.some(d=>d.id==='cfg-kp-d'))});

function boot(D,M,ui={mtProfilesAuthoritative:true}){
 let raw={value:JSON.stringify({docs:D,ui})},writes=0;const ls=new Map();const snap=()=>({exists:true,data:()=>raw});
 const db={collection:()=>({doc:()=>({})}),runTransaction:async f=>f({get:async()=>snap(),set:(_,v)=>{raw=v;writes++}})};
 const x={console,JSON,Map,Set,Date,Math,Object,Array,String,Error,setTimeout:()=>0,clearTimeout(){},setInterval(){},localStorage:{getItem:k=>ls.get(k)??null,setItem:(k,v)=>ls.set(k,v),removeItem:k=>ls.delete(k)},document:{querySelector:()=>null},S:{oneonone:[...M,{id:'akt1',nama:'Aktivitas'}]},saved:0,save(){x.saved++},render(){},actStamp(d){d.ownGrp='cfg'},esc:s=>String(s),toast(){},MTDCM:{canRun:()=>true,isOn:()=>true,st:{user:{email:'b'},db}}};
 x.window=x;vm.createContext(x);vm.runInContext(fs.readFileSync(__dirname+'/../mt-dcm-team-sync.js','utf8'),x);const T=x.MTDCM_TEAM;
 const load=()=>{const v=JSON.parse(raw.value);T.st.dcm=v.docs;T.st.ui=v.ui;T.st.loaded=true};load();
 return {x,T,load,remote:()=>JSON.parse(raw.value).docs,setRemote:d=>{raw={value:JSON.stringify({docs:d,ui})};load()},w:()=>writes}}
test('putaran: tidak berjalan sebelum disetujui, lalu dua arah, aktivitas tidak tersentuh, putaran kosong tidak menulis',async()=>{
 const b=boot(mk([{n:'Ani'}]),mk([{n:'Budi'}]));await b.T.run();A.equal(b.w(),0);A.match(b.T.html(),/Mulai sinkron tim/);
 await b.T.run('dcm');A.equal(b.T.st.err,'');A.equal(pic(b.remote()).length,2);A.equal(pic(b.x.S.oneonone).length,2);A.ok(b.x.S.oneonone.some(d=>d.id==='akt1'));A.ok(!b.remote().some(d=>d.id==='akt1'));A.ok(!b.remote().some(d=>d.ownGrp));
 b.load();const n=b.w(),s=b.x.saved;await b.T.run();A.equal(b.w(),n);A.equal(b.x.saved,s);A.match(b.T.html(),/Aktif/)});
test('pengaman hapus massal & data lama Dashboard CM',async()=>{
 const P=()=>['A','B','C','D','E'].map(n=>({n}));const b=boot(mk(P()),mk(P()));await b.T.run('dcm');b.setRemote(mk([{n:'A'}]));await b.T.run();A.equal(pic(b.x.S.oneonone).length,5);A.match(b.T.html(),/Lanjutkan hapus/);
 await b.T.click('okdel');A.equal(pic(b.x.S.oneonone).length,1);
 const o=boot(mk([{n:'A'}]),mk([{n:'B'}]),{});await A.rejects(o.T.run('dcm'),/daftar pegawai lama/);A.equal(o.w(),0);A.match(o.T.html(),/daftar pegawai lama/)});
