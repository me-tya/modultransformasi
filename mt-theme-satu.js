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
window.MT_NAV_ICON=function(k){return '<svg class="dr-icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[k]||paths.dashboard)+'</svg>'};
var font=document.createElement('link');font.rel='stylesheet';font.href='https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&display=swap';document.head.appendChild(font);
/* Replace only unambiguous icon-only glyphs; retain controls, listeners and labels. */
var glyphs={'💾':'save','✎':'edit','✏':'edit','✏️':'edit','🗑':'delete','🗑️':'delete','＋':'plus','+':'plus','🔍':'search','⇩':'download','⬇':'download','⇪':'upload','⬆':'upload','×':'close','✕':'close','☰':'menu','⋯':'more','…':'more'};
var labels={save:'Simpan',edit:'Ubah',delete:'Hapus',plus:'Tambah',search:'Cari',download:'Unduh',upload:'Unggah',close:'Tutup',menu:'Menu',more:'Aksi lainnya'};
function icons(root){if(root.nodeType!==1)return;var nodes=root.matches('button,a[role=button]')?[root]:root.querySelectorAll('button,a[role=button]');for(var i=0;i<nodes.length;i++){var b=nodes[i];if(b.childElementCount||b.closest('[data-theme-keep],.nslide,.lap,.doc-preview,[contenteditable]'))continue;var k=glyphs[b.textContent.trim()];if(!k)continue;var text=b.getAttribute('aria-label')||b.title||labels[k];b.setAttribute('aria-label',text);if(!b.title)b.title=text;b.innerHTML=window.MT_NAV_ICON(k)}}
function start(){icons(document.body);var mo=new MutationObserver(function(ms){ms.forEach(function(m){m.addedNodes.forEach(icons)})});mo.observe(document.body,{childList:true,subtree:true})}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();