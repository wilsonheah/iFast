import {useEffect,useRef,useState} from 'react'
import type {ReportData,ReportFields} from './wordReview'
import {dateLabel} from './dates'
import './wordPanel.css'

export function WordPanel({data,change,busy,linked}:{linked:boolean,data:ReportData,change:(f:ReportFields)=>void,busy:string}){
 const {fields:f,model:m}=data
 const [state,update]=useState<{key:string,blob?:Blob,error?:string}>({key:''})
 const [retry,refresh]=useState(0)
 const key=JSON.stringify([f,m.date,m.total,m.cash,m.settings,m.after,m.endingCash,m.minimumCash,data.profile,data.managed,
   m.items.map(x=>[x.h.holding,x.h.productType,x.h.symbol,x.h.assetClass,x.h.value,x.h.unrealisedPnl,x.h.investmentAmount,x.text,x.reason,x.qty,x.delta,x.incoming,x.h.fact?.source?.file]),
   data.news.map(n=>[n.status,n.move,n.last?.date,n.result?.article?.url]),retry])
 const current=useRef(data)
 current.current=data
 useEffect(()=>{
   if(busy)return
   let cancelled=false
   const timer=setTimeout(async()=>{
     try{
       const {buildReport,validateReport}=await import('./wordReview')
       const snapshot=current.current
       const problem=validateReport(snapshot.fields,snapshot.model.date)
       if(problem){if(!cancelled)update({key,error:problem});return}
       const bytes=await buildReport(snapshot)
       if(!cancelled)update({key,blob:new Blob([new Uint8Array(bytes)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})})
     }catch{if(!cancelled)update({key,error:'Unable to prepare the report. Check your inputs and try again.'})}
   },350)
   return ()=>{cancelled=true;clearTimeout(timer)}
 },[key,busy])
 const available=!busy&&key===state.key&&state.blob
 const download=()=>{
   if(!available)return
   const url=URL.createObjectURL(available)
   const a=document.createElement('a')
   a.href=url
   a.download=f.name.trim().replace(/[^\p{L}\p{N} ._-]/gu,'_').slice(0,90)+'_Portfolio review_'+dateLabel(f.reviewDate||m.date)+'.docx'
   a.click()
   setTimeout(()=>URL.revokeObjectURL(url),30000)
 }
 const field=(k:keyof ReportFields,label:string,placeholder='',type='text')=><label>{label}<input readOnly={linked&&(k==='previousDate'||k==='previousValue')} type={type} value={f[k]} placeholder={placeholder} onChange={e=>change({...f,[k]:e.target.value})}/></label>
 return <section className="card word-export">
   <header><div><small>CLIENT REPORT</small><h2>Word portfolio review</h2></div>
   <button className="button primary" disabled={!available} onClick={download}>Download Word report</button></header>
   <div className="word-fields">{field('name','Client name')}{field('account','Account type','Optional')}{field('reviewDate','Report date','','date')}</div>
   <details><summary>Previous review, contributions and adviser comments</summary>
   {linked&&<p>Previous values are linked to the saved client review.</p>}<div className="word-fields">{field('previousDate','Previous review date','','date')}{field('previousValue','Previous value (SGD)','Optional')}{field('capital','Net contributions (SGD)','Deposits less withdrawals')}</div>
   <div className="word-fields">{(['comment','rsp'] as const).map(k=><label key={k}>{k==='comment'?'Market and portfolio commentary':'Regular savings instructions'}<textarea value={f[k]} onChange={e=>change({...f,[k]:e.target.value})}/></label>)}</div></details>
   <p role="status">{busy||(key!==state.key?'Preparing Word report…':state.error||'Ready to download. Changes to the analysis update this draft automatically.')}</p>
   {state.error&&!busy&&<button className="button secondary" onClick={()=>refresh(n=>n+1)}>Retry</button>}
   <p>{m.preview?'This report uses the equal-weight illustration. Apply client targets below for a personalised trade plan. ':''}Confirm the client name and review the draft before sharing. The report date defaults to the valuation date.</p>
 </section>
}
