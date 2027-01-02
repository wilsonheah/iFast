import {expect,it} from 'vitest'
import {makeReview} from './review'
import type {ImportedHolding} from './main'

const holding = {holding:'Sample', productType:'Stock',assetClass:'Equity',quantity:10,hasQuantity:true,
  hasCost:true,investmentAmount:80,value:100,pnlCurrency:'SGD',hasPnl:true,unrealisedPnl:20,hasDividend:true,
  dividendAmount:5,dividendCurrency:'SGD',adviserNote:'',highlight:''} as ImportedHolding

it('uses dynamic totals and references when holdings change',()=>{
  const sheet=makeReview([holding,{...holding,productType:'DPMS',assetClass:'-'}],'2026-12-14',50).worksheets[0]
  expect(sheet.name).toBe('14Dec26')
  expect(sheet.getCell('I7').result).toBe(250)
  expect(sheet.getCell('H2').formula).toContain('I$7')
  expect(sheet.getCell('H2').result).toBe(.4)
  expect(sheet.getCell('H4').result).toBe(.2)
  expect(sheet.getCell('H12').result).toBe(.4)
  expect(sheet.getCell('L2').result).toBe(.25)
  expect(sheet.getCell('R2').result).toBe(.05)
  for(const cell of ['H1','M1','R1']) expect(sheet.getCell(cell).fill).toMatchObject({fgColor:{argb:'FFFFFF00'}})
})
it('keeps a foreign distribution separate and supports an explicit managed allocation',()=>{
  const sheet=makeReview([{...holding,dividendCurrency:'USD',productType:'DPMS',assetClass:'-'}],'2027-01-03',null,'Equity').worksheets[0]
  expect(sheet.getCell('R2').result).toBeUndefined()
  expect(sheet.getCell('H7').result).toBe(1)
  expect(sheet.getCell('M2').value).toBeNull()
})
