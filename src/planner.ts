import type {ImportedHolding} from './main'
import type {usePrices} from './Prices'
import type {useDrafts} from './Recommendations'

export type Settings={mode:'preview'|'targets'|'assisted',reserve:string,fee:string,band:string,reinvest:boolean,pair:boolean}
export const initialSettings:Settings={mode:'preview',reserve:'0',fee:'0',band:'0.25',reinvest:false,pair:true}
export type Instruction={override?:string,basis?:string,target?:string,lot?:string,limit?:string,destination?:string}
export type Rate={rate:number,date:string}
export type Rates=Record<string,Rate>
export type Quote={currency:string,close:number,date:string,status:string,move?:number,research:string}
export function quotes(market:ReturnType<typeof usePrices>,drafts:ReturnType<typeof useDrafts>){
  const out:Record<number,Quote>={}
  for(const a of market.items){
    const x=drafts.byIndex.get(a.i)
    out[a.i]={currency:a.q?.currency||'',close:a.last?.close||0,date:a.last?.date||'',status:a.status,move:a.move,
      research:x?.draft&&x.result?.article?'Research '+x.result.article.date+': '+x.result.reason:'Research: '+(x?.state??'Unavailable')+'.'}
  }
  return out
}
const listed=(h:ImportedHolding)=>/^(stock|etf)$/i.test(h.productType)
const fund=(h:ImportedHolding)=>/^(ut|unit trust)$/i.test(h.productType)
export const dollars=(x:number)=>'S$'+x.toLocaleString('en-SG',{minimumFractionDigits:2,maximumFractionDigits:2})
const pct=(x:number)=>x.toFixed(2)+'%'
const cents=(v:number)=>Math.round(v*100)/100
const valid=(s:string)=>/^\d+(\.\d+)?$/.test(s)&&Number.isFinite(+s)
const down=(n:number,step:number)=>Math.floor(n/step+1e-9)*step
const units=(n:number)=>Number(n.toFixed(3))
export function plan(rows:ImportedHolding[],cash:number,settings:Settings,prices:Record<number,Quote>,rates:Rates,date:string,minimumCash=0){
  const total=cents(rows.reduce((a,h)=>a+h.value,cash))
  const reserve=Number(settings.reserve),fee=Number(settings.fee)/100,band=Number(settings.band)
  const preview=settings.mode==='preview'
  const problems:string[]=[]
  if(!(total>0)||!date||!Number.isFinite(total)||cash<0)problems.push('Check cash and valuation date.')
  if(![settings.band,settings.reserve,settings.fee].every(valid)||fee>=1||band>100||reserve>cash)problems.push('Check the band, fee and reserve. The reserve must fit within additional cash.')
  const effective=Number.isFinite(total)&&total>0?total:1
  const group=rows.filter(listed)
  const equal=group.reduce((a,h)=>a+h.value,0)/Math.max(group.length,1)/effective*100
  const items=rows.map((h,i)=>{
    const input={...h.trade}, weight=h.value/effective*100
    const target=preview&&listed(h)?equal:!preview&&input.target!=null&&input.target!==''?Number(input.target):undefined
    if(target!=null&&(!(target>=0&&target<=100)||(!preview&&!valid(input.target!))))problems.push('Invalid target for '+h.holding)
    const q=prices[i]
    const lot= fund(h) ? 0.001 : Number(input.lot||1)
    const excluded=!!h.adviserNote||!!h.omitDraft
    const step=target==null?0:effective*target/100-h.value
    const why=(target==null?(input.basis?'':'No client target supplied.'):pct(weight)+' vs '+pct(target)+(preview?' illustrative equal weight.':' target.'))+(input.basis?' '+input.basis:'')
    const day=q?.move==null?'':' Daily '+pct(q.move*100)+'.'
    const detail=q?day+' '+q.research:''
    const basis=h.quantity>0?h.value/h.quantity:0
    const fx=q?.currency==='SGD'?{rate:1,date:q.date}:rates[q?.currency]
    const close=q?.close&&fx?q.close*fx.rate:0
    const mismatch=!!close&&basis>0&&Math.abs(close/basis-1)>0.05
    const marketPrice=!!q&&q.status==='Within range'&&close>0&&!mismatch
    const override=!!input.limit&&listed(h)
    const ccy=marketPrice?q.currency:'SGD'
    const price=override?Number(input.limit):marketPrice?Number(q.close.toFixed(4)):basis
    const conversion=marketPrice?fx.rate:1
    const priceDate=marketPrice?q.date:date
    const priceSource=override?'Adviser limit':marketPrice?'Close':fund(h)?'Indicative NAV':'Statement value / shares'
    const per=price*conversion
    return {h,i,input,weight,target,lot,excluded,step,why,detail,q,basis,mismatch,marketPrice,price,priceDate,priceSource,ccy,conversion,per,
      fxDate:marketPrice?fx.date:date,action:'HOLD',qty:0,gross:0,cost:0,delta:0,incoming:0,from:'',text:'',reason:'',linked:''}
  })
  if(items.reduce((n,x)=>n+(x.target??0),0)>100.000001)problems.push('Combined targets exceed 100%.')
  const candidates=items.filter(x=>!x.excluded&&!x.h.fact?.block)
  const destinations=new Set<number>()
  if(!preview)for(const a of candidates){
    if(!a.input.destination)continue
    const j=Number(a.input.destination)-1,b=items[j]
    if(!fund(a.h)||!b||a===b||!fund(b.h)||b.excluded||b.h.fact?.block||b.input.destination||destinations.has(j)||a.h.paymentMethod!==b.h.paymentMethod||a.h.holding===b.h.holding){
      problems.push('Choose a distinct, uncommitted fund in the same payment account for each switch.');continue
    }
    destinations.add(j)
  }
  // A funding switch has one source and one receiving leg. Never reuse a destination.
  if(!preview&&settings.pair&&!problems.length){
    for(const a of candidates.filter(t=>fund(t.h)&&!t.input.destination&&t.step<0&&(t.target===0||t.weight-t.target! > band))){
      if(destinations.has(a.i)||!(a.basis>0))continue
      const b=candidates.filter(t=>fund(t.h)&&t.step>=-a.step-0.005&&t.step>0&&t.basis>0&&
        !destinations.has(t.i)&&!t.input.destination&&t.h.paymentMethod===a.h.paymentMethod&&t.h.holding!==a.h.holding)
        .sort((x,y)=>x.step-y.step)[0]
      if(b){a.input.destination=String(b.i+1);destinations.add(b.i)}
    }
  }
  let available=cents(cash-reserve),saleProceeds=0,purchases=0,fees=0
  const suffix=(x:typeof items[number])=>x.why+x.detail
  for(const a of candidates){
    if(a.action==='RECEIVE')continue
    const {h,target,q}=a
    if(problems.length){a.reason='Resolve plan inputs.';continue}
    if(!listed(h)&&!fund(h)){a.action='REVIEW';a.reason='Separate product review required.';continue}
    if(target==null){a.reason='';continue}
    if(target!==0&&Math.abs(a.weight-target)<=band+1e-8){a.reason='Inside the '+band+' pp tolerance.';continue}
    if(!/^(cash|auto[- ]?sweep)$/i.test(h.paymentMethod)){a.reason='Confirm account eligibility and funding.';continue}
    if(h.quantity<=0||h.value<=0||!(a.per>0&&Number.isFinite(a.per))){a.reason='Check quantity and price.';continue}
    if(listed(h)){
      if(!h.symbol||!q||!q.close||q.status!=='Within range'){
        a.reason=q?.status==='Unusual'?'Investigate the unusual move before trading.':'Verify price history ('+(q?.status||'missing')+').';continue
      }
      if(!Number.isSafeInteger(a.lot)||a.lot<1||!Number.isSafeInteger(h.quantity)){a.reason='Verify the lot size and whole shares.';continue}
      if(!preview&&(!a.marketPrice||(!a.input.lot&&q.currency!=='USD'))){
        a.reason=!a.marketPrice?'Reconcile the close, FX and statement value.':'Enter the verified exchange lot.';continue
      }
      if(a.input.limit&&!a.marketPrice){a.reason='A verified listing currency is required for a limit.';continue}
    }
    if(destinations.has(a.i)){a.reason='Reserved for switch proceeds.';continue}
    if(a.input.destination&&!preview&&a.step>=0){a.reason='A switch requires a lower source target.';continue}
    if(a.step>=0)continue
    // Size sales at statement value to avoid reducing more exposure than requested.
    const amount=target===0?h.quantity:Math.min(h.quantity,-a.step/a.basis)
    const qty=units(down(amount,a.lot))
    if(!qty){a.reason='Reduction is smaller than one lot.';continue}
    const gross=cents(qty*a.per),cost=Math.ceil(gross*fee*100)/100
    if(gross<=cost){a.reason='Insufficient net proceeds.';continue}
    if(!preview&&a.input.destination){
      const b=items[Number(a.input.destination)-1]
      if(!(b.basis>0)||b.target!=null&&b.step+0.01<gross-cost){a.reason='Check destination NAV or target capacity.';continue}
      const bought=units(down((gross-cost)/b.basis,.001))
      if(bought<=0){a.reason='Too little to switch.';continue}
      a.action='SWITCH';a.linked=b.h.holding
      b.incoming=cents(bought*b.basis);b.qty=bought;b.action='RECEIVE';b.linked=h.holding
      b.reason='From '+h.holding+' only. Verify fund minimums and forward NAV.'
      a.reason=(target===0?'Switch 100% to ':'Redirect to ')+b.h.holding+' (~'+bought+' units at indicative '+dollars(b.basis)+'). Confirm switch eligibility and final NAV.'
      available=cents(available+gross-cost-b.incoming)
    }else{
      a.action='SELL'
      saleProceeds=cents(saleProceeds+gross-cost)
      a.reason=target===0?(qty<h.quantity?'Exit target. Review odd-lot remainder.':'Exit target.'):'Reduce excess allocation.'
    }
    a.qty=qty;a.gross=gross;a.cost=cost;a.delta=-cents(qty*a.basis);fees+=cost
  }
  if(settings.reinvest)available=cents(available+saleProceeds)
  const protectedCash=Math.max(0,Math.min(available,cents(minimumCash-reserve-(settings.reinvest?0:saleProceeds))))
  available=cents(available-protectedCash)
  // Allocate the largest SGD shortfall first, never counting the same cash twice.
  for(const a of [...candidates].sort((a,b)=>b.step-a.step)){
    if(problems.length||a.step<=0||a.reason||a.action!=='HOLD'||a.target==null||destinations.has(a.i))continue
    const qty=units(down(Math.min(a.step/Math.max(a.basis,a.per),available/(a.per*(1+fee))),a.lot))
    const gross=cents(qty*a.per),cost=Math.ceil(gross*fee*100)/100
    if(qty<=0||gross<=0||gross+cost>available+1e-7){a.reason='Cash or target gap cannot cover one lot and fees.';continue}
    a.action='BUY';a.qty=qty;a.gross=gross;a.cost=cost;a.delta=cents(qty*a.basis)
    a.reason='Fund from '+(settings.reinvest?'cash and settled sale proceeds.':'available SGD cash.')+(fund(a.h)?' Confirm minimum and forward NAV.':'')
    available=cents(available-gross-cost);purchases=cents(purchases+gross+cost);fees+=cost
  }
  const endingCash=cents(available+protectedCash+reserve+(settings.reinvest?0:saleProceeds))
  const after=cents(endingCash+items.reduce((s,a)=>s+a.h.value+a.delta+a.incoming,0))
  for(const a of items){
    const finding=a.h.fact
    if(finding&&!a.excluded&&(finding.block||a.action==='HOLD'||a.action==='REVIEW')){
      a.action=finding.action
      a.text='Draft · '+a.action+' — '+finding.note+(a.target!=null?' '+a.why+' '+a.reason:'')
      continue
    }
    if(a.excluded){a.action=a.h.adviserNote?'MANUAL':'EXCLUDED';a.text=a.h.adviserNote;continue}
    const trade=a.qty>0
    const note=trade?' '+a.qty+(fund(a.h)?' units':' shares')+' @ '+a.ccy+' '+Number(a.price.toFixed(4))+' ('+a.priceSource+', '+a.priceDate+'), ~'+dollars(a.gross||a.incoming)+'. ':' '
    if(settings.mode==='assisted'&&a.action==='HOLD'&&a.reason.startsWith('Reconcile'))a.action='REVIEW'
    if(a.action==='HOLD'&&a.q&&a.q.status!=='Within range'&&a.target!=null)a.action='REVIEW'
    a.text=(preview?'Scenario · ':'Draft · ')+a.action+note+a.reason+' '+suffix(a)
    if(finding)a.text+=' '+finding.note
    if(a.action==='BUY'&&a.step-a.delta>a.basis*a.lot+0.01)a.text+=' Partial fill estimate due to budget or price.'
    if(trade&&a.mismatch)a.text+=' Statement differs from market by over 5%. Verify before use.'
  }
  return {items,problems,minimumCash,preview,endingCash,saleProceeds,purchases,fees:cents(fees),after,total,cash,date,settings}
}
