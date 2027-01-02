import type {Workbook} from 'exceljs'
import {type Profile,emptyProfile,mixes,objectives,type allocate,type Allocation} from './allocation'
import './allocation.css'
const fmt=(n:number)=>n.toFixed(2)+'%'
type Props={profile:Profile,clients:{id:string,name:string,risk:string}[],result:ReturnType<typeof allocate>,pending:number,active:boolean,change:(p:Profile)=>void,enable:()=>void}
export function AllocationPanel({profile:p,clients,result,pending,active,change,enable}:Props){
  const a=result?.data
  const patch=(next:Partial<Profile>)=>change({...p,...next})
  return <section className="card allocation-panel">
    <div className="alloc-header"><div><small>CLIENT STRATEGY</small><h2>AI-assisted target allocation</h2></div>
    <button className="button primary" disabled={!active&&(!a||!!pending||a.blocked)} onClick={enable}>{active?'Return to manual targets':pending?'Researching '+pending+' positions…':'Use targets in column M'}</button></div>
    <p>Confirm the profile for this upload. Existing targets and adviser notes are preserved. Changing the profile recalculates the draft.</p>
    <div className="alloc-fields">
      <label>Profile source<select aria-label="Profile source" value={p.client} onChange={e=>{
        const client=clients.find(c=>c.id===e.target.value)
        const risk=client?.risk==='Balanced'?'Moderate':client?.risk
        change({...emptyProfile,client:client?.id||'',risk:risk&&risk in mixes?risk as Profile['risk']:''})
      }}><option value="">This upload</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name} · {c.risk}</option>)}</select></label>
      <label>Risk profile<select aria-label="Risk profile" value={p.risk} onChange={e=>patch({risk:e.target.value as Profile['risk']})}><option value="">Select risk</option>{Object.keys(mixes).map(x=><option key={x}>{x}</option>)}</select></label>
      <label>Investment objective<select aria-label="Investment objective" value={p.goal} onChange={e=>patch({goal:e.target.value as Profile['goal']})}><option value="">Select objective</option>{objectives.map(x=><option key={x}>{x}</option>)}</select></label>
      {([['years','Horizon (years)'],['stockCap','Stock cap (%)'],['fundCap','ETF / fund cap (%)']] as const).map(([key,title])=><label key={key}>{title}<input type="number" placeholder="Enter" min="0" max="100" step="any" value={p[key]} onChange={e=>patch({[key]:e.target.value})}/></label>)}
    </div>
    <label className="alloc-lock"><input type="checkbox" checked={p.keep} onChange={e=>patch({keep:e.target.checked})}/> Keep imported and manual targets fixed. Uncheck to model fresh weights. Changing this resets allocation overrides.</label>
    <p>These are illustrative planning assumptions. Confirm the client’s capacity for loss, liquidity needs and product suitability. The reserve below also sets a minimum cash amount.</p>
    {result?.errors.map((e,i)=><p role="alert" key={i}>{e}</p>)}
    {a&&<>
      <div className="alloc-grid">{(['Equity','Income','Cash','Other'] as const).map(g=><div key={g}><small>{g==='Other'?'Unclassified':g}</small><b>{fmt(a.current[g])} → {fmt(a.allocated[g])}</b>
        <div className="alloc-meter"><i style={{width:Math.min(100,a.allocated[g])+'%'}}/></div></div>)}</div>
      <p><b>{a.entries.filter(x=>x.signal?.action).length} AI news reviews</b> · {a.entries.filter(x=>x.fixed).length} fixed or overridden · Total including cash 100%. {active?'The trade planner uses these targets.':'Preview only. Apply to replace the illustration in column M.'}</p>
      {a.notes.map(t=><p className="alloc-warn" key={t}>{t}</p>)}
      <details><summary>How the weights were calculated</summary>
      <p>Equity starts at {a.base}% for {p.risk}. The objective adjustment is {a.objectiveShift} percentage points, with a {a.horizonCap}% horizon ceiling. The resulting guideline is {a.equityGoal}% equity and at least {a.minimum.toFixed(2)}% cash. Fixed positions, cash and caps can change the final mix.</p>
      <p>Each asset group is distributed in proportion to the square root of existing weights to reduce concentration. Caps apply per position, not across overlapping funds. Pending or missing news and AI cautions prevent additions to listed positions. Unusual or missing prices freeze them. Unused capacity stays in cash. Fund and managed-portfolio labels do not measure underlying exposures.</p></details>
      <div className="alloc-table"><table><thead><tr><th>Investment</th><th>Current</th><th>Suggested</th><th>Change (pp)</th><th>Reason</th></tr></thead>
      <tbody>{a.entries.map(x=><tr key={x.i}><td>{x.h.holding}</td><td>{fmt(x.current)}</td><td><b>{fmt(x.target)}</b></td><td>{(x.target-x.current).toFixed(2)}</td><td>{x.reason}{x.signal?.date&&<small>{x.signal.date} · {x.signal.title}</small>}</td></tr>)}
      <tr><td>Additional cash</td><td>{fmt(a.current.Cash-a.allocated.Cash+a.cashTarget)}</td><td><b>{fmt(a.cashTarget)}</b></td><td>{(a.allocated.Cash-a.current.Cash).toFixed(2)}</td><td>Cash buffer plus unassigned amounts.</td></tr></tbody></table></div>
    </>}
  </section>
}

