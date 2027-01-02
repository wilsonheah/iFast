import type {ImportedHolding,ImportedPortfolio} from './main'
import type {Workbook} from 'exceljs'
import {analyse,type History} from './market'
import {dollars,type plan} from './planner'

export type SavedReview={
 id:number,ref:string,name:string,saved:string,date:string,total:number,cash:number,
 portfolio:ImportedPortfolio,actions:{text:string,target?:number,issue?:string,price?:number,currency?:string,priceDate?:string}[]
}
export type Notice={key:string,ref:string,name:string,product:string,title:string,reason:string,priority:number,id:number}
export type Feed=Record<string,History|null>
export const localDate=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
export const reference=(v:string)=>v.trim().toUpperCase()
export const cleanName=(v:string)=>v.trim().replace(/\s+/g,' ').toLowerCase()
export function validRef(v:string){
 return /^[A-Z0-9][A-Z0-9._-]{0,47}$/.test(reference(v))
}
export const newest=(a:SavedReview,b:SavedReview)=>b.date.localeCompare(a.date)||b.id-a.id
export function baseline(reviews:SavedReview[],ref:string,date:string){
 return reviews.filter(x=>x.ref===reference(ref)&&x.date<date).sort(newest)[0]
}
export function latestReviews(reviews:SavedReview[],today:string){
 const map=new Map<string,SavedReview>()
 for(const x of [...reviews].sort(newest))if(x.date<=today&&!map.has(x.ref))map.set(x.ref,x)
 return [...map.values()]
}
export function snapshot(p:ImportedPortfolio,m:ReturnType<typeof plan>):Omit<SavedReview,'id'>{
 return {ref:reference(p.reference),name:p.report.name.trim(),date:p.valuationDate,total:m.total,cash:m.cash,saved:new Date().toISOString(),
   portfolio:{...p,reference:reference(p.reference)},actions:m.items.map(x=>({text:x.text,target:m.preview?undefined:x.target,
    price:x.q?.close,currency:x.q?.currency,priceDate:x.q?.date,
    issue:x.h.fact?.block?x.h.fact.note:x.action==='REVIEW'&&x.q?x.reason:undefined}))}
}

