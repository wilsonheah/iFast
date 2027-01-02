export type Bar={date:string,close:number|null,adj:number|null}
export type History={name:string,currency:string,bars:Bar[]}
export function symbolFor(raw:string,geo=''){
  const code=raw.trim().toUpperCase().replace(/^SGX:/,'').replace(/^HKEX:/,'')
  if(/^(SGD|USD|HKD|JPY|EUR|ACC|INC|HEDGED|CASH|DEMO)$/.test(code)) return ''
  if(/^[A-Z0-9-]{1,10}\.[A-Z]{1,3}$/.test(code)) return code
  if(/^(AIY|D05|O39|S68)$/.test(code)||(/singapore|^sg$|sgx/i.test(geo+raw.slice(0,4))&&/^[A-Z0-9]{2,5}$/.test(code)))return code+'.SI'
  if(/^\d{3,5}$/.test(code))return code.padStart(4,'0')+'.HK'
  if(/^[A-Z]{1,5}(-[A-Z])?$/.test(code))return code
  return ''
}
export function analyse(h:History,asOf:string){
  const bars=h.bars.filter(b=>b.date<=asOf).slice(-62)
  const last=bars[bars.length-1],prev=bars[bars.length-2]
  const base={last,prev,status:'Insufficient history',move:undefined as number|undefined,sd:undefined as number|undefined,z:undefined as number|undefined,month:undefined as number|undefined}
  if(!prev||!last)return base
  if(!last.close||!prev.close||!last.adj||!prev.adj)return {...base,status:'Missing close'}
  base.move=last.adj/prev.adj-1
  if(Date.parse(asOf)-Date.parse(last.date)>5*86400000)return {...base,status:'Stale quote'}
  if(bars.length<62)return base
  if(bars.some((b,i)=>!b.adj||b.adj<=0||!b.close||b.close<=0||(i>0&&(b.date<=bars[i-1].date||Date.parse(b.date)-Date.parse(bars[i-1].date)>5*86400000))))return {...base,status:'History gap'}
  base.month=last.adj/bars[41].adj!-1
  const prior=bars.slice(1,-1).map((b,i)=>b.adj!/bars[i].adj!-1)
  const mean=prior.reduce((a,b)=>a+b,0)/60
  base.sd=Math.sqrt(prior.reduce((a,b)=>a+(b-mean)**2,0)/59)
  if(base.sd<1e-9)return {...base,status:'Flat history'}
  base.z=(base.move-mean)/base.sd
  base.status=Math.abs(base.z)>=2?'Unusual':'Within range'
  return base
}
