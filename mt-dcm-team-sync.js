/* Modul Transformasi ⇄ Dashboard CM — sinkron dua arah data Tim Pusmantap.
   - Memakai koneksi & login Google yang sama dengan sinkron Aktivitas (mt-dcm-activity-sync.js, window.MTDCM).
   - Sisi DCM: satu dokumen dashboard/dcm_tim_pusmantap_mt = {value: JSON {docs:[…], ui:{…}}}.
     Sisi MT : dokumen koleksi oneonone (cfg-master.master.pic, cfg-kp, cfg-tim, cfg-agpim, cfg-kp-…).
   - Digabung per isian (bukan per dokumen) dengan pembanding tiga arah: nilai DCM, nilai MT, dan sidik terakhir yang sudah sama.
     Hanya satu sisi berubah → sisi itu dipakai; dua-duanya berubah → ikut pilihan "utama" (bawaan: Dashboard CM).
   - Sidik disimpan per peramban (localStorage), tanpa isi data. Peramban baru selalu mulai dari pratinjau dan tidak menghapus apa pun.
   - NIK tidak pernah disalin. Daftar kategori/unit/penandatangan MT, ringkasan pub-tim, dan pengaturan tampilan tidak ikut.
   Fungsi murni diekspor di window.MTDCM_TEAM untuk pengujian. */
(function(){
'use strict';
const DOC='dcm_tim_pusmantap_mt',LS='mt_dcm_team_base_v1',DEL_GUARD=3,MAX=800000,MAX_DOCS=600;
const SKIP=new Set(['nik','_id']);
const LBL={foto:'foto',hp:'nomor HP',jab:'jabatan',pang:'pangkat',nip:'NIP',nk:'nama panggilan',nl:'nama lengkap',emailK:'email Kemenkeu',emailP:'email pribadi',jenis:'jenis pegawai',cuti:'rencana cuti',wfhDays:'jadwal WFH',status:'status',statusKerja:'status kerja',unit:'unit',peran:'peran',sing:'singkatan',pt:'tim utama',ptx:'tim tambahan',str:'jabatan struktural',asg:'pendamping unit',rl:'peran di tim',ovr:'kehadiran',tims:'daftar tim'};
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const isObj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const copy=v=>JSON.parse(JSON.stringify(v));
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':isObj(v)?'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v===undefined?null:v);
const hash=v=>{const s=stable(v);let h=2166136261>>>0;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)>>>0}return h.toString(36)+'.'+s.length.toString(36)};
const empty=v=>v==null||v===''||(Array.isArray(v)&&!v.length)||(isObj(v)&&!Object.keys(v).length);
const fold=s=>String(s==null?'':s).normalize('NFKC').toLocaleLowerCase('id-ID').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const nip=s=>{const d=String(s==null?'':s).replace(/\D/g,'');return d.length===18?d:''};
const find=(docs,id)=>docs.find(d=>d&&d.id===id);
const contact=d=>d&&/^cfg-kp-/.test(String(d.id||''))&&isObj(d.kp);
const pics=docs=>{const m=find(docs,'cfg-master');return m&&m.master&&Array.isArray(m.master.pic)?m.master.pic:[]};

/* ---------- dokumen → entitas {kunci:{isian:nilai}} ---------- */
function put(o,src){Object.keys(src||{}).forEach(k=>{if(!SKIP.has(k)&&!empty(src[k]))o[k]=src[k]});return o}
function flatten(docs){const E=new Map();
 pics(docs).forEach(p=>{if(p&&p.n&&!E.has('p|'+p.n))E.set('p|'+p.n,put({},p))});
 docs.filter(contact).forEach(d=>E.set('k|'+d.id,put({},d.kp)));
 const ag=find(docs,'cfg-agpim');(ag&&Array.isArray(ag.agpim)?ag.agpim:[]).forEach(a=>{if(a&&a.id)E.set('a|'+a.id,put({},a))});
 [['cfg-kp','kp'],['cfg-tim','tim']].forEach(([id,f])=>{const d=find(docs,id),c=d&&isObj(d[f])?d[f]:{};
  Object.keys(c).forEach(k=>{if(isObj(c[k])){const o=put({},c[k]);if(Object.keys(o).length)E.set('c|'+f+'|'+k,o)}else if(!empty(c[k]))E.set('v|'+f+'|'+k,{_:c[k]})})});
 return E}
