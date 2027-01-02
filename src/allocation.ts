import type {ImportedHolding} from './main'

export const mixes={Conservative:[30,25],Moderate:[50,15],Growth:[70,10],Aggressive:[85,5]} as const
export const objectives=['Capital preservation','Income','Balanced','Capital growth'] as const
export type Profile={risk:keyof typeof mixes|'',goal:typeof objectives[number]|'',years:string,stockCap:string,fundCap:string,client:string,keep:boolean}
export const emptyProfile:Profile={risk:'',goal:'',years:'',stockCap:'5',fundCap:'20',client:'',keep:true}
export type Signal={status:string,action?:string,date?:string,title?:string}
type Group='Equity'|'Income'|'Other'|'Cash'
function classify(h:ImportedHolding,managed:string):Group{
  const a=h.assetClass
  if(/^dpms$/i.test(h.productType)&&['Income','Equity'].includes(managed)&&/^(Other|-)$/i.test(a))return managed as Group
  if(/cash|money market/i.test(a))return 'Cash'
  if(/fixed income|bond/i.test(a)||/^bond$/i.test(h.productType))return 'Income'
  if(/equity|equities/i.test(a)||/^stock$/i.test(h.productType))return 'Equity'
  return 'Other'
}
const numeric=(x:string)=>/^\d+(\.\d+)?$/.test(x)&&Number.isFinite(+x)
export function allocate(rows:ImportedHolding[],cash:number,profile:Profile,reserve:string,managed:string,signals:Record<number,Signal>){
  const {goal,risk,years,stockCap,fundCap}=profile
  const total=rows.reduce((a,h)=>a+h.value,cash)
  if(!risk||!goal||!years||!mixes[risk]||!objectives.includes(goal))return null
  const errors:string[]=[],notes=new Set<string>()
  if(![stockCap,fundCap,years,reserve].every(numeric)||+years<=0||+years>100||+stockCap<=0||+fundCap<=0||+stockCap>100||+fundCap>100)errors.push('Check the horizon, caps and cash reserve.')
  if(!(total>0)||!Number.isFinite(total)||cash<0||+reserve>cash||rows.some(r=>r.value<0))errors.push('Check holdings, cash and reserve. Long positions only.')
  if(errors.length)return {errors,data:undefined}
  const [base,baseCash]=mixes[risk]
  const objectiveShift={'Capital preservation':-20,'Income':-10,'Balanced':0,'Capital growth':5}[goal]
  const horizonCap=+years<3?20:+years<7?50:100
  const equityGoal=Math.max(0,Math.min(base+objectiveShift,base+5,horizonCap))
  const minimum=Math.max(baseCash,goal==='Capital preservation'?25:0,+years<3?30:0,Math.ceil(+reserve/total*10000)/100)
  const entries=rows.map((h,i)=>{
    const current=h.value/total*100, group=classify(h,managed)
    const listed=/^(stock|etf)$/i.test(h.productType),stock=/^stock$/i.test(h.productType)
    const signal=signals[i]
    const manual=h.assistedTarget??(profile.keep?h.trade?.target??'':'')
    let reason='',fixed=true,target=current,cap=stock?+stockCap:+fundCap
    if(h.adviserNote||h.omitDraft)reason='Adviser note or exclusion. Kept at current weight.'
    else if(h.fact?.block)reason="Factsheet review pending. Kept at current weight."
    else if(!listed&&!/^(ut|unit trust)$/i.test(h.productType)||group==='Other'||group==='Cash'||!h.quantity||!h.value||! /^(cash|auto[- ]?sweep)$/i.test(h.paymentMethod))reason='Kept at current weight. Review product classification or account restrictions.'
    else if(manual!==''){
      if(!numeric(manual)||+manual>100)errors.push('Invalid target for '+h.holding)
      target=+manual
      reason='Existing target or adviser override.'
      if(target>cap)notes.add('An adviser target exceeds a position cap.')
    }else if(listed&&signal?.status!=='Within range'){
      reason='Kept at current weight. '+(signal?.status||'No price history')+'.'
    }else{
      fixed=false;target=0
      if(listed&&(!signal?.action||signal.action!=='monitor')){
        cap=Math.min(cap,current)
        reason=signal?.action?'AI requests '+({verifyDevelopment:'event verification',checkExposure:'an exposure review',investigateMove:'a price review'}[signal.action]||'a review')+'. No increase.':'No verified AI result. No increase.'
      }else reason=listed?'AI monitor signal. Standard cap.':h.fact?'Factsheet reviewed. Asset-class allocation.':'Fund allocation based on asset class. No issuer news adjustment.'
    }
    return {i,h,current,group,signal,reason,fixed,target,cap,score:Math.sqrt(current),manual:manual!==''&&reason.startsWith('Existing'),override:manual}
  })
  const sum=(group:Group)=>entries.filter(x=>x.group===group).reduce((a,e)=>a+e.target,0)
  const locked=entries.reduce((n,x)=>n+x.target,0)
  if(locked>100.000001)errors.push('Locked weights exceed 100%. Lower overrides or review fixed holdings.')
  if(errors.length)return {errors,data:undefined}
  const other=sum('Other'),heldCash=sum('Cash')
  const cashFloor=Math.max(minimum-heldCash,+reserve/total*100,0)
  const room=Math.max(0,100-other-heldCash-cashFloor)
  const equity=Math.max(sum('Equity'),Math.min(equityGoal,room-sum('Income')))
  const income=Math.max(sum('Income'),room-equity)
  if(other>0)notes.add('Unclassified assets remain unchanged. Actual underlying exposure may differ.')
  if(sum('Equity')>equityGoal+0.01)notes.add('Fixed or overridden equity exceeds the profile guideline.')
  if(locked+cashFloor>100.001)notes.add('Locked holdings leave less cash than the requested buffer. Review before applying.')
  // Redistribute each group budget by square root of current weights, capping large positions.
  for(const [group,budget] of [['Equity',equity],['Income',income]] as const){
    let left=Math.max(0,budget-sum(group))
    let pool=entries.filter(x=>x.group===group&&!x.fixed)
    while(pool.length&&left>1e-9){
      const denominator=pool.reduce((n,x)=>n+x.score,0)
      const capped=pool.filter(x=>left*x.score/denominator>=x.cap)
      if(!capped.length){
        for(const x of pool)x.target=left*x.score/denominator
        break
      }
      for(const x of capped){x.target=x.cap;left-=x.cap}
      pool=pool.filter(x=>!capped.includes(x))
    }
    if(budget-sum(group)>0.011)notes.add(group+' capacity is limited. Unassigned weight stays in cash.')
  }
  // Distribute residual basis points within each group without exceeding a cap.
  for(const group of ['Equity','Income']){
    const free=entries.filter(x=>x.group===group&&!x.fixed&&x.target>=.01)
    const points=Math.floor(free.reduce((n,x)=>n+x.target,0)*100+1e-7)
    const floor=(n:number)=>Math.floor(n*100+1e-8)
    let spare=points-free.reduce((n,x)=>n+floor(x.target),0)
    free.sort((a,b)=>(b.target*100-floor(b.target))-(a.target*100-floor(a.target)))
    for(const x of free){
      let units=floor(x.target)
      if(spare>0&&units+1<=floor(x.cap)){units++;spare--}
      x.target=units/100
    }
  }
  for(const x of entries){
    if(!x.fixed){
      if(x.target>=x.cap-1e-8)x.reason+=' Capped at '+x.cap.toFixed(2)+'%.'
      x.reason=goal+' · '+x.group+'. '+x.reason
    }

  }
  const cashTarget=Math.max(0,100-entries.reduce((n,x)=>n+x.target,0))
  const allocated={Equity:sum('Equity'),Income:sum('Income'),Other:sum('Other'),Cash:heldCash+cashTarget}
  const current={Equity:0,Income:0,Other:0,Cash:cash/total*100}
  for(const x of entries)current[x.group]+=x.current
  const pending=entries.some(x=>x.signal?.status==='Loading')
  return {errors,data:{entries,base,objectiveShift,horizonCap,minimum,equityGoal,allocated,current,cashTarget,total,notes:[...notes],pending,
    blocked:locked+cashFloor>100.001,profile}}
}
export type Allocation=NonNullable<NonNullable<ReturnType<typeof allocate>>['data']>
