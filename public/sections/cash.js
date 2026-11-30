import {setFact} from '../set-fact.js';
import {factText} from '../facts.js';
import {rowsChart} from '../charts/rows.js';
import {numbersTable,sourceCell} from '../numbers.js';

const CASH=['tanf','ga','tanfEA','gaEA'];
let chart=null;

const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};

export function render(root,facts,data){
 const {programs:{programs,sources}}=data;
 setFact(root.querySelector('h2'),facts,'headline.cash');
 const progs=CASH.map(id=>({...facts.program(id),observations:programs.find(p=>p.id===id).observations}));
 chart=rowsChart(make('div','chart',root),{
  programs:progs,
  facts,
  ariaLabel:`Cash assistance programs by month. ${factText(facts,'headline.cash')} Use the left and right arrow keys to move between months, Home and End to jump, Escape to clear.`
 });
 for(const p of progs){
  make('p','numbers-label',root).textContent=p.name;
  numbersTable(root,{
   caption:`${p.name} by month, as published by the NJ Division of Family Development`,
   columns:['Month',p.name,'Source'],
   rows:p.observations.map(o=>[{fact:`month.${o.date}`},{fact:`obs.${p.id}.${o.date}`},sourceCell(sources,o)]),
   facts
  });
 }
}

export function redraw(){chart&&chart.redraw();}