const isBox=k=>k[0]==='c'||k[0]==='v';

/* ---------- padanan nama & kontak (setiap aplikasi tetap memakai namanya sendiri) ---------- */
function renamer(map){const g=s=>{if(map.has(s))return map.get(s);const i=s.indexOf('|');return i>0&&map.has(s.slice(0,i))?map.get(s.slice(0,i))+s.slice(i):s};
 const w=v=>typeof v==='string'?g(v):Array.isArray(v)?v.map(w):isObj(v)?Object.keys(v).reduce((o,k)=>{o[g(k)]=w(v[k]);return o},{}):v;return w}
function nameAlias(D,M,base){const out=new Map(),dN=pics(D).filter(p=>p&&p.n),mN=pics(M).filter(p=>p&&p.n),dS=new Set(dN.map(p=>p.n)),mS=new Set(mN.map(p=>p.n)),used=new Set();
 Object.entries(base&&base.nm||{}).forEach(([d,m])=>{if(dS.has(d)&&mS.has(m)&&!mS.has(d)&&!dS.has(m)){out.set(d,m);used.add(m)}});
 const known=n=>!!(base&&base.h&&base.h['p|'+n]);
 const dO=dN.filter(p=>!mS.has(p.n)&&!out.has(p.n)&&!known(p.n)),mO=mN.filter(p=>!dS.has(p.n)&&!used.has(p.n)&&!known(p.n));
 dO.forEach(p=>{const by=t=>mO.filter(q=>!used.has(q.n)&&t(q));let c=nip(p.nip)?by(q=>nip(q.nip)===nip(p.nip)):[];if(!c.length)c=by(q=>fold(q.n)===fold(p.n)&&!(nip(q.nip)&&nip(p.nip)));
  if(c.length===1){out.set(p.n,c[0].n);used.add(c[0].n)}});
 return out}
function idAlias(D,M,base){const out=new Map(),dC=D.filter(contact),mC=M.filter(contact),dI=new Set(dC.map(d=>d.id)),mI=new Set(mC.map(d=>d.id)),used=new Set();
 Object.entries(base&&base.id||{}).forEach(([d,m])=>{if(dI.has(d)&&mI.has(m)){out.set(d,m);used.add(m)}});
 const known=i=>!!(base&&base.h&&base.h['k|'+i]),key=d=>fold(d.kp.nama)+'|'+fold(d.kp.unit)+'|'+fold(d.kp.peran);
 dC.filter(d=>!mI.has(d.id)&&!out.has(d.id)&&!known(d.id)&&fold(d.kp.nama)).forEach(d=>{const c=mC.filter(m=>!dI.has(m.id)&&!used.has(m.id)&&!known(m.id)&&key(m)===key(d));if(c.length===1){out.set(d.id,c[0].id);used.add(c[0].id)}});
 return out}
const invert=m=>new Map([...m].map(([a,b])=>[b,a]));
function mapDocs(docs,nm,ids){const w=nm.size?renamer(nm):v=>v;return docs.map(d=>{const o=copy(d);if(ids.has(o.id))o.id=ids.get(o.id);
 if(o.id==='cfg-master'){if(o.master&&Array.isArray(o.master.pic))o.master.pic=o.master.pic.map(p=>p&&nm.has(p.n)?Object.assign({},p,{n:nm.get(p.n)}):p)}
 else if(o.id==='cfg-kp')o.kp=w(o.kp);else if(o.id==='cfg-tim')o.tim=w(o.tim);
 else if(o.id==='cfg-agpim'&&Array.isArray(o.agpim))o.agpim=o.agpim.map(a=>a&&Array.isArray(a.pend)?Object.assign({},a,{pend:w(a.pend)}):a);
 return o})}

