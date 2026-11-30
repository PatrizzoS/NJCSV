import {setFact} from './set-fact.js';

// "Show the numbers" disclosure: the table behind a chart.
// columns: [string]; rows: [[cell]] where a cell is a string, {fact:id} or {href, text};
// the first cell of each row is the row header. notes: [{label, source:{text,url}}].
function fill(cell,node,facts){
 if(cell&&typeof cell==='object'&&'fact' in cell)return setFact(node,facts,cell.fact);
 if(cell&&typeof cell==='object'&&'href' in cell){
  const a=document.createElement('a');
  a.href=cell.href;a.textContent=cell.text;a.target='_blank';a.rel='noopener';
  node.append(a);return node;
 }
 node.textContent=cell??'';
 return node;
}

export function numbersTable(container,{columns,rows,caption,facts,notes=[],open=false}){
 const details=document.createElement('details');
 details.className='numbers';
 details.open=open;
 const summary=document.createElement('summary');
 summary.textContent='Show the numbers';
 details.append(summary);

 const scroll=document.createElement('div');
 scroll.className='numbers-scroll';
 scroll.tabIndex=0;
 const table=document.createElement('table');
 if(caption){const c=document.createElement('caption');fill(caption,c,facts);table.append(c);scroll.setAttribute('aria-label',c.textContent);}
 const thead=table.createTHead().insertRow();
 for(const col of columns){const th=document.createElement('th');th.scope='col';th.textContent=col;thead.append(th);}
 const tbody=table.createTBody();
 for(const row of rows){
  const tr=tbody.insertRow();
  row.forEach((cell,i)=>{
   const td=document.createElement(i===0?'th':'td');
   if(i===0)td.scope='row';
   tr.append(fill(cell,td,facts));
  });
 }
 scroll.append(table);
 details.append(scroll);

 if(notes.length){
  const ul=document.createElement('ul');
  ul.className='numbers-notes';
  for(const n of notes){
   const li=document.createElement('li');
   li.append(`${n.label}. Source: `);
   const a=document.createElement('a');
   a.href=n.source.url;a.textContent=n.source.text;a.target='_blank';a.rel='noopener';
   li.append(a);
   ul.append(li);
  }
  details.append(ul);
 }
 container.append(details);
 return details;
}

// Source cell for an observation: the report PDF opened at its page, with the table number.
export function sourceCell(sources,o){
 const s=sources.find(x=>x.id===o.source);
 if(!s)return o.source;
 return {href:`${s.url}#page=${o.page}`,text:`${o.source}, p. ${o.page}, table ${o.table}`};
}

// "Source: <report, page, table>" line for a county snapshot, replacing any previous one in parent.
export function snapshotSource(parent,data,programId,date){
 parent.querySelector(':scope > .snapshot-source')?.remove();
 const snap=data.counties.programs.find(p=>p.id===programId)?.snapshots.find(s=>s.date===date);
 if(!snap)return null;
 const cell=sourceCell(data.programs.sources,snap);
 const p=document.createElement('p');
 p.className='snapshot-source';
 p.append('Source: ');
 if(typeof cell==='string')p.append(cell);
 else{const a=document.createElement('a');a.href=cell.href;a.textContent=cell.text;a.target='_blank';a.rel='noopener';p.append(a);}
 parent.append(p);
 return p;
}
