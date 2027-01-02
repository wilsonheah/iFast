import {it,expect} from 'vitest'
import {analyse,symbolFor} from './market'
function series(move:number){
 const bars=Array.from({length:62},(_,i)=>{const close=i===61?100*(1+move):i%2?101:100;return {date:new Date(Date.UTC(2026,0,1+i)).toISOString().slice(0,10),close,adj:close}})
 return {name:'Test',currency:'USD',bars}
}
it('compares only the previous 60 returns with the new move',()=>{
 const a=analyse(series(.001),'2026-03-03'), b=analyse(series(-.12),'2026-03-03')
 expect(a.status).toBe('Within range')
 expect(b.status).toBe('Unusual')
 expect(b.sd).toBe(a.sd)
 expect(analyse(series(.2),'2026-03-03').status).toBe('Unusual')
})
it('respects cutoff dates, missing quotes and flat data',()=>{
 const h=series(.04)
 expect(analyse(h,'2026-03-02').status).toBe('Insufficient history')
 expect(analyse(h,'2026-03-15').status).toBe('Stale quote')
 h.bars[4].adj=0
 expect(analyse(h,'2026-03-03').status).toBe('History gap')
 h.bars.forEach(b=>b.adj=100)
 expect(analyse(h,'2026-03-03').status).toBe('Flat history')
})
it('normalises listing codes',()=>{
 expect(['O39','3067','AAPL','USD',''].map(x=>symbolFor(x))).toEqual(['O39.SI','3067.HK','AAPL','',''])
})