/* ---------- penggabungan tiga arah ---------- */
function mergeMaps(D,M,h,prefer){const R=new Map(),conf=[],del={d:[],m:[]},keys=new Set([...M.keys(),...D.keys()]);
 keys.forEach(k=>{const d=D.get(k),m=M.get(k),b=h&&h[k];
  if(!isBox(k)&&(!d||!m)){const only=d||m;
   if(b){const fs=new Set([...Object.keys(only),...Object.keys(b)]);const same=[...fs].every(f=>has(only,f)&&has(b,f)&&hash(only[f])===b[f]);if(same){(d?del.d:del.m).push(k);return}}
   R.set(k,only);return}
  const a=d||{},c=m||{},o={};
  new Set([...Object.keys(c),...Object.keys(a)]).forEach(f=>{const x=has(a,f)?a[f]:undefined,y=has(c,f)?c[f]:undefined;let v;
   if(x!==undefined&&y!==undefined&&stable(x)===stable(y))v=y;
   else{const bh=b&&has(b,f)?b[f]:null,xs=x===undefined?null:hash(x),ys=y===undefined?null:hash(y);
    if(!h)v=x===undefined?y:y===undefined?x:null;
    else if(xs===bh)v=y;else if(ys===bh)v=x;else v=x===undefined?y:y===undefined?x:null;
    if(v===null){if(k==='v|kp|tims'&&Array.isArray(x)&&Array.isArray(y))v=[...new Set([...y,...x])];else{v=prefer==='mt'?y:x;conf.push({k,f,d:x,m:y})}}}
   if(v!==undefined)o[f]=v});
  if(Object.keys(o).length)R.set(k,o)});
 return {R,conf,del}}

/* ---------- entitas → dokumen (isian yang tidak disinkronkan dipertahankan) ---------- */
function setFields(t,v){Object.keys(t).forEach(k=>{if(!SKIP.has(k)&&!has(v,k)&&!empty(t[k]))t[k]=typeof t[k]==='string'?'':Array.isArray(t[k])?[]:undefined;if(t[k]===undefined)delete t[k]});
 Object.keys(v).forEach(k=>{t[k]=copy(v[k])});return t}
function apply(docs0,R){const docs=docs0.map(copy),mk=(id,f,def)=>{let d=find(docs,id);if(!d){d={id,kind:'cfg',tahun:0,tw:0};docs.push(d)}if(f&&(d[f]==null||typeof d[f]!=='object'))d[f]=def;return d};
 const P=[...R].filter(([k])=>k[0]==='p');
 if(P.length||find(docs,'cfg-master')){const m=mk('cfg-master','master',{}).master,old=Array.isArray(m.pic)?m.pic:[],seen=new Set(),out=[];
  old.forEach(p=>{if(!p||!p.n){out.push(p);return}const v=R.get('p|'+p.n);if(!v)return;if(seen.has(p.n)){out.push(p);return}seen.add(p.n);out.push(setFields(p,v))});
  P.forEach(([k,v])=>{const n=k.slice(2);if(!seen.has(n)){seen.add(n);out.push(copy(v))}});m.pic=out}
 for(let i=docs.length-1;i>=0;i--)if(contact(docs[i])&&!R.has('k|'+docs[i].id)&&Object.keys(put({},docs[i].kp)).length)docs.splice(i,1);
 R.forEach((v,k)=>{if(k[0]==='k')setFields(mk(k.slice(2),'kp',{}).kp,v)});
 const A=[...R].filter(([k])=>k[0]==='a');
 if(A.length||find(docs,'cfg-agpim')){const d=mk('cfg-agpim','agpim',[]),old=Array.isArray(d.agpim)?d.agpim:[],ids=new Set(old.map(a=>a&&a.id));
  d.agpim=old.filter(a=>!a||!a.id||R.has('a|'+a.id)).map(a=>a&&a.id?setFields(a,R.get('a|'+a.id)):a).concat(A.filter(([k])=>!ids.has(k.slice(2))).map(([,v])=>copy(v)))}
 [['cfg-kp','kp'],['cfg-tim','tim']].forEach(([id,f])=>{const L=[...R].filter(([k])=>isBox(k)&&k.split('|')[1]===f);if(!L.length&&!find(docs,id))return;const c=mk(id,f,{})[f];
  Object.keys(c).forEach(k=>{if(isObj(c[k])){const v=R.get('c|'+f+'|'+k)||{};Object.keys(c[k]).forEach(x=>{if(!has(v,x)&&!empty(c[k][x]))delete c[k][x]})}else if(!empty(c[k])&&!R.has('v|'+f+'|'+k)&&!R.has('c|'+f+'|'+k))delete c[k]});
  L.forEach(([k,v])=>{const p=k.split('|').slice(2).join('|');if(k[0]==='v')c[p]=copy(v._);else{if(!isObj(c[p]))c[p]={};Object.keys(v).forEach(x=>c[p][x]=copy(v[x]))}})});
 return docs}
