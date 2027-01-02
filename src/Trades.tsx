import {useState,useEffect} from 'react'
import {dollars,plan,type Settings,type Rates,type Instruction} from './planner'
import type {Workbook} from 'exceljs'
import type {History} from './market'
import './trades.css'
type Plan=ReturnType<typeof plan>

export function useRates(currencies:string[],date:string){
  const key=[...new Set(currencies.filter(c=>['USD','HKD','EUR','GBP','JPY','AUD'].includes(c)))].sort().join(',')
  const [history,setHistory]=useState<Record<string,History>>({})
  useEffect(()=>{
    const controller=new AbortController()
    for(const c of key.split(',').filter(Boolean)){
      fetch('/api/history/'+c+'SGD=X',{signal:controller.signal}).then(async r=>{
        if(r.ok){
          const h=await r.json()
          if(!controller.signal.aborted)setHistory(prev=>({...prev,[c]:h}))
        }
      }).catch(()=>{})
    }
    return ()=>controller.abort()
  },[key])
  const rates:Rates={}
  for(const [c,h] of Object.entries(history)){
    const b=h.bars.filter(b=>b.date<=date&&b.close&&b.close>0).pop()
    if(b?.close&&Date.parse(date)-Date.parse(b.date)<=5*86400000)rates[c]={date:b.date,rate:b.close}
  }
  return rates
}
const fmt=(n:number)=>n.toFixed(2)+'%'
export function Trades({model,configure,edit}:{model:Plan,configure:(s:Settings)=>void,edit:(i:number,t:Instruction)=>void}){
  const {settings:s,items,preview}=model
  const assisted=s.mode==='assisted'
  const funds=items.filter(x=>/^(ut|unit trust)$/i.test(x.h.productType))
  const num=(key:'band'|'fee'|'reserve',label:string)=><label>{label}<input min="0" type="number" step="any" value={s[key]} onChange={e=>configure({...s,[key]:e.target.value})}/></label>
  return <section className="card trades">
    <div className="trade-head"><div><small>PORTFOLIO REVIEW · COLUMN M</small><h2>Proposed transactions</h2></div>
    <select aria-label="Sizing method" value={s.mode} onChange={e=>configure({...s,mode:e.target.value as Settings['mode']})}>{assisted&&<option value="assisted">AI-assisted targets</option>}<option value="preview">Illustration · equal listed weights</option><option value="targets">Client targets</option></select></div>
    <p>{assisted?'Using the allocation above. Enter an override to lock a target or clear it to recalculate. Projected weights reflect available cash, lot sizes and fees.':preview?'Example only. Splits the current stock and ETF allocation equally across listed rows. Assumes one share per lot unless edited. Select Client targets to use your own weights and enable fund switches.':'Enter target percentages of the whole portfolio. Optional Holdings columns: Target Weight (%) and Lot Size. Plain 0.5 means 0.5%. Blank keeps a position unchanged. Zero requests an exit. For a fund switch, lower the source target and select the receiving fund. Leave its target blank to accept the proceeds.'}</p>
    <div className="trade-fields">{num('band','Tolerance (percentage points)')}{num('fee','Estimated fee per order / switch (%)')}{num('reserve','Reserve from cash (SGD)')}
    <label><input type="checkbox" checked={s.reinvest} onChange={e=>configure({...s,reinvest:e.target.checked})}/> Use sale proceeds after settlement</label>
    {!preview&&<label><input type="checkbox" checked={s.pair} onChange={e=>configure({...s,pair:e.target.checked})}/> Pair compatible fund targets as switches</label>}</div>
    {model.problems.map((p,i)=><p role="alert" key={i}>{p}</p>)}
    {!model.problems.length&&<div className="trade-totals">{[['Sales after fees',model.saleProceeds],['Buys incl. fees',model.purchases],['Estimated fees',model.fees],['Ending cash',model.endingCash]].map(([label,v])=><div key={label}><small>{label}</small><b>{dollars(Number(v))}</b></div>)}</div>}
    {assisted&&<p>Cash target {dollars(model.minimumCash)}. {model.endingCash+0.01<model.minimumCash?'Projected cash is below target. Check locked holdings and sale constraints.':''}</p>}
    <p>Latest dated closes are reference prices. Enter a limit in the shown currency to override. Missing or mismatched quotes block client sizing. Verify exchange lots, fund minimums, fees, taxes, FX and pending orders. Largest SGD gaps use cash first. Manual notes and excluded rows are outside the calculations.</p>
    <div className="trade-scroll"><table><thead><tr>{['Holding','Now → projected','Target %','Lot / switch to','Price / limit','Column M preview'].map(t=><th key={t}>{t}</th>)}</tr></thead>
    <tbody>{items.map(x=>{
      const isFund=funds.includes(x), listed=/^(Stock|ETF)$/i.test(x.h.productType)
      const update=(t:Instruction)=>edit(x.i,assisted?t:{...x.input,...t})
      const label=x.h.symbol||x.h.holding
      return <tr key={x.i}><td><b>{label}</b><small>{x.h.productType} · {dollars(x.h.value)}</small></td>
      <td>{fmt(x.weight)} → {model.after>0?fmt((x.h.value+x.delta+x.incoming)/model.after*100):'—'}</td>
      <td>{preview||!listed&&!isFund?x.target!=null?fmt(x.target):'—':<input aria-label={'Target '+label} type="number" min="0" max="100" step="any" placeholder={assisted?String(x.target??"Keep"):"Keep"} value={(assisted?x.input.override:x.input.target)??""} onChange={e=>update({target:e.target.value})}/>}</td>
      <td>{listed?<input type="number" min="1" aria-label={'Lot '+label} placeholder={preview||x.q?.currency==='USD'?'1':'Lot'} value={x.input.lot??''} onChange={e=>update({lot:e.target.value})}/>:isFund&&!preview?<select aria-label={'Switch '+label} value={x.h.trade?.destination??''} onChange={e=>update({destination:e.target.value})}><option value="">{s.pair?"Auto pair":"Cash"}</option>{funds.filter(b=>b!==x&&b.h.paymentMethod===x.h.paymentMethod).map(b=><option key={b.i} value={b.i+1}>{b.h.holding}</option>)}</select>:'—'}</td>
      <td>{listed||isFund?<>{x.ccy} {x.price?Number(x.price.toFixed(4)):'—'}<small>{x.priceSource} · {x.priceDate}</small>{listed&&x.marketPrice&&<input type="number" min="0" step="any" placeholder="Limit" aria-label={'Limit '+label} value={x.input.limit??''} onChange={e=>update({limit:e.target.value})}/>}</>:'—'}</td>
      <td><b className={'verb '+x.action}>{x.action}</b> {x.text.replace(/^(Scenario|Draft) · [A-Z]+ /,'')}</td></tr>
    })}</tbody></table></div>
    <p>Quantities and projected weights are estimates using statement values, assumed fills and the selected costs. AI news checks constrain additions in assisted mode. Target rules set transaction direction. No orders are sent.</p>
  </section>
}
export function applyPlan(model:Plan){
  return model.items.map(x=>({...x.h,adviserNote:x.text,highlight:x.h.highlight||(x.qty?'Action':'')}))
}
export function exportPlan(book:Workbook,m:Plan){
  const tab=book.addWorksheet('Trade plan',{views:[{state:'frozen',ySplit:1,xSplit:1}]})
  tab.addRow(['Holding','Action','Current %','Target %','Projected %','Quantity','Lot / step','Currency','Price','Basis','Price date','SGD per unit of currency','FX date','Gross SGD','Est. fee SGD','Linked fund','Column M'])
  ;[42,16,14,14,14,16,13,12,14,26,16,18,16,17,16,40,65].forEach((n,i)=>tab.getColumn(i+1).width=n)
  tab.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF10364B'}};c.alignment={wrapText:true}})
  tab.getRow(1).height=35
  for(const x of m.items){
    const r=tab.addRow([x.h.holding,x.action,x.weight/100,x.target==null?null:x.target/100,m.after>0?(x.h.value+x.delta+x.incoming)/m.after:null,x.qty||null,x.qty?x.lot:null,...(x.qty?[x.ccy,x.price,x.priceSource,x.priceDate,x.conversion,x.fxDate,x.gross||x.incoming,x.cost]:Array(8).fill(null)),x.linked,x.text])
    for(const c of [3,4,5])r.getCell(c).numFmt='0.00%'
    for(const c of [14,15])r.getCell(c).numFmt='#,##0.00'
    r.getCell(9).numFmt='0.0000'
    r.alignment={wrapText:true,vertical:'middle'}
    r.height=Math.min(405,Math.max(50,Math.ceil(x.text.length/55)*18+18))
  }
  tab.addRow([])
  for(const row of [
    ['As of',m.date],['Method',m.preview?'Equal listed weights • illustration':m.settings.mode==='assisted'?'AI-assisted targets':'Client targets'],['Cash target SGD',m.minimumCash],
    ['Opening cash SGD',m.cash],['Cash reserve SGD',+m.settings.reserve],['Tolerance (pp)',+m.settings.band],['Fee assumption (%)',+m.settings.fee],
    ['Pair fund targets',!m.preview&&m.settings.pair?'Yes':'No'],['Use settled sale proceeds',m.settings.reinvest?'Yes':'No'],['Sales net SGD',m.saleProceeds],['Purchases including fees SGD',m.purchases],
    ['Estimated fees SGD',m.fees],['Ending cash SGD',m.endingCash],['Projected portfolio SGD',m.after],
    ['Scope','Illustrative fills. Switch legs are paired. Excludes external orders, manual notes, taxes and FX spread.'],
    ['Pricing','Yahoo Finance close and FX or indicated statement basis. Verify prices, lots and fees before use.'],
    ['Snapshot','Changes in Excel do not rescale the plan. Re-export after editing inputs in the app.']
  ]){const r=tab.addRow(row);r.getCell(1).font={bold:true};tab.mergeCells('B'+r.number+':K'+r.number)}
}
