import {it,expect} from 'vitest'
import {baseline,compare,notices,latestReviews,type SavedReview} from './history'
const row=(value:number,quantity=10,holding='Fund')=>({value,quantity,holding,hasQuantity:true,productType:'UT',paymentMethod:'Cash'})
function record(id:number,date:string,total=100,ref='A'){
 return {id,date,total,ref,name:'Test',portfolio:{holdings:[row(total)],profile:{fundCap:'80'}},actions:[]} as unknown as SavedReview
}
const a=record(1,'2025-01-01'),b=record(2,a.date),c=record(3,'2025-02-01',90)
it('isolates clients, dates and revisions',()=>{
 const all=[a,c,record(4,'2025-01-15',100,'B'),b]
 expect(baseline(all,'A',c.date)).toEqual(b)
 expect(latestReviews(all,a.date)).toEqual([b])
})
it('groups lots and distinguishes quantity changes and removals',()=>{
 const diff=compare(a,[row(30,3),row(50,5),row(20,2,'Other')] as typeof a.portfolio.holdings,100)
 expect(diff.find(x=>x.name==='Fund')).toMatchObject({change:-20,qty:-2,drift:-20})
 expect(compare(a,[],100)[0].status).toBe('No longer listed')
})
it('flags declines with unchanged quantity only and tracks overdue reviews',()=>{
 const titles=()=>notices([a,c],{},'2025-06-01').map(n=>n.title)
 expect(titles()).toEqual(expect.arrayContaining(['Review due','Above position cap','Lower position value','Balance down 10% or more']))
 c.portfolio.holdings[0].quantity=9
 expect(titles()).not.toContain('Lower position value')
})