const human=k=>k[0]==='p'?k.slice(2):k[0]==='a'?'Agenda pimpinan':k[0]==='k'?'Kontak unit':LBL[k.split('|')[2]]||k.split('|')[2];
function diff(A,B){const r={add:[],upd:[],del:[],box:0};B.forEach((v,k)=>{if(isBox(k)){const a=A.get(k)||{};new Set([...Object.keys(a),...Object.keys(v)]).forEach(f=>{if(!has(a,f)||!has(v,f)||stable(a[f])!==stable(v[f]))r.box++})}else if(!A.has(k))r.add.push(k);else if(stable(A.get(k))!==stable(v))r.upd.push(k)});
 A.forEach((v,k)=>{if(!B.has(k)){if(isBox(k))r.box+=Object.keys(v).length;else r.del.push(k)}});r.n=r.add.length+r.upd.length+r.del.length+r.box;return r}
/* Hitung satu putaran. base=null → sinkron pertama (gabungan, tanpa penghapusan). */
function plan(dDocs,mDocs,base,prefer){const nm=nameAlias(dDocs,mDocs,base),ids=idAlias(dDocs,mDocs,base),D=mapDocs(dDocs,nm,ids);const fD=flatten(D),fM=flatten(mDocs);
 const g=mergeMaps(fD,fM,base&&base.h,prefer||base&&base.prefer||'dcm');
 const toD=diff(fD,g.R),toM=diff(fM,g.R);
 const dcm=toD.n?mapDocs(apply(D,g.R),invert(nm),invert(ids)):dDocs,mt=toM.n?apply(mDocs,g.R):mDocs;
 const h={};g.R.forEach((v,k)=>{const o=h[k]={};Object.keys(v).forEach(f=>o[f]=hash(v[f]))});
 return {dcm,mt,toD,toM,conf:g.conf,nm:Object.fromEntries(nm),base:{v:1,prefer:prefer||base&&base.prefer||'dcm',h,nm:Object.fromEntries(nm),id:Object.fromEntries(ids)},names:k=>k[0]==='k'?((g.R.get(k)||fD.get(k)||fM.get(k)||{}).nama||'Kontak unit'):human(k)}}
const TEAM_ID=/^(?:cfg-master|cfg-kp|cfg-tim|cfg-agpim|cfg-kp-.+)$/;
if(typeof module!=='undefined'&&module.exports){module.exports={plan,flatten,hash};return}

