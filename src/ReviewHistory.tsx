import {useState,useEffect,useMemo,useRef} from 'react'
import type {ImportedPortfolio} from './main'
import {baseline,cleanName,compare,latestReviews,localDate,newest,notices,reference,snapshot,validRef,type Feed,type SavedReview} from './history'
import {loadLibrary,markSeen,saveReview} from './reviewStore'
import {dollars,type plan} from './planner'
import './history.css'

export function useLibrary(){
 const [reviews,setReviews]=useState<SavedReview[]>([])
 const [seen,setSeen]=useState<string[]>([])
 const [loaded,setLoaded]=useState(false),[error,warn]=useState('')
 const [feed,setFeed]=useState<Feed>({})
 const [checked,stamp]=useState(''),[checking,busy]=useState(false)
 const [tick,refresh]=useState(0)
 const generation=useRef(0)
 async function reload(){
   const seq=++generation.current
   try{
     const db=await loadLibrary()
     if(seq!==generation.current)return
     setReviews(db.reviews.sort(newest));setSeen(db.seen);setLoaded(true);warn('')
   }catch{warn('Client history unavailable. Check browser storage permissions.')}
 }
 useEffect(()=>{
   void reload()
   const timer=setInterval(()=>refresh(t=>t+1),30*60000)
   const focus=()=>{void reload()}
   window.addEventListener('focus',focus)
   return ()=>{clearInterval(timer);window.removeEventListener('focus',focus)}
 },[])
 const today=localDate()
 const latest=useMemo(()=>latestReviews(reviews,today),[reviews,today])
 const codes=JSON.stringify([...new Set(latest.flatMap(r=>r.portfolio.holdings.filter(h=>/^(stock|etf)$/i.test(h.productType)&&h.symbol).map(h=>h.symbol)))].sort())
 useEffect(()=>{
   const controller=new AbortController(),queue:string[]=JSON.parse(codes)
   setFeed({});stamp('');busy(queue.length>0)
   if(!queue.length)return
   const results:Feed={}
   async function worker(){
     while(queue.length&&!controller.signal.aborted){
       const symbol=queue.shift()!
       try{
         const r=await fetch('/api/history/'+encodeURIComponent(symbol),{signal:controller.signal,cache:'no-store'})
         const q=r.ok?await r.json():null
         results[symbol]=Array.isArray(q?.bars)?q:null
       }catch{results[symbol]=null}
     }
   }
   void Promise.all([worker(),worker(),worker()]).then(()=>{
     if(controller.signal.aborted)return
     setFeed(results);stamp(new Date().toLocaleString('en-SG'));busy(false)
   })
   return ()=>controller.abort()
 },[codes,tick])
 const all=useMemo(()=>notices(reviews,feed,today),[reviews,feed,today])
 const unread=all.filter(n=>!seen.includes(n.key))
 async function ack(key:string,value:boolean){
   try{await markSeen(key,value);await reload()}catch{warn('Could not save alert status.')}
 }
 return {reviews,latest,loaded,error,all,seen,unread,ack,checked,checking,refresh:()=>refresh(t=>t+1),reload}
}
export type Library=ReturnType<typeof useLibrary>
const pct=(n:number)=>n.toFixed(2)+'%'
function Compare({old,current,total}:{old:SavedReview,current:ImportedPortfolio,total:number}){
 const rows=compare(old,current.holdings,total)
 const change=total-old.total
 return <div className="comparison">
  <div className="review-metrics">
   <div>Prior balance · {old.date}<b>{dollars(old.total)}</b></div>
   <div>Current balance · {current.valuationDate}<b>{dollars(total)}</b></div>
   <div>Balance change<b>{dollars(change)} ({pct(100*change/old.total)})</b></div>
   <div>Unrealised P/L change<b>{[...current.holdings,...old.portfolio.holdings].every(h=>h.hasPnl)?dollars(current.totalPnl-old.portfolio.totalPnl):'Incomplete cost data'}</b></div>
  </div>
  <p>Cash flows and position changes affect balances. Additional cash changed from {dollars(old.cash)} to {dollars(total-current.totalValue)}. Confirm any unentered cash before comparing.</p>
  <div className="review-table"><table><thead><tr>{['Investment','Status','Previous SGD','Current SGD','Change SGD','Units before → now','Weight before → now'].map(t=><th key={t}>{t}</th>)}</tr></thead>
   <tbody>{rows.map(x=><tr key={x.key}><td>{x.name}</td><td>{x.status}</td><td>{dollars(x.past)}</td><td>{dollars(x.now)}</td><td className={x.change<0?'negative':''}>{dollars(x.change)}</td><td>{x.oldQty??'—'} → {x.newQty??'—'}</td><td>{pct(x.prior)} → {pct(x.weight)}</td></tr>)}</tbody>
  </table></div>
 </div>
}
export function bindReview(p:ImportedPortfolio,ref:string,records:SavedReview[]){
 const id=reference(ref)
 const existing=records.find(r=>r.ref===id)
 const linked=records.some(r=>r.ref===p.reference)
 const same=!!existing&&(!p.named||cleanName(existing.name)===cleanName(p.clients[0]))
 return {...p,reference:id,report:{...p.report,name:same?existing.name:linked?p.clients[0]:p.report.name,previousDate:'',previousValue:''},
   profile:linked?p.importProfile:p.profile}
}
type Controls={library:Library,p:ImportedPortfolio,set:(p:ImportedPortfolio)=>void,model:ReturnType<typeof plan>,disabled:boolean,go:(s:string)=>void}
export function SavePanel({library:l,p,set,model,disabled,go}:Controls){
 const [message,show]=useState(''),[busy,setBusy]=useState(false)
 const [saved,setSaved]=useState('')
 const id=reference(p.reference)
 const existing=l.reviews.find(r=>r.ref===id)
 const name=p.report.name.trim()
 const old=baseline(l.reviews,id,p.valuationDate)
 const conflict=(p.named&&cleanName(p.clients[0])!==cleanName(name))||existing&&(cleanName(existing.name)!==cleanName(name)||p.named&&cleanName(p.clients[0])!==cleanName(existing.name))
 const duplicate=l.reviews.some(r=>r.ref===id&&r.date===p.valuationDate)
 const reason=!l.loaded?'Waiting for local storage.':!validRef(id)?'Choose a saved client or enter a new unique reference.':!name?'Enter a client name.':conflict?'This reference belongs to a different name. Check the uploaded client.':p.valuationDate>localDate()?'Future valuations cannot be saved.':disabled?'Wait for the checks to finish and resolve any invalid inputs.':''
 const preview=!reason&&model.total>0?notices([...(old?[old]:[]),{...snapshot(p,model),id:-1}],{},localDate()):[]
 const current=JSON.stringify([p,model.items.map(i=>i.text)])
 async function save(){
   if(busy||reason)return
   setBusy(true);show('')
   try{
     await saveReview(snapshot(p,model))
     await l.reload()
     setSaved(current);show('Saved '+p.valuationDate+' for '+name+'.')
   }catch(err){show(err instanceof Error?err.message:'Unable to save.')}
   finally{setBusy(false)}
 }
 return <section className="card review-library">
   <header><h2>Client review history</h2><button className="button secondary" onClick={()=>go('Client history')}>All reviews</button></header>
   <div className="review-fields">
     <label>Saved client<select aria-label="Saved client" disabled={!!p.sourceRef} value={existing?id:''} onChange={e=>set(bindReview(p,e.target.value,l.reviews))}>
      <option value="">New client</option>{Array.from(new Set(l.reviews.map(r=>r.ref))).map(ref=><option key={ref} value={ref}>{l.reviews.find(r=>r.ref===ref)?.name} ({ref})</option>)}
     </select></label>
     <label>Client reference<input placeholder="e.g. C-001" value={p.reference} maxLength={48} disabled={!!p.sourceRef} onChange={e=>set(bindReview(p,e.target.value,l.reviews))}/></label>
     <label>Client name<input aria-label="History client name" value={p.report.name} onChange={e=>set({...p,report:{...p.report,name:e.target.value}})}/></label>
     <button className="button primary" disabled={!!reason||busy||saved===current} onClick={save}>{busy?'Saving…':saved===current?'Saved':duplicate?'Save new revision':'Save review'}</button>
   </div>
   <p>Use a unique non-sensitive reference per client account. Optional Holdings columns are Client ID, Client Name and Valuation Date. Saved reviews stay in this browser at this address. Clearing site data removes them.</p>
   {l.error&&<p role="alert">{l.error}</p>}
   <strong role="status">{reason||(saved===current||!message.startsWith('Saved ')?message:'')||(duplicate?'A review already exists on this date. Saving adds a revision.':old?'Comparing with the latest earlier review.':'No earlier review for this reference.')}</strong>
   {preview.length>0&&saved!==current&&<details open><summary>Needs attention on this upload ({preview.length})</summary>{preview.map(n=><p key={n.key}><b>{n.product} · {n.title}</b> {n.reason}</p>)}</details>}
   {old&&!conflict&&model.total>0&&<Compare old={old} current={p} total={model.total}/>}
 </section>
}
export function HistoryPage({library:l,open,go}:{library:Library,open:(r:SavedReview)=>void,go:(s:string)=>void}){
 const [filter,search]=useState(''),[selected,select]=useState<number>(),[all,toggle]=useState(false)
 const visible=(s:string)=>s.toLowerCase().includes(filter.toLowerCase().trim())
 const matches=l.reviews.filter(x=>visible(x.name+' '+x.ref))
 const current=matches.find(x=>x.id===selected)??matches[0]
 const old=current&&baseline(l.reviews,current.ref,current.date)
 const alerts=(all?l.all:l.unread).filter(n=>visible(n.name+' '+n.ref))
 return <div className="review-library">
   <header><div><small>LOCAL WORKSPACE</small><h1>Client history</h1></div><button className="button primary" onClick={()=>go('Excel export')}>Review holdings</button></header>
   <p>Saved in this browser only. Each review keeps the portfolio, adviser inputs, factsheet findings and proposed actions as of the save date. Download reports for independent records.</p>
   {l.error&&<p role="alert">{l.error}</p>}
   <div className="review-metrics">
    <div>Client accounts<b>{l.latest.length}</b></div><div>Reviews and revisions<b>{l.reviews.length}</b></div><div>Latest reported balances<b>{dollars(l.latest.reduce((n,x)=>n+x.total,0))}</b></div><div>Open alerts<b>{l.unread.length}</b></div>
   </div>
   <section className="card">
    <header><h2>Needs attention</h2><button className="button secondary" onClick={l.refresh} disabled={l.checking}>{l.checking?'Checking prices…':'Check prices now'}</button></header>
    <p>Latest saved review per account. Stock and ETF prices refresh when the app opens and every 30 minutes while open. {l.checked&&'Last check '+l.checked+'.'} Balances and weights change only after a new review.</p>
    <div className="review-fields"><input placeholder="Find client or reference" aria-label="Filter saved clients" value={filter} onChange={e=>search(e.target.value)}/><label><input type="checkbox" checked={all} onChange={e=>toggle(e.target.checked)}/> Include acknowledged alerts</label></div>
    <div className="review-alerts">{alerts.map(n=><article key={n.key}><div><b>{n.name} ({n.ref}) — {n.product}</b><p><strong>{n.title}.</strong> {n.reason}</p></div>
      <button className="button secondary" onClick={()=>{select(n.id);document.getElementById('timeline')?.scrollIntoView({behavior:'smooth'})}}>View review</button>
      <button className="button secondary" onClick={()=>l.ack(n.key,!l.seen.includes(n.key))}>{l.seen.includes(n.key)?'Reopen':'Acknowledge'}</button></article>)}
      {!alerts.length&&<p>{l.reviews.length?'No matching open alerts.':'Save your first review under Excel export to start monitoring.'}</p>}</div>
    <details><summary>Alert rules</summary><p>Daily move at least 2 standard deviations from the prior 60-day average, adjusted price decline of 10% since review, 10% balance or unchanged-unit value decline, position above its cap, 2 percentage points of target drift, outstanding product checks, missing data or 90 days since valuation. Review flags are not trade instructions.</p></details>
   </section>
   <section id="timeline" className="card"><h2>Saved reviews</h2>
   {current?<><div className="review-fields"><label>Account and review<select aria-label="Account and review" value={current.id} onChange={e=>select(+e.target.value)}>{matches.map(x=><option key={x.id} value={x.id}>{x.name} ({x.ref}) · {x.date} · #{x.id}</option>)}</select></label>
   <button className="button secondary" onClick={()=>open(current)}>Reopen as draft</button></div>
   <p>Saved {new Date(current.saved).toLocaleString('en-SG')} · {current.portfolio.fileName} · {dollars(current.total)}. Reopening refreshes analysis. The saved version remains unchanged.</p>
   {old&&<Compare old={old} current={current.portfolio} total={current.total}/>}
   <h3>Original positions and actions</h3>
   <div className="review-table"><table><thead><tr><th>Investment</th><th>Units</th><th>SGD</th><th>Saved column M</th></tr></thead><tbody>{current.portfolio.holdings.map((h,i)=><tr key={i}><td>{h.holding}</td><td>{h.hasQuantity?h.quantity:'—'}</td><td>{dollars(h.value)}</td><td>{current.actions[i].text||'—'}</td></tr>)}</tbody></table></div></>:<p>No matching saved reviews.</p>}</section>
 </div>
}
