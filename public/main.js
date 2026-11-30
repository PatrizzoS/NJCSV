import {buildFacts} from './facts.js';
import {setFact} from './set-fact.js';
import {defineTerms,setupDefinitions} from './glossary.js';
export {setFact} from './set-fact.js';

// Later tasks append {id, module} entries; each module exports render(root, facts, data) and redraw().
const sections=[
  {id:'big-picture',module:import('./sections/big-picture.js')},
  {id:'snap',module:import('./sections/snap.js')},
  {id:'cash',module:import('./sections/cash.js')},
  {id:'counties',module:import('./sections/counties.js')},
  {id:'forecast',module:import('./sections/forecast.js')},
  {id:'explore',module:import('./sections/explore.js')},
  {id:'sources',module:import('./sections/sources.js')}
];

const OLD_HASHES={'#trends':'#big-picture','#compare':'#cash','#models':'#forecast'};
const $=id=>document.getElementById(id);
const FILES={programs:'programs',counties:'counties',census:'census',censusState:'census-state',models:'models'};

function redirectOldHash(){
  const next=OLD_HASHES[location.hash];
  if(next)history.replaceState(null,'',location.pathname+location.search+next);
}
redirectOldHash();
window.addEventListener('hashchange',()=>{redirectOldHash();const t=document.getElementById(location.hash.slice(1));if(t)t.scrollIntoView();});

async function loadData(){
  const entries=await Promise.all(Object.entries(FILES).map(async([key,name])=>{
    const r=await fetch(`/data/${name}.json`);
    if(!r.ok)throw new Error(`Could not load ${name}.json`);
    return [key,await r.json()];
  }));
  return Object.fromEntries(entries);
}

function setupTheme(){
  const btn=$('theme-toggle');
  // Constant accessible name; aria-pressed says whether dark mode is on.
  const sync=()=>btn.setAttribute('aria-pressed',String(document.documentElement.dataset.theme==='dark'));
  btn.addEventListener('click',()=>window.njcsvTheme.toggle());
  window.addEventListener('themechange',sync);
  sync();
}

// Glossary terms are wrapped on their first use in each section only.
function glossaryFirstUse(section){
  defineTerms(section);
  const seen=new Set();
  for(const span of section.querySelectorAll('.glossary-term')){
    if(!seen.has(span.dataset.term)){seen.add(span.dataset.term);continue;}
    span.replaceWith(document.createTextNode(span.textContent));
  }
  section.normalize();
}

async function init(){
  setupTheme();
  try{
    const data=await loadData();
    const facts=buildFacts(data);
    setFact($('asof'),facts,'asOf');
    const mods=await Promise.all(sections.map(s=>s.module));
    // Content must be visible while sections render so charts can measure their width and text.
    $('loading').hidden=true;
    $('content').hidden=false;
    sections.forEach((s,i)=>mods[i].render($(s.id),facts,data));
    sections.forEach(s=>glossaryFirstUse($(s.id)));
    setupDefinitions();
    const redraw=()=>mods.forEach(m=>m.redraw&&m.redraw());
    window.addEventListener('themechange',redraw);
    let timer;
    window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(redraw,150);});
    const t=location.hash&&document.getElementById(location.hash.slice(1));
    if(t)t.scrollIntoView();
  }catch(err){
    console.error(err);
    $('loading').hidden=true;
    $('content').hidden=true;
    $('error').hidden=false;
  }
}
$('reload').addEventListener('click',()=>location.reload());
init();
