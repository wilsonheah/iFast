import {useState,useEffect} from 'react'
import type {Workbook} from 'exceljs'
import type {usePrices} from './Prices'
import type {ImportedHolding} from './main'
import './recommend.css'

type Article={title:string,url:string,summary:string,date:string}
type Result={article?:Article,stories?:Article[],reason?:string,action?:string,error?:string}
type Market=ReturnType<typeof usePrices>
const labels:Record<string,string>={monitor:'Monitor',checkExposure:'Review position size',investigateMove:'Investigate price move',verifyDevelopment:'Verify development'}
const percent=(n:number)=>Number((n*100).toFixed(2))
export function compose(result:Result|undefined,metrics:string,flag:string){
  if(!result?.article||!result.reason||!result.action)return ''
  const label=flag==='Unusual'?'Investigate price move':labels[result.action==='investigateMove'?'monitor':result.action]
  return 'AI draft · '+label+' — '+metrics+'. '+result.reason+' [News '+result.article.date+']'
}
export function useDrafts(market:Market,total:number){
  const [results,setResults]=useState<Record<string,Result>>({})
  const [retry,setRetry]=useState(0)
  const items=market.items.map(m=>{
    const {i,h,move,month,sd,status}=m
    const weight=total>0?percent(h.value/total):0
    const key=move!=null&&month!=null&&sd!=null&&m.z!=null&&total>0?JSON.stringify({
      ticker:h.symbol,name:m.q?.name||h.symbol,date:market.date,weight,daily:percent(move),monthly:percent(month),volatility:percent(sd),flag:status
    }):''
    const result=results[key]
    const metrics=weight.toFixed(2)+'% weight, '+(move==null?'no daily move':percent(move).toFixed(2)+'% daily')+(weight>=5?' · a 10% drop would reduce portfolio value by '+(weight/10).toFixed(2)+'%':'')
    const draft=compose(result,metrics,status)
    const state=!total?'Check cash / date':!key?status:!result?'Researching':result.error||'AI draft'
    const text=draft||((state==='Researching'||state==='Loading')?'':'Manual review — '+state+'. '+metrics+'.')
    return {...m,i,h,key,result,draft,text,state,weight}
  })
  const batch=JSON.stringify([...new Set(items.map(x=>x.key).filter(k=>k&&!results[k]))])
  const waiting=items.some(x=>x.state==='Loading')
  useEffect(()=>{
    if(waiting)return
    const controller=new AbortController()
    const timer=setTimeout(async()=>{
      const queue:string[]=JSON.parse(batch)
      const found:Record<string,Result>={}
      for(const key of queue){
        if(controller.signal.aborted)return
        try{
          const r=await fetch('/api/research',{method:'POST',headers:{'Content-Type':'application/json'},body:key,signal:controller.signal})
          found[key]=await r.json()
        }catch{found[key]={error:'Research unavailable'}}
        if(!controller.signal.aborted)setResults(old=>({...old,[key]:found[key]}))
      }
    },800)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[JSON.stringify(items.map(x=>x.key)),waiting,retry])
  const byIndex=new Map(items.map(x=>[x.i,x]))
  function apply(rows:ImportedHolding[]){
    return rows.map((h,i)=>{
      const item=byIndex.get(i)
      if(!item||h.adviserNote||h.omitDraft)return h
      return {...h,adviserNote:item.text,highlight:h.highlight||(item.draft?'Action':'')}
    })
  }
  return {items,apply,byIndex,pending:items.filter(x=>['Loading','Researching'].includes(x.state)).length,
    retry:()=>{setResults({});setRetry(n=>n+1)}}
}
type Model=ReturnType<typeof useDrafts>
export function Recommendations({model,onChange}:{model:Model,onChange:(i:number,h:ImportedHolding)=>void}){
  if(!model.items.length)return null
  return <section className="card ai-reviews">
    <header><div><h3>Research behind column M</h3>
    <p>{model.items.filter(x=>x.draft).length} AI drafts · {model.pending} pending · {model.items.filter(x=>x.text&&!x.draft).length} manual checks</p></div>
    <button className="button secondary" disabled={!!model.pending} onClick={model.retry}>Refresh research</button></header>
    <p>Apple Intelligence selects a source and research action from up to three headlines or summaries from the 14 days ending on the valuation date. Explanations use the selected headline and topic-specific checks. Weights include entered cash. Verify relevance and suitability before using a draft. Manual notes take priority.</p>
    {model.items.map(({i,h,result,draft,text,state,weight})=>{
      const article=result?.article??result?.stories?.[0]
      return <article key={i}>
        <div><b>{h.symbol||h.holding} · {weight.toFixed(2)}%</b><small>{h.adviserNote?'Adviser note':h.omitDraft?'Excluded':state}</small></div>
        <div><p>{h.adviserNote||text||'Checking prices and recent news…'}</p>
        {article&&<details><summary>{article.date} · {article.title}</summary><p>{article.summary||'Headline only'}</p><a target="_blank" rel="noreferrer" href={article.url}>Read source ↗</a></details>}
        {state==='No AI result'&&<small>Review the source manually. The model could not complete this item.</small>}</div>
        <div>{!h.adviserNote&&text&&<button onClick={()=>onChange(i,{...h,omitDraft:!h.omitDraft})}>{h.omitDraft?'Include proposal':'Exclude proposal'}</button>}
        {draft&&h.adviserNote&&<small>AI draft kept separate</small>}</div>
      </article>
    })}
    <p>Edit the Action field under Mapped holdings to override column M. AI drafts are research steps. They do not place orders.</p>
  </section>
}
export function appendResearch(book:Workbook,model:Model,date:string){
  const tab=book.addWorksheet('Research',{views:[{state:'frozen',ySplit:1,xSplit:1}]})
  tab.addRow(['Holding','Ticker','Weight','Research status','Research draft / data gap','News date (UTC)','News headline','Feed summary','Source','As of'])
  ;[35,13,13,20,54,18,46,58,20,16].forEach((width,i)=>tab.getColumn(i+1).width=width)
  tab.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF123B4B'}}})
  for(const x of model.items){
    const a=x.result?.article??x.result?.stories?.[0]
    const r=tab.addRow([x.h.holding,x.h.symbol,x.weight/100,x.h.adviserNote?'Adviser note':x.h.omitDraft?'Excluded':x.state,x.text||'Pending at export',a?.date,a?.title,a?.summary||(a?'Headline only':''),a?{text:'Open source',hyperlink:a.url}:null,date])
    r.getCell(3).numFmt='0.00%'
    r.getCell(9).font={color:{argb:'FF0070C0'},underline:true}
    r.alignment={vertical:'middle',wrapText:true}
    r.height=Math.max(104,Math.ceil((a?.summary.length??0)/46)*17,Math.ceil(x.text.length/42)*17)
  }
  tab.addRow([])
  const note=tab.addRow(['Apple Intelligence • Review drafts against linked sources. News covers headlines or summaries up to 14 days old. Weights reflect the export snapshot.'])
  tab.mergeCells('A'+note.number+':H'+note.number)
}
