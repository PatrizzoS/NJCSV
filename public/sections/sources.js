import {setFact} from '../set-fact.js';
import {ANNOTATIONS} from '../annotations.js';

// Sources: methods summary, quality notes as published, the editorial notes with their sources,
// and the report library grouped by report year, newest first.
const make=(tag,cls,parent)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(parent)parent.append(n);return n;};
const link=(parent,href,text)=>{const a=make('a','',parent);a.href=href;a.target='_blank';a.rel='noopener';if(text)a.textContent=text;return a;};

export function render(root,facts){
 root.querySelectorAll(':scope > :not(h2)').forEach(n=>n.remove());

 const methods=make('div','sources-block prose',root);
 make('h3','',methods).textContent='How this page was made';
 for(const id of ['origin','models','limits'])setFact(make('p','',methods),facts,`methods.${id}`);

 const notes=make('div','sources-block',root);
 make('h3','',notes).textContent='Notes on the data';
 const ann=make('ul','source-list',notes);
 for(const a of ANNOTATIONS){
  const li=make('li','',ann);
  li.append(`${a.label}. Source: `);
  link(li,a.source.url,a.source.text);
 }
 make('p','sources-sub',notes).textContent='Quality notes from the statewide reports';
 const q1=make('ul','source-list',notes);
 facts.quality.programs.forEach((_,i)=>setFact(make('li','',q1),facts,`quality.programs.${i}`));
 make('p','sources-sub',notes).textContent='Quality notes from the county tables';
 const q2=make('ul','source-list',notes);
 facts.quality.counties.forEach((_,i)=>setFact(make('li','',q2),facts,`quality.counties.${i}`));

 const lib=make('div','sources-block',root);
 make('h3','',lib).textContent='Report library';
 const years=make('div','report-years',lib);
 for(const {year,reports} of facts.reportYears){
  const g=make('div','report-year',years);
  setFact(make('h4','',g),facts,`reportYear.${year}`);
  const ul=make('ul','report-list',g);
  for(const r of reports)setFact(link(make('li','',ul),r.url),facts,`report.${r.id}`);
 }
}

export function redraw(){}
