import {useEffect,useRef,useState} from 'react'
import type {Workbook} from 'exceljs'
import type {ImportedHolding} from './main'
import {extract,eligible,linkFact,check,type Fact,type Finding} from './facts'
import './factsheets.css'

async function read(file:File,signal:AbortSignal):Promise<Fact>{
  const id=crypto.randomUUID()
  const failed=(error:string):Fact=>({file:file.name,title:'',asOf:'',id,identifiers:[],passages:[],error})
  if(!/\.pdf$/i.test(file.name)||file.size>20971520)return failed('Select a PDF up to 20 MB.')
  const response=await fetch('/api/factsheet/read',{method:'POST',body:file,signal})
  const parsed=await response.json()
  if(!response.ok||!parsed.pages)return failed(parsed.error||'Unable to extract text.')
  const fact=extract(file.name,parsed.pages,id)
  if(fact.error)return fact
  try{
    const r=await fetch('/api/factsheet/review',{method:'POST',headers:{'Content-Type':'application/json'},signal,
      body:JSON.stringify({title:fact.title,passages:fact.passages.map(x=>x.topic+' · '+x.text)})})
    const result=await r.json()
    return {...fact,index:result.index,focus:result.focus,error:result.error}
  }catch{return {...fact,error:'AI unavailable. Check extracted text.'}}
}
type Props={facts:Fact[],change:(docs:Fact[])=>void,rows:ImportedHolding[],date:string,findings:(Finding|undefined)[],onBusy:(busy:boolean)=>void}
export function Factsheets(props:Props){
  const latest=useRef(props)
  latest.current=props
  const {facts,change,rows,date,findings}=props
  const [status,setStatus]=useState('')
  const controller=useRef<AbortController|null>(null)
  useEffect(()=>()=>controller.current?.abort(),[])
  async function add(files:File[]){
    if(!files.length||controller.current)return
    const ac=new AbortController()
    controller.current=ac
    props.onBusy(true)
    const loaded:Fact[]=[]
    try{
      for(const [n,file] of files.entries()){
        setStatus('Analysing '+(n+1)+' of '+files.length+' · '+file.name)
        try{loaded.push(await read(file,ac.signal))}
        catch{if(!ac.signal.aborted)loaded.push({file:file.name,id:crypto.randomUUID(),title:'',identifiers:[],asOf:'',passages:[],error:'Local PDF service unavailable.'})}
        if(ac.signal.aborted)return
      }
      latest.current.change([...latest.current.facts,...loaded])
    }finally{
      if(!ac.signal.aborted){setStatus('');latest.current.onBusy(false)}
      controller.current=null
    }
  }
  const count=findings.filter(x=>x?.verified).length
  return <section className="card fact-panel">
    <header><div><small>PRODUCT RESEARCH</small><h2>Unit trusts, bonds & DPMS</h2></div>
      <label className="button primary upload-button">Upload factsheets<input type="file" multiple accept=".pdf,application/pdf" disabled={!!status} onChange={e=>{void add(Array.from(e.target.files??[]));e.target.value=''}}/></label></header>
    <p>Choose multiple searchable PDFs, up to 20 MB and 80 pages each. Your Mac reads them locally. AI selects evidence from up to ten passages per document. Check the issue, currency, date and source before using column M.</p>
    {status&&<p role="status">{status}</p>}
    {facts.length>0&&<><p><b>{count} of {rows.filter(eligible).length} eligible positions covered</b> · Latest eligible sheet per holding. Future dates and documents over 120 days old require a replacement. A flagged match puts the affected transaction on hold. Positions without a linked PDF keep the existing planner rules.</p>
    {facts.map(f=>{
      const {i,issue}=linkFact(f,rows)
      const problem=f.error&&f.passages.length===0?f.error:check(f,date,issue)
      const selected=findings[i]?.source?.id===f.id
      const edit=(patch:Partial<Fact>)=>change(facts.map(x=>x===f?{...f,...patch}:x))
      return <article key={f.id}>
        <div><b>{f.file}</b><small>{f.title}</small>
        <strong className={problem?'fact-error':'fact-ok'}>{problem||(selected?'AI evidence selected':'Other edition selected')}</strong></div>
        <label>Holding<select value={i} disabled={!!status} onChange={e=>edit({link:+e.target.value,confirmed:false})}><option value={-1}>Unassigned</option>{rows.map((h,j)=>eligible(h)&&<option key={j} value={j}>{h.holding}</option>)}</select></label>
        <label>As of<input type="date" value={f.asOf} disabled={!!status||!!f.detectedDate} onChange={e=>edit({asOf:e.target.value})}/></label>
        <button className="button secondary" disabled={!!status} onClick={()=>change(facts.filter(x=>x!==f))}>Remove</button>
        {(issue==='Confirm product and share class'||f.confirmed)&&<label className="fact-wide"><input type="checkbox" checked={!!f.confirmed} onChange={e=>edit({confirmed:e.target.checked})}/> I checked the product, issue and share class against the PDF.</label>}
        {selected&&<p className="fact-wide"><b>{rows[i].adviserNote?'Adviser note retained':findings[i]?.action}</b> · {findings[i]?.note}</p>}
        {!!f.passages.length&&<details className="fact-wide"><summary>Check extracted evidence and page references</summary>
          {f.passages.map((x,j)=><p key={j}><b>{f.index===j?'AI selection · ':''}{x.topic} · p. {x.page}</b> {x.text}</p>)}
        </details>}
      </article>
    })}</>}
  </section>
}
export function exportFacts(book:Workbook,facts:Fact[],rows:ImportedHolding[],date:string,findings:(Finding|undefined)[]){
  if(!facts.length)return
  const tab=book.addWorksheet('Factsheets',{views:[{state:'frozen',ySplit:1,xSplit:1}]})
  tab.addRow(['Holding','PDF','As of','Status','AI focus','Action / rationale','Topic','PDF page','Extracted text','AI selection'])
  ;[40,47,15,28,20,58,18,12,60,16].forEach((width,i)=>tab.getColumn(i+1).width=width)
  tab.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF133854'}}})
  for(const f of facts){
    const {i,issue}=linkFact(f,rows),result=findings[i]
    const active=result?.source?.id===f.id
    const status=check(f,date,issue)||(active?'Selected':'Other edition used')
    const evidence=f.passages.length?f.passages:[undefined]
    evidence.forEach((p,n)=>{
      const r=tab.addRow([rows[i]?.holding||'Unassigned',f.file,f.asOf,status,f.focus||'—',n===0&&active?result.action+' · '+result.note:'',p?.topic,p?.page,p?.text,f.index===n?'Yes':''])
      r.alignment={wrapText:true,vertical:'middle'}
      r.height=n===0?185:104
    })
  }
  for(const [i,h] of rows.entries())if(eligible(h)&&!findings[i])tab.addRow([h.holding,'','','No verified sheet'])
}
