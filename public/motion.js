// Scroll-triggered motion helpers. Under reduced motion every callback fires at once and charts skip their draw-in.
export const THRESHOLD=0.35;
export const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Fraction of el inside the viewport, as IntersectionObserver measures it.
function visibleFraction(el){
 const r=el.getBoundingClientRect();
 const area=r.width*r.height;
 if(!area)return 0;
 const w=Math.max(0,Math.min(r.right,innerWidth)-Math.max(r.left,0));
 const h=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
 return w*h/area;
}

// Calls callback once, the first time at least 35% of el is visible. If el is already visible
// (or motion is reduced, or there is no IntersectionObserver), it fires synchronously so nothing flashes.
export function onFirstVisible(el,callback){
 if(reducedMotion()||!('IntersectionObserver' in window)||visibleFraction(el)>=THRESHOLD){callback();return ()=>{};}
 const io=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting&&e.intersectionRatio>=THRESHOLD)){io.disconnect();callback();}
 },{threshold:THRESHOLD});
 io.observe(el);
 return ()=>io.disconnect();
}
