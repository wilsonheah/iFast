import {it,expect} from 'vitest'
import JSZip from 'jszip'
import {blankReport,buildReport,validateReport} from './wordReview'
import {plan,initialSettings} from './planner'
import {emptyProfile} from './allocation'
import type {ImportedHolding} from './main'
const model=plan([{holding:'Sample & Co',quantity:50,value:500,assetClass:'Equity',productType:'UT',paymentMethod:'Cash',adviserNote:'Review <growth> & income',trade:{target:'50'}} as ImportedHolding],500,{...initialSettings,mode:'targets'},{},{},'2026-12-14')
it('generates a private editable review with no original client history',async()=>{
 const create=async(name:string)=>{
 const zip=await JSZip.loadAsync(await buildReport({model,profile:emptyProfile,managed:'Unclassified',news:[],fields:{...blankReport,name}}))
 expect(Object.keys(zip.files).some(k=>k.includes('media'))).toBe(false)
 return zip.file('word/document.xml')!.async('string')
 }
 const first=await create('Test A')
 expect(first).toContain('<w:tbl>')
 expect(first).toContain('Review &lt;growth&gt; &amp; income')
 expect(first).not.toContain('SpaceX')
 expect(first).not.toContain('Previous valuation')
 expect(await create('Test B')).not.toContain('Test A')
})
it('requires a complete previous review and refuses inconsistent dates',()=>{
 const f={...blankReport,name:'Sample',previousDate:'2026-08-10'}
 expect(validateReport(f,model.date)).toBeTruthy()
 expect(validateReport({...f,previousValue:'200,000.25'},model.date)).toBe('')
 expect(validateReport({...f,previousValue:'200',reviewDate:'2026-12-01'},model.date)).toBeTruthy()
})
