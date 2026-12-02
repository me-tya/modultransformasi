'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8');
const snippet=html.slice(html.indexOf('const PS_FIRST_YEAR=2027;'),html.indexOf('function pmoScopedWbs('));
const programs=[{akr:'CORE',mulai:2025,periode:'2025–2029'},{akr:'NEW',psYear:2027,psStatus:'Ditetapkan'},{akr:'DRAFT',psYear:2027,psStatus:'Draft',psDraft:true},{akr:'OLD',psYear:2026,psStatus:'Ditetapkan'}];
const wbs=[{prog:'CORE',f:'2027-01-01'},{prog:'OLD',f:'2027-01-01'},{prog:'NEW',f:'2027-01-01'},{prog:'DRAFT',f:'2027-01-01'},{prog:'MISSING',f:'2027-01-01'},{prog:'CORE',f:'2026-01-01'}];
function boot(y,view='pmo-perencanaan',all=false){const S={ui:{tahun:y},programs,wbs};const c=vm.createContext({S,VIEW:view,yrOf:w=>+w.f.slice(0,4),planAll:()=>all});vm.runInContext(snippet,c);return c}
const list=a=>Array.from(a,x=>x.prog);
test('2027 only contains explicitly designated portfolio, historic WBS is not orphaned',()=>{const c=boot(2027);assert.deepEqual(list(c.pmoAllWbs()),['NEW']);assert.deepEqual(list(c.pmoOrphanWbs()),['DRAFT','MISSING']);assert.equal(wbs.length,6)});
test('2026 history remains accessible including future dates in explicit all-years WBS view',()=>{const c=boot(2026,'pmo-wbsplan',true);assert.ok(list(c.pmoAllWbs()).includes('CORE'));assert.ok(c.pmoYearOk(programs[0],2026));assert.equal(c.pmoYearOk(programs[1],2026),false);assert.equal(c.pmoOrphanWbs().length,0)});
test('2027 WBS planning cannot auto-carry historic programs',()=>{const c=boot(2027,'pmo-wbsplan',true);assert.deepEqual(list(c.pmoAllWbs()),['NEW'])});
test('2027 proposals are explicitly annual and carry over remains user initiated',()=>{const flow=fs.readFileSync('project-selection-flow.js','utf8'),bank=fs.readFileSync('project-selection-program-bank.js','utf8'),wf=fs.readFileSync('project-selection-workflow-2027.js','utf8');assert.ok(flow.includes('filter(p=>+p.psYear===y)'));assert.ok(bank.includes('data-bank-carry-history'));assert.ok(wf.includes('p.psWbsDraft=[];p.psCarry.wbsNotCarried=true;'));for(const f of [flow,bank,fs.readFileSync('project-selection-program-import.js','utf8')])new vm.Script(f);});