/* ---------- runtime ---------- */
const st={unsub:null,dcm:null,ui:{},loaded:false,busy:false,timer:null,err:'',last:'',guard:null,okDel:false,sig:'',stats:{m:0,d:0},epoch:0};
const X=()=>window.MTDCM;
const readBase=()=>{try{const b=JSON.parse(localStorage.getItem(LS)||'null');return b&&b.v===1&&b.h?b:null}catch(e){return null}};
const writeBase=b=>{try{b?localStorage.setItem(LS,JSON.stringify(b)):localStorage.removeItem(LS)}catch(e){throw Error('Penanda sinkron tidak dapat disimpan di peramban ini.')}};
const ready=()=>{const x=X();return !!(x&&x.canRun()&&x.isOn()&&x.st.user&&x.st.db)};
const mtDocs=()=>(S.oneonone||[]).filter(d=>d&&TEAM_ID.test(String(d.id||'')));
function parse(snap){const v=snap.exists?JSON.parse((snap.data()||{}).value||'{}'):{};return {docs:(Array.isArray(v.docs)?v.docs:[]).filter(d=>d&&typeof d.id==='string'),ui:isObj(v.ui)?v.ui:{}}}
function check(v,base){if(!v.docs.length||!pics(v.docs).length)throw Error('Data Tim Pusmantap di Dashboard CM masih kosong. Buka Dashboard CM › Tim Pusmantap › Profil, lalu impor profil lebih dulu.');
 if(v.ui.mtProfilesAuthoritative!==true)throw Error('Dashboard CM masih memakai daftar pegawai lama. Buka Dashboard CM › Tim Pusmantap › Profil › Impor Profil & Foto sekali, lalu ulangi.');
 if(!pics(mtDocs()).length)throw Error('Profil Tim Pusmantap di Modul Transformasi belum termuat.')}
const fail=e=>{const m=String(e&&(e.code||'')+' '+(e.message||e));st.err=/permission/i.test(m)?'Akun Google ini tidak punya izin membaca/menulis data tim Dashboard CM.':/resource-exhausted|quota/i.test(m)?'Kuota Firestore Dashboard CM habis; sinkron tim dijeda.':String(e&&e.message||e)};
function stop(){st.epoch++;if(st.unsub){st.unsub();st.unsub=null}st.loaded=false;st.dcm=null;clearTimeout(st.timer)}
function listen(){if(st.unsub||!ready())return;st.err='';const ep=st.epoch;
 st.unsub=X().st.db.collection('dashboard').doc(DOC).onSnapshot({includeMetadataChanges:true},s=>{if(ep!==st.epoch||s.metadata.fromCache||s.metadata.hasPendingWrites)return;
  try{const v=parse(s);st.dcm=v.docs;st.ui=v.ui;st.loaded=true;st.err='';kick();const w=document.querySelector('.ov .dts-load');if(w){w.closest('.ov').remove();X().panel()}}catch(e){st.loaded=false;st.err='Data tim Dashboard CM tidak dapat dibaca; sinkron tim dijeda.'}},e=>{if(ep!==st.epoch)return;stop();fail(e)})}
function kick(){if(!readBase())return;clearTimeout(st.timer);st.timer=setTimeout(()=>run(),1500)}
const editing=()=>!!document.querySelector('.ov .fld,.ov input,.ov select,.ov textarea')&&!document.querySelector('.ov .dcs');
async function run(first){if(st.busy||!st.loaded||!ready())return;const base0=readBase();if(!base0&&!first)return;if(!first&&editing()){kick();return}
 st.busy=true;const ep=st.epoch;
 try{check({docs:st.dcm,ui:st.ui});const ref=X().st.db.collection('dashboard').doc(DOC),base=first?null:base0,pref=first||base0.prefer;let r=null,mBefore='';
  const quick=plan(st.dcm,mtDocs(),base,pref);
  if(quick.toD.n){
   await X().st.db.runTransaction(async tx=>{const v=parse(await tx.get(ref));check(v);mBefore=stable(mtDocs());r=plan(v.docs,mtDocs(),base,pref);guard(r);if(!r.toD.n)return;
    const value=JSON.stringify({docs:r.dcm,ui:v.ui});if(value.length>MAX)throw Error('Gabungan data dan foto tim melebihi kapasitas dokumen Dashboard CM. Tidak ada data yang diubah.');
    if(r.dcm.length>MAX_DOCS)throw Error('Jumlah kontak melebihi batas Dashboard CM. Tidak ada data yang diubah.');
    tx.set(ref,{value,updatedAt:new Date().toISOString(),updatedBy:(X().st.user&&X().st.user.email)||''})});
   if(ep!==st.epoch||!ready())return;
   /* MT berubah selama menunggu server: sidik lama dipertahankan, putaran berikutnya menyelesaikan. */
   if(stable(mtDocs())!==mBefore){if(!first)kick();else throw Error('Data tim berubah saat disinkronkan. Silakan ulangi.');return}
  }else{r=quick;guard(r)}
  if(r.toM.n){const L=S.oneonone,keep=new Set(r.mt.map(d=>d.id));
   for(let i=L.length-1;i>=0;i--)if(L[i]&&TEAM_ID.test(String(L[i].id||''))&&!keep.has(L[i].id))L.splice(i,1);
   r.mt.forEach(d=>{const o=L.find(x=>x&&x.id===d.id);if(o){if(stable(o)!==stable(d)){Object.keys(o).forEach(k=>delete o[k]);Object.assign(o,d);if(typeof actStamp==='function')actStamp(o)}}else{if(typeof actStamp==='function')actStamp(d);L.push(d)}})}
  writeBase(r.base);st.guard=null;st.okDel=false;st.err='';st.stats.m+=r.toM.n;st.stats.d+=r.toD.n;st.last=new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
  st.sig=stable(mtDocs());
  if(r.toM.n){save();if(typeof render==='function')render()}
 }catch(e){fail(e);if(first)throw Error(st.err)}
 finally{st.busy=false}}
