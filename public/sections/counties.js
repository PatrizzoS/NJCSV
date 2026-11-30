import {setFact} from '../set-fact.js';
import {tileMap} from '../charts/tiles.js';
import {snapshotSource} from '../numbers.js';

const PROGRAMS=[['snap','SNAP'],['tanf','WFNJ/TANF'],['ga','General Assistance']];
const STEP_MS=700;
const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};

// State survives redraw (theme change or resize); the interval never outlives a render.
let state=null;
let timer=null;
let motion=null,onMotion=null;

function stop(){
 if(timer!==null){clearInterval(timer);timer=null;}
 if(state)state.play.textContent='Play';
}

export function render(root,facts,data){
 stop();
 if(motion&&onMotion)motion.removeEventListener('change',onMotion);
 const prev=state;
 root.querySelectorAll(':scope > :not(h2)').forEach(n=>n.remove());
 const h2=root.querySelector('h2');
 let pid=prev?.pid||'snap';
 let dates=facts.countyDates(pid);
 let date=prev&&dates.includes(prev.date)?prev.date:dates.at(-1);

 const controls=make('div','county-controls',root);
 const pickLabel=make('label','county-pick',controls);
 pickLabel.append('Program ');
 const select=make('select','county-select',pickLabel);
 for(const [id,name] of PROGRAMS){const o=make('option','',select);o.value=id;o.textContent=name;}
 select.value=pid;
 const play=make('button','pill county-play',controls);
 play.type='button';
 play.textContent='Play';
 const sliderRow=make('div','county-slider',root);
 const slider=make('input','',sliderRow);
 slider.type='range';
 slider.min='0';slider.step='1';
 slider.setAttribute('aria-label','Month');
 const monthLabel=make('span','county-month',sliderRow);

 const map=tileMap(make('div','county-map',root),{facts,programId:pid,date});
 const sourceBox=make('div','',root);
 const note=make('p','county-note',root);
 setFact(note,facts,'county.note');

 state={pid,date,play};

 function paint(){
  state.pid=pid;state.date=date;
  slider.max=String(dates.length-1);
  slider.value=String(dates.indexOf(date));
  setFact(monthLabel,facts,`month.${date}`);
  slider.setAttribute('aria-valuetext',monthLabel.textContent);
  setFact(h2,facts,`headline.counties.${pid}.${date}`);
  map.set({programId:pid,date});
  snapshotSource(sourceBox,data,pid,date);
 }
 paint();

 select.addEventListener('change',()=>{
  stop();
  pid=select.value;
  dates=facts.countyDates(pid);
  if(!dates.includes(date))date=dates.at(-1);
  paint();
 });
 slider.addEventListener('input',()=>{date=dates[Number(slider.value)];paint();});
 const step=()=>{
  const i=dates.indexOf(date)+1;
  if(i>=dates.length){stop();return;}
  date=dates[i];paint();
  if(i>=dates.length-1)stop();
 };
 play.addEventListener('click',()=>{
  if(timer!==null){stop();return;}
  if(dates.indexOf(date)>=dates.length-1){date=dates[0];paint();}
  play.textContent='Pause';
  timer=setInterval(step,STEP_MS);
 });
 map.el.addEventListener('pointerenter',stop);
 map.el.addEventListener('focusin',stop);

 motion=window.matchMedia('(prefers-reduced-motion: reduce)');
 const sync=()=>{play.hidden=motion.matches;if(motion.matches)stop();};
 onMotion=sync;
 motion.addEventListener('change',onMotion);
 sync();
 state.map=map;
}

export function redraw(){state&&state.map&&state.map.redraw();}
