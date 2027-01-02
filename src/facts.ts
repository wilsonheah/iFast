import type {ImportedHolding} from './main'
import type {Profile} from './allocation'

type Topic='Mix'|'Credit'|'Terms'|'Cost'|'Risk'|'Performance'|'Objective'
export type Passage={topic:Topic,page:number,text:string}
export type Fact={id:string,detectedDate?:string,file:string,title:string,asOf:string,identifiers:string[],passages:Passage[],index?:number,focus?:string,error?:string,link?:number,confirmed?:boolean}
export type Finding={action:string,note:string,block:boolean,source?:Fact,verified?:boolean}
export const eligible=(h:ImportedHolding)=>/^(UT|Unit Trust|Bond|DPMS)$/i.test(h.productType)
const clean=(t:string)=>t.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
const tokens=(t:string)=>clean(t).split(' ').filter(w=>w.length>2&&!/^(the|and|sgd|usd|portfolio|fund|igp|etf|dpms|ifast|core|equity|equities|bond|inc|acc|corp|class|powered|sgx|limited|factsheet)$/.test(w))
const isin=/\b[A-Z]{2}[A-Z0-9]{9}\d\b/g
const months='janfebmaraprmayjunjulaugsepoctnovdec'
function publication(text:string){
  const m=text.match(/(?:as (?:of|at)|data to|report date|factsheet date|dated|updated)\s*[:\-]?\s*(\d{4}-\d\d-\d\d|\d{1,2}[ \-/](?:[A-Za-z]+|\d\d?)[ \-/]\d{4})/i)||
    text.slice(0,350).match(/(?:^|\n)\s*(\d{1,2} [A-Za-z]+ \d{4})\s*(?:\n|$)/)
  if(!m)return ''
  const [a,b,c]=m[1].toLowerCase().split(/[ \-/]/)
  const month=/^\d+$/.test(b)?+b:months.indexOf(b.slice(0,3))/3+1
  if(!Number.isInteger(month)||month<1||month>12)return ''
  const date=a.length===4?m[1]:c+'-'+String(month).padStart(2,'0')+'-'+a.padStart(2,'0')
  return Number.isFinite(Date.parse(date))&&new Date(date).toISOString().startsWith(date)?date:''
}
const topics:[Topic,RegExp][]=[
  ['Credit',/credit rating|issue rating|credit quality|non.investment grade|below investment grade|credit risk|subordinated|rated (?:A|B|C)|default risk|unrated/i],
  ['Terms',/maturity|callable|call date|coupon|yield to|duration|redemption (?:fee|date)|senior unsecured|subordinated/i],
  ['Cost',/management fee|expense ratio|ongoing charges|sales charge|annual fee/i],
  ['Mix',/equities|equity exposure|asset allocation|fixed income|equity securities|invested in stocks|top (?:10|ten) holdings/i],
  ['Risk',/risk profile|risk rating|risk level|high risk|volatility|drawdown|concentration risk|currency risk|interest rate risk|leverage/i],
  ['Performance',/benchmark|annualised return|annualized return|total return|year.to.date/i],
  ['Objective',/investment objective|aims to|seeks to|investment horizon/i]
]
export function extract(file:string,pages:string[],id:string):Fact{
  const text=pages.join('\n')
  const title=pages[0]?.split(/\n/).map(l=>l.trim()).filter(Boolean).slice(0,5).join(' ').slice(0,220)||''
  const candidates:Array<Passage&{score:number}>=[]
  pages.forEach((page,p)=>{
    if(/risk rating methodology|important notes for ifast discretionary|list of risks for ifast discretionary|risk rating overview/i.test(page.slice(0,430)))return
    const lines=page.split(/\n/).map(t=>t.replace(/\s+/g,' ').trim()).filter(Boolean)
    for(let n=0;n<lines.length;n++){
      let t=lines[n]
      if(/^(?:risk rating|investment objective|portfolio holdings|asset allocation|performance|key features)$/i.test(t)||/risk rating\s*:\s*\d+\s*[-–]|(?:lowest|lower|higher|high|low) to (?:lower|higher|high|low)|\brisk rating\s*\d+\s*[-–]|\d+\s*[-–]\s*(?:moderately |very )?(?:low|high|lower|higher) risk|\bshort duration bonds\b/i.test(t))continue
      if(t.length<5||/gross dividends|net of management fees|past performance|disclaimer|copyright|^https:|not a reliable|does not constitute|any investment involves/i.test(t))continue
      const match=topics.find(([,re])=>re.test(t))
      if(!match)continue
      if((!/[0-9%]/.test(t)&&t.length<28||/\b(and|of|with|in|for|the|that|based|to|a|are|on|is)$/i.test(t))&&lines[n+1]&&!/^[A-Z ]{5,}$/.test(lines[n+1]))t+=' '+lines[n+1]
      const score=(/annualised volatility|annualized volatility|maturity|issue rating|credit rating|management fee|(?:[0-9])% (?:into |in )?equities/i.test(t)?3:0)+(/\d/.test(t)?3:0)+(/\d\s*%/.test(t)?3:0)+(p===0?2:0)+(/^(Credit|Mix|Terms)$/.test(match[0])?2:0)-(/gross dividends|disclaimer|net of management fees|performance data/i.test(t)?6:0)
      candidates.push({topic:match[0],page:p+1,text:t.slice(0,260),score})
    }
  })
  candidates.sort((a,b)=>b.score-a.score)
  const passages:Passage[]=[]
  for(const max of [1,2,3])for(const c of candidates){
    if(passages.length>=10||passages.some(p=>p.text===c.text)||passages.filter(p=>p.topic===c.topic).length>=max)continue
    passages.push({text:c.text,topic:c.topic,page:c.page})
  }
  return {id,file,title,detectedDate:publication(text),asOf:publication(text),identifiers:[...new Set(text.match(isin)??[])],passages,
    error:!text.trim()?'No text layer. Upload a searchable PDF.':!passages.length?'No usable evidence found.':undefined}
}
export function match(f:Fact,h:ImportedHolding){
  const name=clean(h.holding),title=clean(f.title),label=clean(f.title+' '+f.file)
  const code=h.isin?.toUpperCase()||''
  const hasCode=!!code&&/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(code)
  const id=hasCode&&f.identifiers.includes(code)
  const exact=name.length>=6&&(' '+title+' ').includes(' '+name+' ')
  const words=[...new Set(tokens(h.holding))]
  const overlap=words.filter(w=>label.split(' ').includes(w)).length
  const autoMate=/auto mate/.test(name)&&/auto mate/.test(title)&&name.includes('aggressive')&&title.includes('aggressive')
  const score=id?100:exact||autoMate?90:overlap?Math.min(75,Math.round(68*overlap/Math.max(1,words.length))):0
  let issue=''
  if(hasCode&&f.identifiers.length&&!id)issue='ISIN differs'
  else if((/\betf\b/.test(name)&&/\b(ut|unit trust)\b/.test(label))||(/\but\b/.test(name)&&/\betf\b/.test(label)))issue='ETF / unit trust mismatch'
  else if((/\bactive\b/.test(name)&&/\bblended\b/.test(label))||(/\bblended\b/.test(name)&&/\bactive\b/.test(title)&&!title.includes('blended')))issue='Active / Blended mandate mismatch'
  else {
    const currencies=(s:string):string[]=>s.match(/\b(?:usd|sgd|hkd|eur|aud|jpy|gbp)\b/g)??[]
    const desired=currencies(name),found=currencies(clean(f.file+' '+f.title))
    if(desired.length&&found.length&&!desired.some(c=>found.includes(c)))issue='Currency or share class differs'
    else if(f.identifiers.length>1&&!exact)issue='Multiple share classes or issues'
    else if(!id&&!exact&&!autoMate)issue='Confirm product and share class'
  }
  return {score,issue}
}
export function linkFact(f:Fact,rows:ImportedHolding[]){
  const options=rows.map((h,i)=>({i,...match(f,h)})).filter(x=>eligible(rows[x.i])&&x.score>0).sort((a,b)=>b.score-a.score)
  const i=f.link??(options[0]&&options[0].score>=25&&options[0].score!==options[1]?.score?options[0].i:-1)
  if(i<0||!rows[i])return {i:-1,issue:'Select a holding'}
  const issue=match(f,rows[i]).issue
  return {i,issue:issue==='Confirm product and share class'&&f.confirmed?'':issue}
}
export function check(f:Fact,date:string,issue:string){
  if(issue)return issue
  if(!f.asOf)return 'Confirm publication date'
  if(f.asOf>date)return 'Published after review date'
  if(Date.parse(date)-Date.parse(f.asOf)>120*86400000)return 'Over 120 days old'
  if(f.error||f.index==null||!f.passages[f.index])return f.error||'AI evidence unavailable'
  return ''
}
const steps:Record<Topic,string>={
  Mix:'Check combined equity and fund overlap before adding.',
  Credit:'Review issuer credit quality and debt service before increasing exposure.',
  Terms:'Compare maturity, call terms and rates with the client’s cash needs.',
  Cost:'Compare ongoing fees and net returns with like-for-like alternatives.',
  Risk:'Check downside tolerance and the intended holding period.',
  Performance:'Compare net returns with the same benchmark period and currency.',
  Objective:'Check the mandate against the client’s objective and horizon.'
}
export function evaluate(facts:Fact[],rows:ImportedHolding[],date:string,p:Profile,total:number){
  const linked=facts.map(f=>({f,...linkFact(f,rows)}))
  return rows.map((h,i):Finding|undefined=>{
    if(!eligible(h)||!facts.length)return
    const docs=linked.filter(x=>x.i===i)
    const valid=docs.filter(x=>!check(x.f,date,x.issue)).sort((a,b)=>b.f.asOf.localeCompare(a.f.asOf))
    if(!valid.length){
      if(!docs.length)return
      const doc=docs[0]
      return {source:doc.f,action:'REVIEW',block:true,note:check(doc.f,date,doc.issue)+'. Verify a current matching factsheet before changing exposure.'}
    }
    const f=valid[0].f
    const ev=f.passages[f.index!]
    const weight=total>0?h.value/total*100:0
    const bond=/^bond$/i.test(h.productType),dpms=/^dpms$/i.test(h.productType)
    const equity=f.passages.find(x=>/\b(?:[7-9]\d|100)%\s*(?:into|in|to|of)?\s*equiti(?:es|y)|\b(?:[7-9]\d|100)%\s*equity/i.test(x.text))
    const conflict=!!equity&&(p.risk==='Conservative'||p.goal==='Capital preservation'||!!p.years&&+p.years<3)
    const large=!!p.risk&&+p.fundCap>0&&weight>+p.fundCap&&!bond
    const review=conflict||large||f.focus!=='monitor'||!p.goal||!p.risk||!p.years
    const profileReason=p.risk&&p.goal&&p.years?p.risk+' / '+p.goal.toLowerCase()+', '+p.years+'y. ':'Confirm objective, risk profile and horizon. '
    const lead=conflict?equity!:ev
    const why=conflict?'Equity-heavy mandate may exceed the client’s risk budget.':large?'Above the '+p.fundCap+'% fund cap. Review concentration.':steps[lead.topic]
    const terms=f.passages.find(x=>x.topic==='Terms'&&/maturity|callable/i.test(x.text))
    const next=bond?(terms&&terms!==lead?' “'+terms.text+'” (p. '+terms.page+').':' Check current yield and issuer disclosures.'):
      dpms?' Check recurring contributions and overlapping exposures.':conflict?' Compare a lower-equity alternative and switching charges.':' Verify share class and net costs.'
    const action=!review?'HOLD':bond?(lead.topic==='Credit'?'CHECK CREDIT':'CHECK BOND TERMS'):dpms?'REVIEW MANDATE':conflict?'ASSESS SWITCH':large?'REVIEW SIZE':'REVIEW FUND'
    return {source:f,action,block:review,verified:true,
      note:weight.toFixed(2)+'% weight. '+profileReason+why+next+' “'+lead.text+'” ('+f.asOf+', p. '+lead.page+').'}
  })
}
