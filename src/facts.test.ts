import {it,expect} from 'vitest'
import {evaluate,extract,match,linkFact,check} from './facts'
import type {ImportedHolding} from './main'
import {emptyProfile} from './allocation'
import {plan,initialSettings} from './planner'
const h={holding:'Sample Trust SGD',productType:'UT',assetClass:'Equity',quantity:50,value:500,paymentMethod:'Cash',trade:{target:'80'}} as ImportedHolding
const f={...extract('Sample.pdf',['Sample Trust SGD\nAs of 30 November 2026\nManagement fee 1.2% per year.'],'1'),index:0,focus:'checkTerms'}
it('matches actual text, date and page',()=>{
 expect(f.asOf).toBe('2026-11-30')
 expect(f.passages[0].page).toBe(1)
 expect(linkFact(f,[h]).i).toBe(0)
 expect(check(f,'2026-12-14','')).toBe('')
 expect(check(f,'2026-11-01','')).toContain('after')
 expect(check(f,'2027-05-01','')).toContain('old')
})
it('does not apply mismatched funds, currencies or issues',()=>{
 expect(match(f,{...h,holding:'Sample Trust USD'}).issue).toContain('Currency')
 expect(match({...f,identifiers:['XX1234567890']},{...h,isin:'XY1234567890'}).issue).toContain('ISIN')
 expect(match({...f,title:'Dimensional Core UT SGD'},{...h,holding:'Dimensional Core ETF USD'}).issue).toContain('ETF')
 expect(linkFact(f,[h,h]).i).toBe(-1)
})
it('retains adviser notes and prevents conflicting fund orders',()=>{
 const fact=evaluate([f],[h],'2026-12-14',emptyProfile,1000)[0]
 const run=(note:string)=>plan([{...h,adviserNote:note,fact}],500,{...initialSettings,mode:'targets'},{},{},'2026-12-14').items[0]
 expect(run('').text).toContain('Management fee')
 expect(run('').qty).toBe(0)
 expect(run('Keep my note').text).toBe('Keep my note')
})
it('selects newest eligible edition and does not read later evidence',()=>{
 const next={...f,asOf:'2026-12-31',id:'new'}
 expect(evaluate([next,f],[h],'2026-12-14',emptyProfile,500)[0]?.source?.id).toBe('1')
 expect(evaluate([next,f],[h],'2027-01-02',emptyProfile,500)[0]?.source?.id).toBe('new')
})
it('skips risk scale legends and distinguishes product risk from credit ratings',()=>{
 const a=extract('A.pdf',['Risk rating: high risk. Annual volatility 20%.','RISK RATING METHODOLOGY\nCredit rating AAA'], 'a')
 expect(a.passages.map(x=>x.topic)).toEqual(['Risk'])
})
it('flags high-equity mandates for a short horizon',()=>{
 const sheet={...extract('A.pdf',['Auto-MATE Portfolio Aggressive\nAs of 30 November 2026\nThe target is 90% into equities and 10% into fixed income.'],'a'),index:0,focus:'monitor'}
 const result=evaluate([sheet],[{...h,holding:'Auto-MATE Portfolio IGP (Aggressive)',productType:'DPMS'}],'2026-12-12',{...emptyProfile,goal:'Income',risk:'Moderate',years:'2'},5000)[0]
 expect(result?.action).toBe('REVIEW MANDATE')
 expect(result?.note).toContain('Equity-heavy')
 expect(result?.block).toBe(true)
})
