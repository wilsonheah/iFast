import JSZip from 'jszip'
import template from './demo1Template'
import {dollars,type plan} from './planner'
import type {Profile} from './allocation'
import type {useDrafts} from './Recommendations'
import {dateLabel} from './dates'

export type ReportFields={name:string,account:string,reviewDate:string,previousDate:string,previousValue:string,capital:string,comment:string,rsp:string}
export const blankReport:ReportFields={name:'',account:'',reviewDate:'',previousDate:'',previousValue:'',capital:'',comment:'',rsp:''}
export type ReportData={fields:ReportFields,model:ReturnType<typeof plan>,profile:Profile,managed:string,news:ReturnType<typeof useDrafts>['items']}
type Item=ReportData['model']['items'][number]
const xml=(v:string)=>v.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const amount=(s:string)=>Number(s.replace(/,/g,''))
const pct=(n:number)=>n.toFixed(2)+'%'
const dateText=(s:string)=>new Date(s+'T00:00:00Z').toLocaleDateString('en-GB',{day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'}).replace(/ /g,'-')
const run=(s:string,style='')=>'<w:r><w:rPr>'+style+'</w:rPr><w:t xml:space="preserve">'+xml(s).replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">')+'</w:t></w:r>'
const bold='<w:b/>',blue='<w:color w:val="0070C0"/>',keep='<w:keepNext/>'
const para=(body:string,props='')=>'<w:p><w:pPr>'+props+'</w:pPr>'+body+'</w:p>'
const heading=(text:string)=>para(run(text,bold),keep)
const note=(s:string)=>para(run(s,bold+'<w:i/>'+blue))
const listed=(x:Item)=>/^(Stock|ETF)$/i.test(x.h.productType)
const percentChange=(n:number)=>(n>0?'+':'')+pct(n)
function group(x:Item,managed:string){
 const h=x.h
 if(h.productType==='DPMS'&&['Other','-'].includes(h.assetClass))return managed
 if(/equity|equities/i.test(h.assetClass)||/^stock$/i.test(h.productType))return 'Equity'
 if(/bond|fixed income|cash|money market/i.test(h.assetClass)||/^bond$/i.test(h.productType))return 'Income'
 return 'Unclassified'
}
function summary(rows:string[][]){
 const widths=[3230,2100,3690]
 const border=['top','bottom','left','right','insideH','insideV'].map(b=>'<w:'+b+' w:val="single" w:sz="4" w:color="DDDDDD"/>').join('')
 return '<w:tbl><w:tblPr><w:tblW w:w="9020" w:type="dxa"/><w:tblBorders>'+border+'</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+
 rows.map(([label,value,description,color])=>'<w:tr><w:trPr><w:cantSplit/></w:trPr>'+[label,value,description].map((s,i)=>'<w:tc><w:tcPr><w:tcW w:w="'+widths[i]+'" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>'+
 para(run(s,(i<2?bold:'<w:i/>')+'<w:color w:val="'+(color||'202020')+'"/><w:sz w:val="20"/>'),'<w:spacing w:before="50" w:after="50" w:line="240" w:lineRule="auto"/><w:jc w:val="'+(i===1?'right':'left')+'"/>')+'</w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>'
}
export function validateReport(f:ReportFields,date:string){
 if(!f.name.trim())return 'Enter a client name for the report.'
 if(f.reviewDate&&f.reviewDate<date)return 'The report date must be on or after the valuation date.'
 if(!!f.previousDate!==!!f.previousValue||f.previousDate&&f.previousDate>=date)return 'Enter both an earlier review date and its portfolio value, or leave both blank.'
 for(const s of [f.capital,f.previousValue])if(s&&(!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(s)||!Number.isFinite(amount(s))||amount(s)<=0))return 'Use positive SGD figures with up to two decimals.'
 return ''
}
export async function buildReport(data:ReportData){
 const {fields:f,model:m,profile,managed,news}=data
 const error=validateReport(f,m.date)
 if(error||m.problems.length)throw Error(error||m.problems[0])
 const zip=await JSZip.loadAsync(template,{base64:true})
 const parts:string[]=[]
 let rels=await zip.file('word/_rels/document.xml.rels')!.async('string')
 let linkId=100
 function link(url:string,label:string){
   if(!/^https:\/\//i.test(url))return run(label)
   const id='rId'+linkId++
   rels=rels.replace('</Relationships>','<Relationship Id="'+id+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="'+xml(url)+'" TargetMode="External"/></Relationships>')
   return '<w:hyperlink r:id="'+id+'">'+run(label,blue+'<w:u w:val="single"/>')+'</w:hyperlink>'
 }
 const push=(s:string)=>parts.push(s)
 const exposures=(key:string,after=false)=>m.items.filter(x=>group(x,managed)===key).reduce((n,x)=>n+x.h.value+(after?x.delta+x.incoming:0),0)/(after?m.after:m.total)*100
 const equity=exposures('Equity'),projected=exposures('Equity',true),unknown=exposures('Unclassified')
 const listedPct=m.items.filter(listed).reduce((n,x)=>n+x.weight,0)
 const rows=[
   ['Portfolio value',dollars(m.total),'As at '+dateText(m.date)],
   ['Investments',dollars(m.total-m.cash),m.items.length+(m.items.length===1?' holding':' holdings')],
   ['Additional cash',dollars(m.cash),pct(m.cash/m.total*100)+' of portfolio'],
 ]
 if(m.items.every(x=>x.h.hasPnl)){
   const gain=m.items.reduce((n,x)=>n+x.h.unrealisedPnl,0)
   const cost=m.items.reduce((n,x)=>n+x.h.investmentAmount,0)
   rows.push(['Unrealised gain / loss',dollars(gain),cost>0&&m.items.every(x=>x.h.hasCost)?percentChange(gain/cost*100)+' on invested cost':'Open positions only',gain<0?'B52A28':'0070C0'])
 }
 if(f.capital){
   const net=amount(f.capital)
   rows.push(['Net contributions',dollars(net),'Contributions less withdrawals'],['Value less contributions',dollars(m.total-net),percentChange((m.total-net)/net*100)+' of net contributions','0070C0'])
 }
 if(f.previousValue){
   const prev=amount(f.previousValue)
   rows.push(['Previous valuation',dollars(prev),dateText(f.previousDate)],['Change in balance',dollars(m.total-prev),percentChange((m.total/prev-1)*100)+' including cash flows',m.total<prev?'B52A28':'604086'])
 }
 rows.push(['Equity',pct(equity),'Current allocation','548235'],['Income and cash',pct(exposures('Income')+m.cash/m.total*100),'Current allocation','0070C0'])
 if(unknown>0)rows.push(['Unclassified',pct(unknown),'Excluded from equity and income'])
 rows.push(['Revised equity',pct(projected),'After proposed transactions','548235'])
 push(para(run(dateText(f.reviewDate||m.date),bold+'<w:u w:val="single"/>'),keep))
 push(para(run(f.name.trim(),bold)+run(f.account.trim()?' ('+f.account.trim()+')':''),keep))
 push(heading('Summary of current performance'))
 push(summary(rows))
 push(para(run(m.preview&&listedPct?'Illustration only. Stock and ETF targets assume equal weights. Confirm the targets before acting.':'Draft for discussion. Prices and amounts are estimates. Any proposed trades require confirmation.',bold+'<w:i/>'+blue),'<w:spacing w:before="120" w:after="160"/>'))
 if(profile.risk||profile.goal||profile.years)push(para(run([profile.risk&&'Your risk profile is '+profile.risk.toLowerCase(),profile.goal&&'Your objective is '+(profile.goal==='Balanced'?'a balance of growth and income':profile.goal.toLowerCase()),profile.years&&'Your investment horizon is '+profile.years+(profile.years==='1'?' year':' years')].filter(Boolean).join('. ')+'.')))
 push(heading('Portfolio and market review'))
 const live=news.filter(n=>!n.h.omitDraft&&n.move!=null&&n.z!=null).sort((a,b)=>Math.abs(b.move!)-Math.abs(a.move!))
 const moves=live.slice(0,3).map(n=>n.h.symbol+' '+percentChange(n.move!*100))
 const count=live.filter(n=>n.status==='Unusual').length
 if(listedPct>0){
   const same=live.every(n=>n.last?.date===live[0].last?.date)
   const window=same&&live.length?' on '+dateText(live[0].last!.date):''
   const observations=live.length?' The largest daily '+(moves.length===1?'move':'moves')+window+(moves.length===1?' was ':' were ')+moves.join(', ')+'. '+(count?count+' of '+live.length+' were outside the usual range.':'Each move was within two standard deviations of its prior 60-day average.'):' No reliable daily comparison was available.'
   push(para(run('Stocks and ETFs account for ')+run(pct(listedPct),bold)+run(' of the portfolio.'+observations)))
 }
 const sources=live.filter(n=>n.result?.article&&n.result?.reason).slice(0,3)
 if(sources.length){
   push(heading('Recent developments to consider'))
   for(const n of sources){
      const a=n.result!.article!
      const check=n.result!.reason!.split('” — ').pop()!
      push(para(run(n.h.symbol+'  ',bold)+link(a.url,a.title)+run(' ('+dateLabel(a.date)+'). '+check),'<w:keepLines/>'))
   }
 }
 if(!listedPct||unknown>0)push(para(run('Equity holdings represent '+pct(equity)+' of the account.'+(unknown?' A further '+pct(unknown)+' remains unclassified. Confirm the underlying assets before assessing overall equity exposure.':''))))
 if(f.comment.trim())push(para(run(f.comment.trim())))
 const active=m.items.filter(x=>(!x.h.omitDraft||x.action==='MANUAL')&&x.action!=='RECEIVE')
 const transactions=active.filter(x=>x.qty>0)
 const unfilled=active.filter(x=>x.action==='HOLD'&&x.target!=null&&x.reason&&!x.reason.startsWith('Inside'))
 let section=0
 function list(title:string,items:Item[]){
   if(!items.length)return
   const num=30+section++
   push(heading('#'+section+' – '+title))
   for(const x of items){
     const manual=x.action==='MANUAL'
     const h=x.h
     let lead=h.holding,description=''
     if(manual)description=h.adviserNote
     else if(x.action==='HOLD'&&!x.qty&&!h.fact)description=x.reason||'Maintain the current position.'
     else if(x.qty){
       const verb=x.action==='SWITCH'?'Switch':x.action==='BUY'?'Buy':'Sell'
       lead+=', '+verb.toLowerCase()+' '+x.qty.toLocaleString('en-SG',{maximumFractionDigits:3})+(/^(ut|unit trust)$/i.test(h.productType)?' units':' shares')+' at '+x.ccy+' '+Number(x.price.toFixed(4))+' (about '+dollars(x.gross)+').'
       const allocation=x.target==null?'':(x.action==='BUY'?'Increase':'Reduce')+' the position from '+pct(x.weight)+' towards the '+pct(x.target)+' target.'
       const basis=x.priceSource==='Close'?'Closing price on '+dateLabel(x.priceDate)+'.':x.priceSource==='Indicative NAV'?'The unit price is indicative. Confirm the final net asset value.':x.priceSource+' on '+dateLabel(x.priceDate)+'.'
       const funding=x.action==='BUY'?(m.settings.reinvest?'Use cash and settled sale proceeds.':'Use available SGD cash.'):x.action==='SWITCH'?x.reason.replace('Confirm switch eligibility and final NAV.','Confirm switch eligibility.'):''
       description=[allocation,funding,basis].filter(Boolean).join(' ')
       if(m.settings.mode==='assisted'&&x.why.includes('Capped at')&&x.action==='SELL')description+=' This reduces concentration in a single investment.'
       if(x.mismatch)description+=' Check the difference between statement and market prices before proceeding.'
       if(x.action==='BUY'&&x.step-x.delta>x.basis*x.lot+0.01)description+=' Available cash or pricing limits the proposed purchase.'
     }else if(h.fact)description=x.action.toLowerCase().replace(/^./,c=>c.toUpperCase())+'. '+h.fact.note
     else description=x.reason||'Check the product details before making changes.'
     if(!manual&&x.qty&&h.fact)description+=' '+h.fact.note
     if(!manual&&x.action==='HOLD'&&x.target!=null&&x.reason){
       if(x.reason.startsWith('Cash or target'))description='Defer the purchase until cash and the allocation gap cover the minimum order and fees.'
       description+=' The position is '+pct(x.weight)+' of the portfolio against a target of '+pct(x.target)+'.'
     }
     if(!manual&&h.fact?.verified&&h.fact.source)description+=' Source: '+h.fact.source.file+'.'
     const article=manual||sources.some(n=>n.i===x.i)?null:news.find(n=>n.i===x.i)?.result
     const citation=article?.article&&article.reason?' '+article.reason.split('” — ').pop()+' ':''
     const body=run(lead+(x.qty||lead.endsWith('.')?' ':'. '),bold)+run(description.trim()+citation)+(citation&&article?.article?link(article.article.url,'News, '+dateLabel(article.article.date)):'')
     push(para(body,'<w:pStyle w:val="ListParagraph"/><w:keepLines/><w:numPr><w:ilvl w:val="0"/><w:numId w:val="'+num+'"/></w:numPr>'))
   }
 }
 list('Fund switches',transactions.filter(x=>x.action==='SWITCH'))
 list('ETF and stock trades',transactions.filter(listed))
 list('Unit trust purchases and redemptions',transactions.filter(x=>!listed(x)&&x.action!=='SWITCH'))
 list('Adviser recommendations',active.filter(x=>x.action==='MANUAL'))
 const checks=active.filter(x=>!x.qty&&x.action!=='MANUAL'&&(x.action!=='HOLD'||x.h.fact||unfilled.includes(x)))
 list('Managed portfolios and regular savings plans',checks.filter(x=>x.h.productType==='DPMS'))
 if(f.rsp.trim()){push(heading('#'+(++section)+' – Regular savings instructions'));push(para(run(f.rsp.trim())))}
 list('Bonds and funds for review',checks.filter(x=>!listed(x)&&x.h.productType!=='DPMS'))
 list('Listed investments for review',checks.filter(listed))
 const holds=active.filter(x=>x.action==='HOLD'&&!checks.includes(x))
 if(holds.length){
   push(heading('#'+(++section)+' – Maintain existing positions'))
   push(para(run('No changes are proposed for '+holds.map(x=>x.h.symbol||x.h.holding).join(', ')+'. '+(holds.some(x=>x.target==null)?'Some holdings have no assigned target.':'These positions are within the selected tolerance.'))))
 }
 if(transactions.length)push(note('Estimated transaction costs total '+dollars(m.fees)+'. Projected cash after settlement is '+dollars(m.endingCash)+'. Confirm the prices and available funds before placing orders.'))
 const gaps=m.items.filter(x=>x.target!=null&&!x.excluded&&m.after>0&&Math.abs((x.h.value+x.delta+x.incoming)/m.after*100-x.target)>Math.max(0.01,+m.settings.band))
 if(gaps.length){
   const largest=gaps.sort((a,b)=>Math.abs((b.h.value+b.delta+b.incoming)/m.after*100-b.target!)-Math.abs((a.h.value+a.delta+a.incoming)/m.after*100-a.target!))[0]
   push(para(run('The proposed trades leave '+gaps.length+(gaps.length===1?' position':' positions')+' outside the selected tolerance. The largest gap is in '+largest.h.holding+', projected at '+pct((largest.h.value+largest.delta+largest.incoming)/m.after*100)+' against a target of '+pct(largest.target!)+'.')))
 }
 if(m.items.some(x=>x.action==='MANUAL'))push(para(run('The projections exclude adviser notes and any instructions entered as free text.')))
 if(m.endingCash+0.01<m.minimumCash)push(note('Projected cash falls short of the cash target by '+dollars(m.minimumCash-m.endingCash)+'. Review funding before proceeding.'))
 push(para(run((transactions.length?'After the proposed changes, the estimated equity allocation would ':'The estimated equity allocation would ')+(Math.abs(projected-equity)<.005?'remain at '+pct(equity):'move from '+pct(equity)+' to '+pct(projected))+'.'+(unknown?' Unclassified investments are excluded from the equity figure.':'')),keep))
 push(para(run('Thank you.')))
 const original=await zip.file('word/document.xml')!.async('string')
 zip.file('word/document.xml',original.replace('{{REPORT}}',()=>parts.join('')))
 zip.file('word/_rels/document.xml.rels',rels)
 return zip.generateAsync({type:'uint8array',compression:'DEFLATE'})
}
