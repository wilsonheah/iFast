import {it,expect} from 'vitest'
import {allocate,emptyProfile} from './allocation'
import {plan,initialSettings} from './planner'
import type {ImportedHolding} from './main'
const profile={...emptyProfile,risk:'Moderate',goal:'Balanced',years:'10',fundCap:'80'} as const
const row=(value:number,type='UT',assetClass='Equity',target='')=>({value,quantity:100,holding:'Example',productType:type,assetClass,paymentMethod:'Cash',trade:{target}} as ImportedHolding)
const rows=[row(400),row(500,'UT','Fixed income')]
it('requires a profile and changes the mix with horizon, risk and objective',()=>{
 const run=(p:Parameters<typeof allocate>[2])=>allocate(rows,100,p,'0','Unclassified',{})?.data
 expect(run(emptyProfile)).toBeUndefined()
 expect(run(profile)?.allocated.Equity).toBe(50)
 expect(run({...profile,risk:'Growth'})?.allocated.Equity).toBe(70)
 expect(run({...profile,years:'2'})?.allocated.Equity).toBe(20)
 expect(run({...profile,goal:'Income'})?.allocated.Equity).toBe(40)
})
it('constrains additions when AI raises a concern or has no relevant data',()=>{
 const run=(action?:string,status='Within range')=>allocate([row(20,'Stock'),...rows],80,profile,'0','Unclassified',{0:{action,status}})?.data!
 expect(run('monitor').entries[0].target).toBe(5)
 expect(run('verifyDevelopment').entries[0].target).toBe(2)
 expect(run().entries[0].target).toBe(2)
 expect(run('monitor','Unusual').entries[0].fixed).toBe(true)
})
it('preserves overrides and unclassified assets and balances to 100%',()=>{
 const m=allocate([row(120,'DPMS','-'),row(180,'Stock','Equity','4.5'),...rows],100,profile,'0','Unclassified',{})!.data!
 expect(m.entries[0].target).toBeCloseTo(120/13)
 expect(m.entries[1].target).toBe(4.5)
 expect(m.entries.reduce((n,x)=>n+x.target,m.cashTarget)).toBeCloseTo(100,8)
})
it('does not spend the cash buffer even when sale proceeds are available',()=>{
 const m=plan([row(500,'UT','Equity','90')],500,{...initialSettings,mode:'assisted',reinvest:true},{},{},'2026-12-14',300)
 expect(m.endingCash).toBe(300)
})
it('respects reserve and warns about incompatible fixed targets',()=>{
 expect(allocate(rows,100,profile,'110','Unclassified',{})!.errors.length).toBe(1)
 expect(allocate([row(900,'UT','Equity','96')],100,profile,'0','Unclassified',{})!.data?.blocked).toBe(true)
})
it('rounds the asset split to whole basis points without exceeding caps',()=>{
 const data=allocate([row(212),row(101),row(92),row(90,'UT','Fixed income'),row(115,'UT','Fixed income')],390,profile,'0','Unclassified',{})!.data!
 expect(data.allocated.Equity).toBeCloseTo(50,8)
 expect(data.allocated.Income).toBeCloseTo(35,8)
 expect(data.cashTarget).toBeCloseTo(15,8)
})
it('allows modelling a fresh allocation without losing a supplied target',()=>{
 const input=row(400,'UT','Equity','7')
 const d=allocate([input,row(500,'UT','Fixed income')],100,{...profile,keep:false},'0','Unclassified',{})!.data!
 expect(d.entries[0].target).toBe(50)
 expect(input.trade?.target).toBe('7')
})
