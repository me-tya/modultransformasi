/* Buka di tempat (2026-11-25): klik kode WBS di menu mana pun → detail WBS + unggah bukti dukung tanpa pindah menu;
   tombol Charter → pratinjau charter di jendela, tanpa pindah ke Dokumen Proyek. */
(function(){
'use strict';
/* 1) Charter: pratinjau di tempat kecuali sedang berada di halaman Dokumen Proyek */
const _chopen=ACT.chopen;
ACT.chopen=(el,event)=>{
 const akr=el.dataset.p;
 if(['pmo-charter','pmo-perencanaan'].includes(VIEW)||!akr)return _chopen(el);
 const c=chCur(akr);
 if(!c||!window.MT_CHX)return _chopen(el);
 event?.preventDefault();
 const p=chProg(c);
 const title=[c.st||'Draft',p.kodeResmi||p.kode||akr,p.nama||c.judul].filter(Boolean).join(' · ');
 MT_CHX.open({c,p},title,{label:'Buka di Dokumen Proyek ›',run:()=>_chopen(el)});
};
/* 2) Klik kode WBS sudah ditangani global (index.html: codeWbs → wbsDetail); tombol "Bukti dukung" di detail kini membuka unggah di tempat (BK_HERE). */
})();
