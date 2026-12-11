/* ===== Aktivitas › Matriks (Kategori × Unit Pengusul / Program Terkait) =====
   Tab sendiri di menu Aktivitas (setara Matriks di Dashboard CM), dengan:
   - pilihan sumbu (Unit Pengusul / Program Terkait), tukar sumbu, urutan kolom (terbanyak / A–Z),
   - cakupan Tahun & Triwulan, Cari aktivitas sumber,
   - ringkasan insight (kombinasi, kolom, kategori teratas),
   - heatmap 5 tingkat + legenda, total baris/kolom, header & kolom pertama lengket,
   - sorot baris+kolom saat kursor di sel, klik sel/total → daftar aktivitas sumber (klik → detail),
   - unduh Excel matriks.
   Data: actRows() (aktivitas yang boleh dilihat pengguna). State: S.ui.amx = {dim,tr,sort,y,tw,q}. */
(function(){
'use strict';
if(window.pAktMatriksV2)return;
const LV=[[1,2,'#EAF1FB','#123A6B'],[3,5,'#CFE0F5','#123A6B'],[6,10,'#9DBCE6','#0B2447'],[11,20,'#4C7BC0','#fff'],[21,1e9,'#13336B','#fff']];
const lvOf=v=>v?LV.find(l=>v>=l[0]&&v<=l[1]):null;
const NONE={unit:'(tanpa unit)',prog:'(tanpa program)'};
const DIML={unit:'Unit Pengusul',prog:'Program Terkait'};
function st(){S.ui.amx=Object.assign({dim:'unit',tr:0,sort:'tot',y:String((typeof TODAY==='string'?TODAY:new Date().toISOString()).slice(0,4)),tw:0,q:'',r:null,c:null},S.ui.amx||{});return S.ui.amx}
const kat=x=>{try{return actKatOf(x)}catch(e){return x.kat||'Lainnya'}};
const nm=x=>{try{return actName(x)}catch(e){return x.nama||'(tanpa judul)'}};
const colKey=(x,d)=>String(d==='unit'?(x.unitP||''):(x.program||'')).trim()||NONE[d];
const twOf=s=>{const m=+String(s||'').slice(5,7);return m?Math.ceil(m/3):0};
let expanded=false;
function data(){
 const o=st(),q=String(o.q||'').trim().toLowerCase();
 let all=[];try{all=actRows()}catch(e){}
 const period=all.filter(x=>(o.y==='all'||String(x.tgl||'').slice(0,4)===o.y)&&(!+o.tw||twOf(x.tgl)===+o.tw));
 const matched=period.filter(x=>!q||[nm(x),x.unitP,x.program,x.lokasi,kat(x),[].concat(x.pic||[]).join(' ')].join(' ').toLowerCase().includes(q));
 const rk=x=>o.tr?colKey(x,o.dim):kat(x),ck=x=>o.tr?kat(x):colKey(x,o.dim);
 const rows=matched.filter(x=>(o.r==null||rk(x)===o.r)&&(o.c==null||ck(x)===o.c));
 const g=Object.create(null),rt=Object.create(null),ct=Object.create(null);
 rows.forEach(x=>{const r=rk(x),c=ck(x);g[r]=g[r]||Object.create(null);(g[r][c]||(g[r][c]=[])).push(x);rt[r]=(rt[r]||0)+1;ct[c]=(ct[c]||0)+1});
 const by=T=>(a,b)=>o.sort==='az'?a.localeCompare(b,'id'):(T[b]-T[a])||a.localeCompare(b,'id');
 const R=Object.keys(rt).sort(o.tr?by(rt):(a,b)=>a.localeCompare(b,'id')),C=Object.keys(ct).sort(by(ct));
 return {o,rows,g,rt,ct,R,C,rk,ck,all:all.length,period:period.length,matched:matched.length}
}
const clearPick=o=>{o.r=null;o.c=null};
const svg=p=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';
const ICO={
 sort:svg('<path d="M3 6h13M3 11h9M3 16h5M19 7v13m-3-3 3 3 3-3"/>'),
 swap:svg('<path d="M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4"/>'),
 reset:svg('<path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5"/>'),
 excel:svg('<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>'),
 full:svg('<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>'),
 exit:svg('<path d="M3 8h5V3m13 5h-5V3M3 16h5v5m13-5h-5v5"/>'),
 count:svg('<path d="M19 4H5l8 8-8 8h14"/>'),
 combo:svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>'),
 unit:svg('<path d="M4 20V5h16v15M8 9h2m4 0h2m-8 4h2m4 0h2M10 20v-3h4v3"/>'),
 cat:svg('<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>')
};
function insight(d){if(!d.rows.length)return '';let top=null;d.R.forEach(r=>d.C.forEach(c=>{const n=(d.g[r][c]||[]).length;if(n&&(!top||n>top.n))top={r,c,n}}));
 const N=d.rows.length,cT=Object.keys(d.ct).sort((a,b)=>d.ct[b]-d.ct[a]||a.localeCompare(b,'id'))[0],rT=Object.keys(d.rt).sort((a,b)=>d.rt[b]-d.rt[a]||a.localeCompare(b,'id'))[0],pc=v=>Math.round(v/N*100)+'%';
 const L1=d.o.tr?DIML[d.o.dim]:'Kategori',L2=d.o.tr?'Kategori':DIML[d.o.dim];
 const card=(ic,lab,val,sub,attr,active=false)=>'<button type="button" class="amx-in'+(active?' amx-active':'')+'" '+attr+' aria-pressed="'+active+'" title="'+esc(lab+': '+val+' — klik untuk menyaring')+'"><span class="amx-in-i" aria-hidden="true">'+ic+'</span><span><small>'+lab+'</small><b>'+esc(val)+'</b><em>'+sub+'</em></span></button>';
 return '<div class="amx-ins">'+
 '<button type="button" class="amx-in amx-in-n" data-amx-all title="Lihat seluruh aktivitas dalam cakupan matriks"><span class="amx-in-i" aria-hidden="true">'+ICO.count+'</span><span><small>Aktivitas dalam matriks</small><b>'+N+'</b><em>'+d.R.length+' '+L1.toLowerCase()+' · '+d.C.length+' '+L2.toLowerCase()+'</em></span></button>'+
 card(ICO.unit,L2+' teraktif',cT,d.ct[cT]+' aktivitas · '+pc(d.ct[cT]),'data-amx-pick-c="'+esc(cT)+'"',d.o.c===cT&&d.o.r==null)+
 card(ICO.cat,L1+' terbanyak',rT,d.rt[rT]+' aktivitas · '+pc(d.rt[rT]),'data-amx-pick-r="'+esc(rT)+'"',d.o.r===rT&&d.o.c==null)+
 card(ICO.combo,'Kombinasi terbanyak',top.r+' × '+top.c,top.n+' aktivitas','data-amx-pick-r="'+esc(top.r)+'" data-amx-pick-c="'+esc(top.c)+'"',d.o.r===top.r&&d.o.c===top.c)+'</div>'}
function table(d){const o=d.o,L1=o.tr?DIML[o.dim]:'Kategori',L2=o.tr?'Kategori':DIML[o.dim],N=d.rows.length;
 const cell=(r,c,i,j)=>{const L=(d.g[r]||{})[c]||[],v=L.length,l=lvOf(v);return '<td class="amx-v'+(v?'':' amx-0')+'" data-i="'+i+'" data-j="'+j+'"'+(l?' style="--bg:'+l[2]+';--fg:'+l[3]+'"':'')+'>'+(v?'<button type="button" data-amx-cell="'+esc(r)+'" data-amx-col="'+esc(c)+'" title="'+esc(r+' × '+c+': '+v+' aktivitas — klik untuk melihat')+'">'+v+'</button>':'')+'</td>'};
 const mx=Math.max(1,...d.R.map(r=>d.rt[r]));
 return '<div class="amx-wrap'+(o.dim==='prog'?(o.tr?' amx-program-rows':' amx-program-cols'):'')+'" tabindex="0" aria-label="Matriks '+esc(L1)+' terhadap '+esc(L2)+'"><table class="amx"><thead><tr><th class="amx-corner" scope="col"><span>'+esc(L1)+'</span><i>'+esc(L2)+' →</i></th>'+
  d.C.map((c,j)=>'<th scope="col" data-j="'+j+'" title="'+esc(c)+'"><button type="button" data-amx-col="'+esc(c)+'">'+esc(c)+'</button></th>').join('')+'<th class="amx-tc" scope="col">Total</th></tr></thead><tbody>'+
  d.R.map((r,i)=>'<tr><th scope="row" class="amx-rh" data-i="'+i+'"><button type="button" data-amx-cell="'+esc(r)+'" title="'+esc(r)+'">'+esc(r)+'</button></th>'+d.C.map((c,j)=>cell(r,c,i,j)).join('')+
   '<td class="amx-tc"><button type="button" data-amx-cell="'+esc(r)+'" title="Semua aktivitas '+esc(r)+'"><span class="amx-bar"><i style="width:'+(d.rt[r]/mx*100).toFixed(1)+'%"></i></span><b>'+d.rt[r]+'</b></button></td></tr>').join('')+
  '</tbody><tfoot><tr><th scope="row" class="amx-rh">Total</th>'+d.C.map((c,j)=>'<td class="amx-tc" data-j="'+j+'"><button type="button" data-amx-col="'+esc(c)+'">'+d.ct[c]+'</button></td>').join('')+'<td class="amx-tc amx-gt"><b>'+N+'</b></td></tr></tfoot></table></div>'}
function syncNotice(message){
 let detail=message||'',pending=0;
 try{if(!detail&&typeof FB!=='undefined'&&FB.err&&/gagal|cadangan|konflik/i.test(String(FB.st)+' '+FB.err))detail=String(FB.err);
 if(detail&&typeof fsImportRead==='function')pending=fsImportRead().length}catch(e){}
 if(!detail)return '';
 return '<details class="amx-sync"><summary>Sinkronisasi perlu ditinjau · Lihat detail</summary><p>'+esc(detail)+'</p><p>Jangan timpa cadangan lama. '+(pending?pending+' dokumen memiliki cadangan lokal. Unduh terlebih dahulu sebelum melakukan pemulihan.':'Periksa status sinkronisasi pada aplikasi.')+'</p>'+
 (pending?'<button type="button" class="amx-btn" data-amx-backup>Unduh cadangan JSON</button>':'')+'</details>';
}
// Pemberitahuan kegagalan tetap terlihat, namun detail teknis tidak menutupi heatmap.
function observeSyncToast(){
 const t=document.getElementById('toast');if(!t||typeof MutationObserver==='undefined')return;
 new MutationObserver(()=>{
  const card=document.querySelector('.amx-card'),m=t.textContent||'';
  if(!card||!t.classList.contains('on')||!/^Sebagian besar perubahan tersimpan, tetapi .*dokumen gagal:|^Sinkronisasi cadangan belum berhasil:/i.test(m))return;
  const old=card.querySelector('.amx-sync'),wasOpen=old&&old.open;
  const html=syncNotice(m);if(old)old.outerHTML=html;else card.querySelector('.amx-toolbar').insertAdjacentHTML('afterend',html);
  const next=card.querySelector('.amx-sync');if(next&&wasOpen)next.open=true;
  t.textContent='Ada dokumen belum tersinkron. Lihat detail di atas matriks.';
 }).observe(t,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['class']});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',observeSyncToast,{once:true});else observeSyncToast();
function matrix(){
 const d=data(),o=d.o;let years=[];try{years=[...new Set(actRows().map(x=>String(x.tgl||'').slice(0,4)).filter(y=>/^\d{4}$/.test(y)))].sort().reverse()}catch(e){}
 if(o.y!=='all'&&!years.includes(o.y))years.unshift(o.y);
 const seg=(k,v,l)=>'<button type="button" data-amx-set="'+k+'" data-v="'+v+'" class="'+(String(o[k])===String(v)?'on':'')+'" aria-pressed="'+(String(o[k])===String(v))+'">'+l+'</button>';
 const iconBtn=(attr,ic,label,txt='',extra='')=>'<button type="button" class="amx-btn'+(txt?'':' amx-icon-btn')+'" '+attr+' title="'+esc(label)+'" aria-label="'+esc(label)+'" '+extra+'>'+ic+(txt?'<span>'+txt+'</span>':'')+'</button>';
 const bar='<div class="amx-toolbar"><div class="amx-grp"><div class="amx-seg" role="group" aria-label="Jenis matriks">'+seg('dim','unit','Unit Pengusul')+seg('dim','prog','Program Terkait')+'</div></div>'+
 '<div class="amx-grp"><select class="amx-sel" data-amx-sel="y" aria-label="Tahun"><option value="all"'+(o.y==='all'?' selected':'')+'>Semua tahun</option>'+years.map(y=>'<option'+(o.y===y?' selected':'')+'>'+y+'</option>').join('')+'</select><div class="amx-seg amx-seg-s" role="group" aria-label="Triwulan">'+seg('tw',0,'Setahun')+[1,2,3,4].map(t=>seg('tw',t,'TW '+t)).join('')+'</div></div>'+
 '<label class="amx-q">'+svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')+'<input type="search" data-amx-q value="'+esc(o.q||'')+'" placeholder="Cari aktivitas…" aria-label="Cari aktivitas sumber matriks"></label>'+
 '<div class="amx-actions">'+iconBtn('data-amx-sort',ICO.sort,'Urutan kolom: '+(o.sort==='az'?'A–Z':'Terbanyak')+' — klik untuk mengganti',o.sort==='az'?'A–Z':'Terbanyak')+
 iconBtn('data-amx-swap',ICO.swap,'Tukar sumbu','','aria-pressed="'+Boolean(o.tr)+'"')+
 iconBtn('data-amx-reset',ICO.reset,'Atur ulang filter')+
 iconBtn('data-amx-xls',ICO.excel,'Unduh Excel','Excel',d.rows.length?'':'disabled')+
 iconBtn('data-amx-full',expanded?ICO.exit:ICO.full,expanded?'Keluar layar penuh':'Layar penuh','','aria-pressed="'+expanded+'"')+'</div></div>';
 const scope='<div class="amx-scope"><div><b>Distribusi aktivitas per '+esc(o.dim==='unit'?'unit pengusul':'program terkait')+'</b><small>'+d.rows.length+' dari '+d.all+' aktivitas · '+d.period+' dalam periode'+(d.matched!==d.period?' · '+d.matched+' cocok pencarian':'')+'</small></div>'+
 ((o.r!=null||o.c!=null)?'<button type="button" class="amx-filter-chip" data-amx-clear-pick title="Hapus filter kartu">'+esc([o.r,o.c].filter(v=>v!=null).join(' × '))+' <span aria-hidden="true">×</span></button>':'')+
 '<div class="amx-leg" aria-label="Legenda jumlah aktivitas"><span>Jumlah aktivitas</span>'+LV.map(l=>'<span class="amx-leg-item"><i style="background:'+l[2]+'"></i><em>'+(l[1]>1e8?'>'+(l[0]-1):l[0]===l[1]?l[0]:l[0]+'–'+l[1])+'</em></span>').join('')+'</div></div>';
 const notice=syncNotice();
 const body=d.rows.length?insight(d)+scope+table(d)+'<p class="amx-foot">Klik kartu untuk menyaring · klik sel atau total untuk melihat daftar aktivitas.</p>':scope+'<div class="amx-empty"><b>Tidak ada aktivitas</b><span>Periksa periode, pencarian, atau filter kartu.</span><button type="button" class="amx-btn" data-amx-reset>Atur ulang cakupan</button></div>';
 return '<section class="card amx-card'+(expanded?' amx-expanded':'')+'" aria-label="Matriks aktivitas">'+bar+notice+body+'</section>'
}
window.pAktMatriksV2=function(){return AKT_HDR()+matrix()};
function drill(r,c){const d=data(),o=d.o;const L=d.rows.filter(x=>(r==null||d.rk(x)===r)&&(c==null||d.ck(x)===c)).sort((a,b)=>String(b.tgl||'').localeCompare(String(a.tgl||'')));
 const t=[r,c].filter(v=>v!=null).join(' × ')||'Seluruh aktivitas dalam matriks';
 const fd=s=>{try{return fmtD(s)}catch(e){return s||'—'}};
 const li=L.map(x=>{let s=['','c-gray'];try{s=actSt(x)}catch(e){}return '<button type="button" class="amx-li" data-amx-open="'+esc(x.id)+'"><span class="amx-li-d">'+fd(x.tgl)+'</span><span class="amx-li-b"><b>'+esc(nm(x))+'</b><small>'+esc([kat(x),x.unitP,x.program].filter(Boolean).join(' · '))+'</small></span><span class="chip '+(s[1]||'c-gray')+'">'+esc(String(s[0]||'').replace(/ ·.*/,''))+'</span></button>'}).join('');
 modal(esc(t)+' <span class="amx-mc">'+L.length+' aktivitas</span>','<div class="amx-list">'+(li||'<p class="s">Tidak ada aktivitas.</p>')+'</div>','',null,{cancel:'Tutup',size:'wide'})}
function xls(){const d=data(),o=d.o,L1=o.tr?DIML[o.dim]:'Kategori',L2=o.tr?'Kategori':DIML[o.dim];
 const A=[[L1+' \\ '+L2,...d.C,'Total']].concat(d.R.map(r=>[r,...d.C.map(c=>((d.g[r]||{})[c]||[]).length||''),d.rt[r]]),[['Total',...d.C.map(c=>d.ct[c]),d.rows.length]]);
 try{xlsxSave(A,'Matriks_Aktivitas_'+(o.y==='all'?'semua':o.y)+(+o.tw?'_TW'+o.tw:'')+'.xlsx','Matriks')}catch(e){toast('Gagal mengunduh: '+e.message)}}
// Matriks hanya membaca data; perubahan filter tidak memicu sinkronisasi.
function paint(focusAttr){
 const card=document.querySelector('.amx-card');if(!card)return;
 card.outerHTML=matrix();
 if(focusAttr){const n=document.querySelector('.amx-card '+focusAttr);if(n)n.focus({preventScroll:true})}
}
function persistUi(){try{localStorage.setItem(KEY+'_ui',JSON.stringify(S.ui))}catch(e){}}
const upd=(fn,focus)=>{clearTimeout(tm);fn(st());persistUi();paint(focus)};

document.addEventListener('click',e=>{const t=e.target;if(!t.closest)return;
 let b=t.closest('[data-amx-open]');if(b){document.querySelectorAll('.ov').forEach(o=>o.remove());try{ACT.calOpen({dataset:{id:b.dataset.amxOpen}})}catch(err){}return}
 if(!t.closest('.amx-card'))return;
 if((b=t.closest('[data-amx-set]'))){const k=b.dataset.amxSet,v=b.dataset.v;upd(o=>{o[k]=k==='tw'?+v:v;clearPick(o)},'[data-amx-set="'+k+'"][data-v="'+v+'"]');return}
 if(t.closest('[data-amx-swap]')){upd(o=>{o.tr=o.tr?0:1;[o.r,o.c]=[o.c,o.r]},'[data-amx-swap]');return}
 if(t.closest('[data-amx-reset]')){upd(o=>{o.q='';o.tw=0;o.y=String((typeof TODAY==='string'?TODAY:new Date().toISOString()).slice(0,4));o.sort='tot';clearPick(o)},'[data-amx-reset]');return}
 if(t.closest('[data-amx-sort]')){upd(o=>{o.sort=o.sort==='az'?'tot':'az'},'[data-amx-sort]');return}
 if(t.closest('[data-amx-clear-pick]')){upd(clearPick,'[data-amx-reset]');return}
 if(t.closest('[data-amx-full]')){expanded=!expanded;paint('[data-amx-full]');return}
 if(t.closest('[data-amx-all]')){drill(null,null);return}
 if((b=t.closest('[data-amx-pick-r],[data-amx-pick-c]'))){const r=b.dataset.amxPickR??null,c=b.dataset.amxPickC??null;upd(o=>{if(o.r===r&&o.c===c)clearPick(o);else{o.r=r;o.c=c}},'[data-amx-reset]');return}
 if(t.closest('[data-amx-backup]')){try{if(typeof fsImportDownload==='function')fsImportDownload()}catch(err){toast('Unduh cadangan gagal: '+err.message)}return}
 if(t.closest('[data-amx-xls]')){xls();return}
 if((b=t.closest('[data-amx-cell],[data-amx-col]'))){drill(b.hasAttribute('data-amx-cell')?b.dataset.amxCell:null,b.hasAttribute('data-amx-col')?b.dataset.amxCol:null)}
},true);
document.addEventListener('change',e=>{const s=e.target.closest&&e.target.closest('[data-amx-sel]');if(s)upd(o=>{o[s.dataset.amxSel]=s.value;clearPick(o)},'[data-amx-sel]')});
let tm=0;document.addEventListener('input',e=>{const q=e.target.closest&&e.target.closest('[data-amx-q]');if(!q)return;e.stopPropagation();const v=q.value,pos=q.selectionStart;st().q=v;clearPick(st());clearTimeout(tm);
 tm=setTimeout(()=>{persistUi();if(!document.querySelector('.amx-card'))return;const focused=document.activeElement===q;paint(focused?'[data-amx-q]':null);const n=document.querySelector('[data-amx-q]');if(n&&focused){try{n.setSelectionRange(pos,pos)}catch(_){}}},220)},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&expanded&&document.querySelector('.amx-card')&&!document.querySelector('.ov')){expanded=false;paint('[data-amx-full]');e.preventDefault()}});
window.addEventListener?.('hashchange',()=>{expanded=false;clearTimeout(tm)});
/* sorot baris + kolom */
document.addEventListener('mouseover',e=>{const c=e.target.closest&&e.target.closest('.amx [data-i],.amx [data-j]');const tb=e.target.closest&&e.target.closest('.amx');if(!tb)return;
 const i=c&&c.dataset.i,j=c&&c.dataset.j;if(tb.dataset.hi===i&&tb.dataset.hj===j)return;tb.dataset.hi=i||'';tb.dataset.hj=j||'';
 tb.querySelectorAll('.amx-hl').forEach(x=>x.classList.remove('amx-hl'));
 if(i)tb.querySelectorAll('[data-i="'+i+'"]').forEach(x=>x.classList.add('amx-hl'));if(j)tb.querySelectorAll('[data-j="'+j+'"]').forEach(x=>x.classList.add('amx-hl'))});
document.addEventListener('mouseout',e=>{const tb=e.target.closest&&e.target.closest('.amx');if(!tb||(e.relatedTarget&&tb.contains(e.relatedTarget)))return;tb.dataset.hi='';tb.dataset.hj='';tb.querySelectorAll('.amx-hl').forEach(x=>x.classList.remove('amx-hl'))});
})();