export function exportAllocation(book:Workbook,a:Allocation,active:boolean,date:string){
  const sheet=book.addWorksheet('Target allocation',{views:[{state:'frozen',ySplit:1,xSplit:1}]})
  sheet.addRow(['Holding','Group','Current','Suggested','Change (pp)','Basis','Rationale','AI news date','Selected headline'])
  ;[42,16,15,15,15,18,56,17,50].forEach((w,i)=>sheet.getColumn(i+1).width=w)
  sheet.getRow(1).eachCell(c=>{c.font={bold:true,color:{argb:'FFFFFFFF'}};c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF143950'}}})
  for(const x of a.entries){
    const r=sheet.addRow([x.h.holding,x.group,x.current/100,x.target/100,x.target-x.current,x.fixed?x.manual?'Adviser':'Fixed':x.signal?.action?'AI + rules':'Rules',x.reason,x.signal?.date,x.signal?.title])
    r.height=78;r.alignment={wrapText:true,vertical:'middle'}
  }
  sheet.addRow(['Additional cash','Cash',(a.current.Cash-a.allocated.Cash+a.cashTarget)/100,a.cashTarget/100,a.allocated.Cash-a.current.Cash,'Residual','Cash buffer and unassigned weight'])
  const last=a.entries.length+2
  sheet.addRow(['Total','',{formula:'SUM(C2:C'+last+')',result:1},{formula:'SUM(D2:D'+last+')',result:1}]).font={bold:true}
  for(const i of [3,4])sheet.getColumn(i).numFmt='0.00%'
  sheet.getColumn(5).numFmt='0.00'
  const p=a.profile
  for(const text of [
    date+' · '+(active?'Applied to trade plan':'Preview only • not used in trade plan'),
    p.risk+' · '+p.goal+' · '+p.years+' years · Stock cap '+p.stockCap+'% · ETF / fund cap '+p.fundCap+'%',
    'Equity baseline '+a.base+'%, objective adjustment '+a.objectiveShift+' pp, horizon ceiling '+a.horizonCap+'%, minimum cash '+fmt(a.minimum)+'.',
    'Targets use square-root weighting. AI review flags and missing news block additions. Unknown exposures stay fixed. See Research for links.',
    'Illustrative allocation before fees and trading constraints. Check Trade plan for achievable weights. Holdings may overlap.',
    'Suggested mix: '+fmt(a.allocated.Equity)+' equity, '+fmt(a.allocated.Income)+' income, '+fmt(a.allocated.Cash)+' cash, '+fmt(a.allocated.Other)+' unclassified.',
    ...a.notes]){
      const r=sheet.addRow([text]);sheet.mergeCells('A'+r.number+':I'+r.number);r.height=26
  }
}
