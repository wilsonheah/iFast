import {expect,it} from 'vitest'
import {plan,initialSettings} from './planner'
import type {ImportedHolding} from './main'
const date='2026-12-14',s={...initialSettings,mode:'targets' as const}
const q={currency:'SGD',close:10,date,status:'Within range',research:''}
function row(name:string,target:string,extra={}){
 return {holding:name,quantity:100,value:1000,productType:'Stock',symbol:name,paymentMethod:'Cash',trade:{target,lot:'1'},...extra} as ImportedHolding
}
it('sizes an overweight sale and caps funds available to competing buys',()=>{
 const m=plan([row('A','10'),row('B','45'),row('C','45')],100,s,{0:q,1:q,2:q},{},date)
 expect(m.items.map(x=>x.qty)).toEqual([69,10,0])
 expect(m.endingCash).toBe(690)
 expect(m.after).toBe(3100)
})
it('uses limits, fees, reserve and lots',()=>{
 const m=plan([row('A','100',{trade:{target:'100',limit:'11',lot:'10'}})],500,{...s,fee:'1',reserve:'100'},{0:q},{},date)
 expect(m.items[0].qty).toBe(30)
 expect(m.endingCash).toBe(166.7)
})
it('pairs a switch without double spending proceeds',()=>{
 const m=plan([row('A','0',{productType:'UT',trade:{target:'0',destination:'2'}}),row('B','',{productType:'UT'}),row('C','60')],0,s,{2:q},{},date)
 expect(m.items.map(x=>x.action)).toEqual(['SWITCH','RECEIVE','HOLD'])
 expect(m.items[1].incoming).toBe(1000)
 expect(m.after).toBe(3000)
 expect(m.endingCash).toBe(0)
})
it('does not trade on an unusual move or missing FX, or override a note',()=>{
 const m=plan([row('A','0'),row('B','0'),row('C','0',{adviserNote:'Stay'})],0,s,{0:{...q,status:'Unusual'},1:{...q,currency:'USD'},2:q},{},date)
 expect(m.items.map(x=>x.action)).toEqual(['REVIEW','HOLD','MANUAL'])
 expect(m.items[2].text).toBe('Stay')
})
it('converts foreign prices and protects against invalid allocations',()=>{
 const m=plan([row('A','50')],0,s,{0:{...q,close:8,currency:'USD'}},{USD:{rate:1.25,date}},date)
 expect(m.items[0].qty).toBe(50)
 expect(m.items[0].gross).toBe(500)
 expect(plan([row('A','60'),row('B','60')],0,s,{0:q,1:q},{},date).problems).toHaveLength(1)
})
it('automatically pairs fund targets without modifying imported instructions',()=>{
 const a=row('Source','0',{productType:'UT'}),b=row('Destination','100',{productType:'UT'})
 const m=plan([a,b],0,s,{},{},date)
 expect(m.items.map(x=>x.action)).toEqual(['SWITCH','RECEIVE'])
 expect(a.trade?.destination).toBeUndefined()
 expect(m.endingCash).toBe(0)
})
it('leaves an odd lot and respects a zero target even inside tolerance',()=>{
 const m=plan([row('Small','0',{trade:{target:'0',lot:'30'}})],999999,s,{0:q},{},date)
 expect(m.items[0].qty).toBe(90)
 expect(m.items[0].text).toContain('odd-lot')
})
