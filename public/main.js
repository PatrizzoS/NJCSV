import {buildFacts} from './facts.js';
import {setFact} from './set-fact.js';
export {setFact} from './set-fact.js';

// Later tasks append {id, module} entries; each module exports render(root, facts, data) and redraw().
const sections=[];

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
  const sync=()=>{const dark=document.documentElement.dataset.theme==='dark';btn.setAttribute('aria-pressed',String(dark));btn.textContent=dark?'Light':'Dark';btn.setAttribute('aria-label',dark?'Switch to light theme':'Switch to dark theme');};
  btn.addEventListener('click',()=>window.njcsvTheme.toggle());
  window.addEventListener('themechange',sync);
  sync();
}

async function init(){
  setupTheme();
  try{
    const data=await loadData();
    const facts=buildFacts(data);
    setFact($('asof'),facts,'asOf');
    const mods=[];
    for(const s of sections){
      const mod=await s.module;
      mod.render($(s.id),facts,data);
      mods.push(mod);
    }
    const redraw=()=>mods.forEach(m=>m.redraw&&m.redraw());
    window.addEventListener('themechange',redraw);
    let timer;
    window.addEventListener('resize',()=>{clearTimeout(timer);timer=setTimeout(redraw,150);});
    $('loading').hidden=true;
    $('content').hidden=false;
    const t=location.hash&&document.getElementById(location.hash.slice(1));
    if(t)t.scrollIntoView();
  }catch(err){
    console.error(err);
    $('loading').hidden=true;
    $('error').hidden=false;
  }
}
$('reload').addEventListener('click',()=>location.reload());
init();
