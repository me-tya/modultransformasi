/* Tema independen. Klasik tidak menerima aturan Danarakca. */
(function(){
'use strict';
var q=(location.search.match(/[?&]tema=(satu|klasik)\b/)||[])[1],pref='';
try{pref=localStorage.getItem('mt_theme')||''}catch(e){}
window.MT_THEME=q||(pref==='satu'?'satu':'klasik');
document.documentElement.dataset.mtTheme=window.MT_THEME;
if(window.MT_THEME!=='satu')return;
window.MT_THEME_SATU=true;
var paths={
beranda:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
dashboard:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
'project-selection':'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="m7 9 2 2 4-4m-6 9h10"/>',
'pmo-':'<rect x="3" y="6" width="18" height="15" rx="2"/><path d="M8 6V3h8v3M3 12h18m-11 0v2h4v-2"/>',
'cmo-':'<path d="M20 7h-5V2M4 17h5v5M4 9a8 8 0 0 1 13-4l3 2M20 15a8 8 0 0 1-13 4l-3-2"/>',
aktivitas:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h3m3 0h2"/>',
tim:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/>',
save:'<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12l4 4v12a2 2 0 0 1-2 2zM7 3v6h10V3M7 21v-8h10v8"/>',
edit:'<path d="m14 5 5 5M4 20l4-1 13-13-4-4L4 15z"/>',
delete:'<path d="M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7"/>',
plus:'<path d="M12 5v14M5 12h14"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',
download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5"/>',
close:'<path d="m6 6 12 12M18 6 6 18"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',
more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'
};
Object.assign(paths,{
reset:'<path d="M3 11a9 9 0 1 1 2.6 7.4M3 4v7h7"/>',
filter:'<path d="M3 5h18M6 12h12M10 19h4"/><circle cx="8" cy="5" r="1.5" fill="currentColor"/><circle cx="15" cy="12" r="1.5" fill="currentColor"/>',
document:'<path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6"/>',
check:'<path d="m5 12 4 4L19 6"/>',
warning:'<path d="M12 3 2.5 20h19L12 3zm0 6v4m0 3v.1"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18"/>',
settings:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',
link:'<path d="m10 14 4-4M8 16l-1 1a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0m0 12a4 4 0 0 0 6 0l5-5a4 4 0 0 0-6-6l-1 1"/>'
});
window.MT_NAV_ICON=function(k){return '<svg class="dr-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[k]||paths.dashboard)+'</svg>'};
var font=document.createElement('link');font.rel='stylesheet';font.href='https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&display=swap';document.head.appendChild(font);
/* Use local, outlined SVGs only. Keep original interactive DOM elements,
   text labels, accessibility attributes, dataset values and event listeners.
   Leave document previews, editable content and printable reports untouched. */
var glyphs={'💾':'save','✎':'edit','✏':'edit','✏️':'edit','🗑':'delete','🗑️':'delete','＋':'plus','+':'plus','🔍':'search','⇩':'download','⬇':'download','⇪':'upload','⬆':'upload','×':'close','✕':'close','☰':'menu','⋯':'more','…':'more','↻':'reset','⟳':'reset','↺':'reset','⚙':'settings','⚙️':'settings','▤':'document','✓':'check','✔':'check','👁':'eye','👁️':'eye','📅':'calendar'};
var labels={save:'Simpan',edit:'Ubah',delete:'Hapus',plus:'Tambah',search:'Cari',download:'Unduh',upload:'Unggah',close:'Tutup',menu:'Menu',more:'Aksi lainnya',reset:'Reset',settings:'Pengaturan',document:'Dokumen',check:'Selesai',eye:'Lihat',calendar:'Kalender'};
var excluded='[data-theme-keep],.nslide,.lap,.doc-preview,.doc-paper,.print-page,.print-doc,.word-preview,[contenteditable]';
var ui='#app,.ov,.prj-overlay,.menu,.login';
function svgNode(key){var t=document.createElement('template');t.innerHTML=window.MT_NAV_ICON(key);return t.content.firstElementChild}
function allowed(el){return el.closest(ui)&&!el.closest(excluded)}
function visit(root,selector,fn){
 if(root.nodeType!==1)return;
 if(root.matches(selector))fn(root);
 root.querySelectorAll(selector).forEach(fn);
}
function iconize(b){
 if(!allowed(b)||b.querySelector('svg,.dr-icon,img,[contenteditable]'))return;
 var raw=b.textContent.trim(),k=glyphs[raw];
 if(k&&!b.childElementCount){
  var label=b.getAttribute('aria-label')||b.title||labels[k];
  if(!b.hasAttribute('aria-label'))b.setAttribute('aria-label',label);
  if(!b.title)b.title=label;
  b.classList.add('dr-icon-only');b.replaceChildren(svgNode(k));return;
 }
 /* Mixed label buttons: change leading glyph only, keeping text and nodes. */
 for(var j=0;j<b.childNodes.length;j++){
  var n=b.childNodes[j];if(n.nodeType!==3||!n.nodeValue.trim())continue;
  var m=n.nodeValue.match(/^\s*(\S+)\s+(.+)$/s);
  if(m&&glyphs[m[1]]){n.replaceWith(svgNode(glyphs[m[1]]),document.createTextNode(' '+m[2]));}
  break;
 }
}
function searchField(inp){
 if(!allowed(inp)||inp.type==='hidden'||inp.type==='password')return;
 var hint=(inp.getAttribute('placeholder')||'')+' '+(inp.getAttribute('aria-label')||'');
 if(inp.type!=='search'&&!/^\s*(cari|search|pencarian)\b/i.test(hint))return;
 if(inp.parentElement&&inp.parentElement.querySelector('svg'))return;
 inp.classList.add('dr-search-field');
}
function heading(h){
 if(!allowed(h)||h.querySelector('svg,img,.dr-icon'))return;
 var s=h.textContent.trim().toLowerCase(),k='';
 if(/agenda|kalender|jadwal/.test(s))k='calendar';
 else if(/risiko|kendala|isu/.test(s))k='warning';
 else if(/laporan|dokumen|charter|notula/.test(s))k='document';
 else if(/progres|capaian|monitoring|evaluasi/.test(s))k='dashboard';
 else if(/tim |pegawai|stakeholder/.test(s))k='tim';
 if(k)h.prepend(svgNode(k));
}
function decorate(root){
 visit(root,'button,a[role=button],a.btn,.menu .it',iconize);
 visit(root,'input',searchField);
 visit(root,'#app .view .card>.ch h3',heading);
 visit(root,'#app .view .card table,#app .view table[data-table]',function(t){if(allowed(t)&&t.tHead)t.classList.add('dr-data-table')});
}
function start(){
 /* Late ordering matters: legacy module styles are declared after the original
    theme link. Move the link, not its contents, so the cascade is deterministic. */
 var sheet=document.querySelector('link[href^="mt-danarakca.css"]');
 if(sheet&&document.body.lastElementChild!==sheet)document.body.appendChild(sheet);
 decorate(document.body);
 var mo=new MutationObserver(function(ms){
  ms.forEach(function(m){m.addedNodes.forEach(function(n){if(n.nodeType===1&&!n.matches('svg,.dr-icon,link,style,script'))decorate(n)})})
 });
 mo.observe(document.body,{childList:true,subtree:true});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