function guard(r){const n=r.toD.del.length+r.toM.del.length;if(n>DEL_GUARD&&!st.okDel){st.guard={d:r.toD.del.map(r.names),m:r.toM.del.map(r.names)};throw Error('Sinkron tim dijeda: '+n+' pegawai/kontak/agenda akan dihapus. Tinjau di bawah.')}}
/* Perubahan di MT memicu putaran; dicek dari data, bukan dari tombol, supaya semua jalur ubah tercakup. */
setInterval(()=>{try{if(!ready()){if(st.unsub)stop();return}if(!st.unsub&&!st.err)listen();if(st.loaded&&!st.busy&&readBase()){const s=stable(mtDocs());if(s!==st.sig){st.sig=s;kick()}}}catch(e){}},4000);

/* ---------- tampilan di panel Sinkron Dashboard CM ---------- */
const list=(L,f)=>{const n=L.map(f);return n.slice(0,8).map(x=>esc(x)).join(', ')+(n.length>8?' dan '+(n.length-8)+' lainnya':'')};
function preview(){check({docs:st.dcm,ui:st.ui});return plan(st.dcm,mtDocs(),null,'dcm')}
function sideRow(t,r,names){return `<tr><td>${t}</td><td>${r.add.length}</td><td>${r.upd.length}</td><td>${r.box}</td></tr>`+(r.add.length?`<tr><td colspan="4" class="s">Baru: ${list(r.add,names)}</td></tr>`:'')}
function html(){let b='';
 if(!ready())b='<p class="s" style="margin:0">Hubungkan akun Dashboard CM lebih dulu.</p>';
 else if(st.err&&!st.guard)b=`<p class="dcs-st err" style="margin:0 0 8px"><b>Status:</b> ${esc(st.err)}</p><button class="btn" data-dts="retry">Coba lagi</button>`;
 else if(!st.loaded)b='<p class="s dts-load" style="margin:0">Memuat data tim Dashboard CM…</p>';
 else if(!readBase()){let p;try{p=preview()}catch(e){return wrap(`<p class="dcs-st err" style="margin:0 0 8px"><b>Status:</b> ${esc(e.message)}</p>`)}
  const al=Object.entries(p.nm);
  b=`<p class="s" style="margin:0 0 8px">Belum aktif di peramban ini. Sinkron pertama menggabungkan data kedua aplikasi dan tidak menghapus siapa pun.</p>
  <table class="dts-t"><thead><tr><th>Yang akan masuk ke</th><th>Baru</th><th>Diperbarui</th><th>Penempatan &amp; kehadiran</th></tr></thead><tbody>${sideRow('Modul Transformasi',p.toM,p.names)}${sideRow('Dashboard CM',p.toD,p.names)}</tbody></table>
  ${al.length?`<p class="s" style="margin:8px 0 0">Dianggap orang yang sama: ${al.slice(0,8).map(([d,m])=>esc(d)+' = '+esc(m)).join('; ')}${al.length>8?' …':''}.</p>`:''}
  ${p.conf.length?`<details style="margin:8px 0 0"><summary>${p.conf.length} isian berbeda di kedua aplikasi</summary><ul class="dts-c">${p.conf.slice(0,60).map(c=>`<li>${esc(p.names(c.k))}: ${esc(isBox(c.k)?(c.f==='_'?'':c.f):LBL[c.f]||c.f)}</li>`).join('')}${p.conf.length>60?'<li>…</li>':''}</ul></details>`:''}
  <fieldset class="dts-p"><legend>Bila isian berbeda, pakai data dari</legend><label><input type="radio" name="dts-pref" value="dcm" checked> Dashboard CM</label><label><input type="radio" name="dts-pref" value="mt"> Modul Transformasi</label></fieldset>
  <p class="s" style="margin:0 0 8px">Cadangan data tim kedua aplikasi diunduh otomatis sebelum mulai. Berkas berisi data pribadi pegawai, simpan dengan aman.</p>
  <button class="btn pri" data-dts="start">Mulai sinkron tim</button>`}
 else{const B=readBase();b=`<p class="dcs-st ${st.guard?'err':'ok'}" style="margin:0 0 6px"><b>Status:</b> ${st.guard?esc(st.err):'Aktif'+(st.last?' · sinkron terakhir '+esc(st.last):'')}</p>
  ${st.guard?`<div class="dcs-warn">${st.guard.m.length?'Dihapus dari Modul Transformasi: '+list(st.guard.m,x=>x)+'. ':''}${st.guard.d.length?'Dihapus dari Dashboard CM: '+list(st.guard.d,x=>x)+'. ':''}<button class="btn sm" data-dts="okdel">Lanjutkan hapus</button></div>`:''}
  <p class="s" style="margin:0 0 8px">Bila isian yang sama diubah di kedua aplikasi, data ${B.prefer==='mt'?'Modul Transformasi':'Dashboard CM'} yang dipakai.</p>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-dts="now">Sinkronkan tim sekarang</button><button class="btn" data-dts="off">Matikan sinkron tim</button></div>`}
 return wrap(b)}
