const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const parts=date=>{const [y,m]=date.split('-');return {y,m:MONTHS[Number(m)-1]};};

export const monthLabel=date=>{const {y,m}=parts(date);return `${m} ${y}`;};
export const monthShort=date=>{const {y,m}=parts(date);return `${m.slice(0,3)} ${y}`;};
export const yearEarlier=date=>{const [y,m]=date.split('-');return `${Number(y)-1}-${m}`;};

export const formatValue=(value,unit)=>unit==='Nominal USD'
 ?`$${(value/1e6).toFixed(1)}M`
 :value.toLocaleString('en-US');

export const formatChange=pct=>{
 if(typeof pct!=='number'||!Number.isFinite(pct))return 'n/a';
 const text=Math.abs(pct).toFixed(1);
 if(Number(text)===0)return '0.0%';
 return `${pct<0?'−':'+'}${text}%`;
};

export const changeWords=pct=>{
 if(typeof pct!=='number'||!Number.isFinite(pct))return 'n/a';
 const whole=Math.round(Math.abs(pct));
 if(whole===0)return 'unchanged';
 return `${pct<0?'down':'up'} ${whole}%`;
};

export const pctChange=(now,before)=>before>0?100*(now-before)/before:null;
