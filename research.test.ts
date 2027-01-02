import {expect,it} from 'vitest'
import {matches,evidence} from './research.js'
it('requires a matching issuer in the news headline',()=>{
 expect(matches('O39.SI','OCBC','Sembcorp buys power plant')).toBe(false)
 expect(matches('O39.SI','OCBC','OCBC Bank (O39) - Moomoo')).toBe(false)
 expect(matches("O39.SI","OCBC","Keppel and UOL top picks: OCBC - The Business Times")).toBe(false)
 expect(matches("O39.SI","OCBC","Wish everyone at OCBC a great year")).toBe(false)
 expect(matches('D05.SI','DBS','DBS Group valuation')).toBe(true)
 expect(matches('MSFT','Microsoft','Mag 7 stocks rally')).toBe(false)
})
it('drops a model topic without corresponding news evidence',()=>{
 const step=evidence('cost',{title:'DBS Group valuation',summary:'DBS shares',date:'',url:''})
 expect(step).not.toContain('input costs')
 expect(step).toContain('earnings')
})