const wrap=b=>`<style>.dts{border-top:1px solid #DCE3EE;margin-top:16px;padding-top:12px}.dts h4{margin:0 0 6px;font-size:14px}.dts-t{width:100%;border-collapse:collapse;font-size:12px}.dts-t :is(th,td){padding:5px 6px;border-bottom:1px solid #E6EBF3;text-align:left}.dts-c{margin:6px 0 0;padding-left:18px;max-height:140px;overflow:auto;font-size:12px}.dts-p{border:1px solid #DCE3EE;border-radius:8px;margin:10px 0;padding:6px 10px;display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px}.dts-p legend{font-size:12px;padding:0 4px}</style><section class="dts"><h4>Tim Pusmantap</h4>${b}</section>`;
function backup(){const v={kind:'mt-dcm-team-backup',version:1,at:new Date().toISOString(),dashboardCM:{docs:st.dcm,ui:st.ui},modulTransformasi:{docs:mtDocs()}};const u=URL.createObjectURL(new Blob([JSON.stringify(v)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='cadangan-tim-pusmantap-'+v.at.slice(0,10)+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000)}
async function click(k,host){
 if(k==='start'){const i=host.querySelector('input[name=dts-pref]:checked');backup();await run(i&&i.value==='mt'?'mt':'dcm');if(readBase())toast('Tim Pusmantap tersinkron dengan Dashboard CM.')}
 else if(k==='now')await run();else if(k==='okdel'){st.okDel=true;try{await run()}finally{st.okDel=false}}
 else if(k==='off'){writeBase(null);st.guard=null;st.err='';toast('Sinkron tim dimatikan di peramban ini.')}
 else if(k==='retry'){stop();st.err='';listen()}}
window.MTDCM_TEAM={plan,flatten,hash,html,click,run,listen,st};
})();
