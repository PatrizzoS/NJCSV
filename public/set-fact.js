import {factText} from './facts.js';
// Every figure, date and sentence on the page goes through here so it carries its fact id.
export function setFact(el,facts,id){el.textContent=factText(facts,id);el.dataset.fact=id;return el;}