function positionKey(h:ImportedHolding){
 const raw=h.isin?.trim().toUpperCase()
 const key=raw&&/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(raw)?raw:h.symbol&&/^(Stock|ETF)$/i.test(h.productType)?h.symbol.toUpperCase():cleanName(h.holding)
 return [h.productType.toLowerCase(),h.paymentMethod.toLowerCase(),key].join('|')
}
function positions(rows:ImportedHolding[]){
 const groups=new Map<string,{name:string,value:number,quantity:number|null}>()
 for(const h of rows){
   const k=positionKey(h),v=groups.get(k)??{name:h.holding,value:0,quantity:0}
   v.value+=h.value
   v.quantity=v.quantity==null||!h.hasQuantity?null:v.quantity+h.quantity
   groups.set(k,v)
 }
 return groups
}
export function compare(old:SavedReview,rows:ImportedHolding[],total:number){
 const before=positions(old.portfolio.holdings),after=positions(rows)
 return [...new Set([...before.keys(),...after.keys()])].map(key=>{
   const a=before.get(key),b=after.get(key),past=a?.value??0,now=b?.value??0
   const weight=now/total*100,prior=past/old.total*100
   const change=Number((now-past).toFixed(2))
   const qty=a&&b&&a.quantity!=null&&b.quantity!=null?Number((b.quantity-a.quantity).toFixed(6)):null
   const status=!a?'New':!b?'No longer listed':qty?'Quantity changed':change?'Value changed':'Unchanged'
   return {key,name:(b??a)!.name,status,past,now,change,prior,weight,drift:weight-prior,qty,oldQty:a?.quantity??null,newQty:b?.quantity??null}
 }).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))
}
export function appendComparison(book:Workbook,old:SavedReview,p:ImportedPortfolio,total:number,cash:number){
 const tab=book.addWorksheet('Since last review',{views:[{state:'frozen',xSplit:1,ySplit:1}]})
 tab.addRow(['Holding','Change',old.date+' SGD',p.valuationDate+' SGD','Difference SGD','Previous units','New units','Previous weight','New weight','Change (pp)'])
 ;[50,24,21,21,19,17,17,18,18,16].forEach((v,i)=>tab.getColumn(i+1).width=v)
 tab.getRow(1).eachCell(c=>{c.font={color:{argb:'FFFFFFFF'},bold:true};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF133854'}}})
 for(const x of compare(old,p.holdings,total))tab.addRow([x.name,x.status,x.past,x.now,x.change,x.oldQty,x.newQty,x.prior/100,x.weight/100,x.drift])
 tab.addRow(['Additional cash','',old.cash,cash,cash-old.cash,null,null,old.cash/old.total,cash/total,(cash/total-old.cash/old.total)*100])
 tab.addRow(['Account balance','',old.total,total,total-old.total,null,null,1,1,0]).font={bold:true}
 for(const j of [3,4,5,10])tab.getColumn(j).numFmt='#,##0.00;[Red](#,##0.00)'
 for(const j of [8,9])tab.getColumn(j).numFmt='0.00%'
 tab.addRow(['Changes include cash flows and changes in units. They do not measure investment returns.'])
}

const day=86400000
export function notices(reviews:SavedReview[],feeds:Feed,today:string){
 const out:Notice[]=[]
 for(const r of latestReviews(reviews,today)){
   const prior=baseline(reviews,r.ref,r.date)
   const add=(product:string,title:string,reason:string,priority=1,token='')=>{
     const key=JSON.stringify([r.id,product,title,token])
     if(!out.some(n=>n.key===key))out.push({key,ref:r.ref,name:r.name,id:r.id,product,title,reason,priority})
   }
   const age=(Date.parse(today)-Date.parse(r.date))/day
   if(age>=90)add('Portfolio','Review due',age+' days since the last valuation on '+r.date+'. Upload current holdings.',2)
   if(prior){
     const diff=r.total/prior.total-1
     if(diff<=-.1+1e-10)add('Portfolio','Balance down 10% or more',dollars(prior.total)+' → '+dollars(r.total)+'. Check withdrawals and other flows before attributing losses.',2)
     for(const x of compare(prior,r.portfolio.holdings,r.total))if(x.past>0&&x.now>0&&x.qty===0&&x.oldQty&&x.now/x.past<=.9+1e-10)
       add(x.name,'Lower position value',dollars(x.change)+' since '+prior.date+' with unchanged units. Check distributions and FX.',2)
   }
   const {holdings,profile}=r.portfolio
   const grouped=positions(holdings)
   for(const [i,h] of holdings.entries()){
     const a=r.actions[i],cap=/^stock$/i.test(h.productType)?+profile.stockCap:/^(etf|ut|unit trust|dpms)$/i.test(h.productType)?+profile.fundCap:0
     const v=grouped.get(positionKey(h))!
     const w=v.value/r.total*100
     if(cap>0&&w>cap+.000001)add(h.holding,'Above position cap',w.toFixed(2)+'% on '+r.date+' vs '+cap+'% cap. Review concentration.',2)
     if(a?.target!=null&&Math.abs(h.value/r.total*100-a.target)>=2)add(h.holding,'Target drift',(h.value/r.total*100).toFixed(2)+'% on '+r.date+' vs '+a.target.toFixed(2)+'% target. Confirm any pending trades.')
     if(a?.issue)add(h.holding,'Review outstanding',a.issue)
     if(!/^(stock|etf)$/i.test(h.productType))continue
     if(!h.symbol){add(h.holding,'Missing ticker','Check the listing code for market monitoring.');continue}
     if(!Object.prototype.hasOwnProperty.call(feeds,h.symbol))continue
     const q=feeds[h.symbol]
     if(!q){add(h.holding,'Price unavailable','The latest market check failed. Retry or check the ticker.');continue}
     const m=analyse(q,today)
     if(m.status==='Unusual'&&m.move!=null)add(h.holding,'Unusual daily move',h.symbol+' moved '+(m.move*100).toFixed(2)+'% on '+m.last!.date+' ('+m.z!.toFixed(2)+'σ). Review news and corporate actions.',3,m.last!.date)
     else if(m.status!=='Within range')add(h.holding,'Price history needs review',h.symbol+' · '+m.status+'. Verify prices before trading.',1,m.last?.date)
     const base=q.bars.filter(b=>b.date<=r.date&&b.adj).pop()
     if(base?.adj&&m.last?.adj&&Date.parse(r.date)-Date.parse(base.date)<=day*5&&m.last.date>base.date&&Date.parse(today)-Date.parse(m.last.date)<=day*5){
       const change=m.last.adj/base.adj-1
       if(change<=-.1+1e-10)add(h.holding,'Price down since review',h.symbol+' adjusted price fell '+(-100*change).toFixed(2)+'% from '+base.date+' to '+m.last.date+' in '+q.currency+'.',3,m.last.date)
     }
   }
 }
 return out.sort((a,b)=>b.priority-a.priority||a.name.localeCompare(b.name))
}
