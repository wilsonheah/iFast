import {useEffect,useState} from 'react'
import type {ImportedHolding} from './main'
import {analyse,symbolFor,type History} from './market'
import type {Workbook} from 'exceljs'
import './prices.css'

export function usePrices(rows:ImportedHolding[]|undefined,date:string){
  const selected=(rows??[]).map((h,i)=>({h,i})).filter(({h})=>/^(stock|etf)$/i.test(h.productType))
  const key=JSON.stringify([...new Set(selected.map(({h})=>h.symbol).filter(Boolean))])
  const [quotes,setQuotes]=useState<Record<string,History|null>>({})
  const [retry,refresh]=useState(0)
  useEffect(()=>{
    const controller=new AbortController()
    const queue:string[]=JSON.parse(key)
    setQuotes({})
    async function work(){
      while(queue.length&&!controller.signal.aborted){
        const k=queue.shift()!
        let q:History|null=null
        try{
          const r=await fetch('/api/history/'+k,{signal:controller.signal})
          if(r.ok)q=await r.json()
        }catch{/* Per-symbol failures leave other rows usable. */}
        if(!controller.signal.aborted)setQuotes(old=>({...old,[k]:q}))
      }
    }
    for(let i=0;i<3;i++)void work()
    return ()=>controller.abort()
  },[key,retry])
  return {date,refresh:()=>refresh(n=>n+1),items:selected.map(({h,i})=>{
    const q=quotes[h.symbol]
    const data=analyse(q??{name:'',currency:'',bars:[]},date)
    if(!h.symbol)data.status='Enter ticker'
    else if(!q)data.status=q===null?'Unavailable':'Loading'
    return {h,i,q,...data}
  })}
}
type Model=ReturnType<typeof usePrices>
const fmt=(x?:number)=>x==null?'—':(x*100).toFixed(2)+'%'
const method='Daily change uses adjusted closes. Unusual means at least 2 standard deviations from the preceding 60 daily returns’ average. The 20-session return also uses adjusted prices. A move within range can still carry risk.'
const source='Yahoo Finance · Daily closes in listing currency. Prices can be delayed. Check issuer matches and corporate actions. Missing data or gaps over five calendar days suppress the signal.'
export function Prices({model,edit}:{model:Model,edit:(i:number,k:string)=>void}){
  const {items,refresh,date}=model
  const count=(s:string)=>items.filter(a=>a.status===s).length
  const normal=count('Within range'),unusual=count('Unusual'),waiting=count('Loading')
  return <section className="card price-check">
    <header><div><h3>Stock & ETF price check</h3><p>Through {date} · {items.length} listed positions · Funds, bonds and managed portfolios excluded</p></div>
    <button className="button secondary" disabled={!!waiting} onClick={refresh}>{waiting?'Checking '+waiting+'…':'Retry prices'}</button></header>
    {items.length>0&&<>
    <div className="counts"><b>{normal} within range</b><b>{unusual} unusual</b><b>{items.length-normal-unusual-waiting} need review</b></div>
    <p>{method}</p>
    <div className="table-wrap"><table><thead><tr>{['Holding / provider match','Ticker','Previous close','Latest close','Daily','20 sessions','Daily volatility','Assessment'].map(x=><th key={x}>{x}</th>)}</tr></thead>
    <tbody>{items.map(({h,i,q,last,prev,move,month,sd,z,status})=><tr key={i}>
      <td><b>{h.holding}</b><small>{q?.name}</small></td>
      <td><input key={h.symbol+h.holding} aria-label={'Ticker for '+h.holding} defaultValue={h.symbol} placeholder="Ticker" maxLength={14}
       onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur()}} onBlur={e=>{const v=symbolFor(e.target.value);e.target.value=v;if(v!==h.symbol)edit(i,v)}}/></td>
      {[prev,last].map((b,j)=><td key={j}>{b?.close? q?.currency+' '+b.close.toFixed(3):'—'}<small>{b?.date}</small></td>)}
      <td>{fmt(move)}</td><td>{fmt(month)}</td><td>{fmt(sd)}</td>
      <td><strong className={status==='Unusual'?'alert':status==='Within range'?'usual':''}>{status}</strong><small>{z!=null?z.toFixed(2)+'σ vs average':''}</small></td>
    </tr>)}</tbody></table></div>
    <p>Correct a ticker and press Enter. Examples include AAPL, D05.SI and 2826.HK. {source} Two years of history are requested and cached for five minutes.</p></>}
  </section>
}
export function appendPrices(book:Workbook,model:Model){
  const tab=book.addWorksheet('Price check',{views:[{state:'frozen',xSplit:1,ySplit:1}]})
  tab.addRow(['Holding','Ticker','Provider match','Currency','Previous date','Previous close','Latest date','Latest close','Daily change','20 sessions','Daily volatility','Z-score','Assessment'])
  ;[48,15,35,14,18,18,18,18,16,16,18,14,24].forEach((w,i)=>tab.getColumn(i+1).width=w)
  tab.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF133854'}}})
  for(const {h,q,prev,last,move,month,sd,z,status} of model.items){
    const r=tab.addRow([h.holding,h.symbol,q?.name,q?.currency,prev?.date,prev?.close,last?.date,last?.close,move,month,sd,z,status==='Loading'?'Pending at export':status])
    for(const j of [9,10,11])r.getCell(j).numFmt='0.00%;[Red]-0.00%'
    for(const j of [6,8])r.getCell(j).numFmt='0.000'
    r.getCell(12).numFmt='0.00'
    r.getCell(13).font={bold:true,color:{argb:status==='Unusual'?'FFAC381D':status==='Within range'?'FF087466':'FF656575'}}
  }
  tab.addRow([])
  for(const text of ['As of '+model.date,method,source]){
    const row=tab.addRow([text]);tab.mergeCells('A'+row.number+':H'+row.number);row.height=35;row.getCell(1).alignment={wrapText:true}
  }
}
