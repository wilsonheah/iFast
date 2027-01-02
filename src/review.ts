import {dateLabel} from './dates'
import ExcelJS from 'exceljs'
import type { ImportedHolding } from './main'

const columns = ['Product Name','Product Type','Payment Method','Asset Allocation','Geographical Allocation',
  'Nominal Value/ Quantity','Investment Amount','Portfolio Weight %','Current Value','Unrealised Profit/ Loss Currency',
  'Unrealised Profit/ Loss','Unrealised Profit/ Loss (%)','Recommended Action','Dividend Payment Mode',
  'Dividend Frequency','Coupon/ Dividend Amount Currency','Coupon/ Dividend Amount','% dividends paid out']
const widths = [57,11,12,18,25,15,17,13,18,14,17,15,55,26,14,14,15,13]
const money = '#,##0.00;[Red](#,##0.00);0.00'
const percent = '0.00%;[Red](0.00%);0.00%'
const fill = (rgb:string): ExcelJS.Fill => ({type:'pattern',pattern:'solid',fgColor:{argb:'FF'+rgb}})
export function bucket(h:ImportedHolding, managedGroup:string) {
  if(h.productType==="DPMS" && ["-","Other"].includes(h.assetClass)) return managedGroup
  if (/equity|equities/i.test(h.assetClass) || /^(Stock|ETF)$/i.test(h.productType) && /^(-|Other)$/i.test(h.assetClass)) return 'Equity'
  if (/fixed income|cash|money market|bond/i.test(h.assetClass) || /^bond$/i.test(h.productType)) return 'Income'
  return 'Unclassified'
}

export function makeReview(rows:ImportedHolding[], date:string, cash:number|null, managedGroup='Unclassified') {
  const book = new ExcelJS.Workbook()
  book.calcProperties.fullCalcOnLoad = true
  const tab = book.addWorksheet(dateLabel(date),{views:[{state:'frozen',xSplit:1,ySplit:1}],
    pageSetup:{orientation:'landscape',paperSize:9,fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:1'}})
  const inputs = book.addWorksheet('Review inputs')
  const end=rows.length+1, cashRow=end+1, total=end+4
  const sum=rows.reduce((a,h)=>a+h.value,0)+(cash??0)
  const formula=(addr:string,formula:string,result?:number,format=percent)=>{
    const c=tab.getCell(addr)
    c.value={formula,result}
    c.numFmt=format
  }
  const header=tab.addRow(columns)
  header.height=60
  header.eachCell((c,i)=>{
    tab.getColumn(i).width=widths[i-1]
    c.font={name:'Calibri',bold:true,size:11}
    c.alignment={horizontal:'center',vertical:'middle',wrapText:true}
    c.fill=fill([8,13,18].includes(i)?'FFFF00':'D9D9D9')
  })
  inputs.columns=[{width:57},{width:22},{width:22},{width:36}]
  inputs.addRow(['Product','Allocation group','Portfolio weight','Review inputs • SGD'])
  const groups=['Equity','Income','Unclassified']
  function weight(n:number,v:number) {
    formula('H'+n,`IF(I$${total}=0,"",I${n}/I$${total})`,sum?v/sum:undefined)
  }
  rows.forEach((h,i)=>{
    const n=i+2
    const row=tab.addRow([h.holding,h.productType,h.paymentMethod,h.assetClass,h.geography,
      h.hasQuantity?h.quantity:'-',h.hasCost?h.investmentAmount:null,null,h.value,h.pnlCurrency,
      h.hasPnl?h.unrealisedPnl:null,null,h.adviserNote||null,h.dividendMode,h.dividendFrequency,h.dividendCurrency,
      h.hasDividend?h.dividendAmount:'-',null])
    row.height=Math.max(32,Math.ceil(h.holding.length/47)*17,h.adviserNote.split('\n').reduce((a,x)=>a+Math.max(1,Math.ceil(x.length/46))*17,0))
    weight(n,h.value)
    if(h.hasCost && Math.abs(h.value-h.investmentAmount-h.unrealisedPnl)<0.005)
      formula('K'+n,`ROUND(I${n}-G${n},2)`,h.unrealisedPnl,money)
    formula('L'+n,`IF(OR(G${n}=0,K${n}=""),"",K${n}/G${n})`,h.investmentAmount?h.unrealisedPnl/h.investmentAmount:undefined)
    formula('R'+n,`IF(AND(ISNUMBER(Q${n}),I${n}<>0,P${n}="SGD"),Q${n}/I${n},"")`,h.hasDividend&&h.value&&h.dividendCurrency==='SGD'?h.dividendAmount/h.value:undefined)
    for(let j=1;j<=18;j++){
      const c=row.getCell(j)
      const action=h.highlight==='Action' && j<=13, managed=h.productType==='DPMS' && j<=13
      const income=h.highlight==='Income' && j<=13
      if(action||managed)c.fill=fill(action?'E2EFDA':'F2F2F2')
      c.font={name:'Calibri',size:11,bold:action||income||managed,color:{argb:income||j===13?'FF0070C0':'FF202020'}}
      c.alignment={vertical:'middle',horizontal:[1,13].includes(j)?'left':[6,7,8,9,11,12,17,18].includes(j)?'right':'center',wrapText:true}
      if([7,9,11,17].includes(j))c.numFmt=money
    }
    const input=inputs.addRow([h.holding,bucket(h,managedGroup),{formula:`'${tab.name}'!H${n}`,result:sum?h.value/sum:0}])
    input.getCell(2).dataValidation={type:'list',formulae:['"Equity,Income,Unclassified"']}
    input.getCell(2).fill=fill('FFF2CC')
    input.getCell(3).numFmt=percent
  })
  tab.autoFilter='A1:R'+end
  tab.getCell('A'+cashRow).value='Cash account and Auto-sweep'
  tab.getCell('I'+cashRow).value=cash
  tab.getCell('I'+cashRow).numFmt=money
  tab.getCell('I'+cashRow).fill=fill('FFF2CC')
  tab.getCell('I'+cashRow).note='Enter only cash excluded from Holdings. Blank means holdings only.'
  weight(cashRow,cash??0)
  formula('H'+total,`SUM(H2:H${cashRow})`,sum?1:0)
  formula('I'+total,`SUM(I2:I${cashRow})`,sum,money)
  tab.getCell('J'+total).value='Valuation as of '+date
  tab.getRow(total).font={bold:true}
  const ref="'Review inputs'!"
  groups.forEach((g,i)=>{
    const n=total+[1,2,5][i], amount=rows.filter(h=>bucket(h,managedGroup)===g).reduce((a,h)=>a+h.value,0)+(i===1?cash??0:0)
    tab.getCell('G'+n).value=g+' %'
    formula('H'+n,`SUMIF(${ref}B2:B${end},"${g}",${ref}C2:C${end})`+(i===1?'+H'+cashRow:''),sum?amount/sum:0)
    tab.getRow(n).getCell(7).font={bold:true,color:{argb:['FF69983A','FFFF9900','FF666666'][i]}}
  })
  inputs.getColumn(5).width=20
  const fields=['Net capital contributed','Net equity change from trades','12-month RSP shift to equity','Comparison valuation','Previous return','Previous review date']
  fields.forEach((label,i)=>{
    inputs.getCell('D'+(i+2)).value=label
    const c=inputs.getCell('E'+(i+2))
    c.fill=fill('FFF2CC')
    c.numFmt=i===4?percent:i===5?'dd-mmm-yy':money
  })
  inputs.getRow(1).font={bold:true}
  inputs.getCell('D8').value='Column H includes additional cash.'
  inputs.getCell('D9').value='Yellow cells are editable.'
  inputs.getCell('D10').value='Cash counts as income. RSP and trades assume transfers within the portfolio.'
  inputs.getCell('D11').value='Enter contributions less withdrawals. Leave unknown figures blank.'
  inputs.getCell('D12').value='Dividend % uses SGD payouts divided by current value, without annualisation.'
  inputs.getCell('D13').value='Classify managed portfolios in column B after reviewing their allocation.'
  inputs.getCell('D14').value='Enter previous return as a percentage. Change is shown in percentage points.'
  for(let n=10;n<=14;n++){inputs.mergeCells('D'+n+':E'+n);inputs.getCell('D'+n).alignment={wrapText:true};inputs.getRow(n).height=42}
  const metric=(n:number,label:string,expr:string,format=money)=>{
    tab.getCell('J'+n).value=label
    formula('I'+n,expr,undefined,format)
  }
  metric(total-1,'Comparison valuation',`IF(ISNUMBER(${ref}E5),${ref}E5,"")`)
  metric(total+1,'Net capital contributed',`IF(ISNUMBER(${ref}E2),${ref}E2,"")`)
  metric(total+2,'Absolute profit',`IF(ISNUMBER(I${total+1}),I${total}-I${total+1},"")`)
  metric(total+3,'Absolute profit in %',`IFERROR(I${total+2}/I${total+1},"")`,percent)
  metric(total+6,'Change vs previous return (pp)',`IF(AND(ISNUMBER(I${total+3}),ISNUMBER(${ref}E6)),(I${total+3}-${ref}E6)*100,"")`,'0.00')
  formula('J'+(total+7),`IF(ISNUMBER(${ref}E7),${ref}E7,"")`,undefined,'dd-mmm-yyyy')
  for(const offset of [3,4]){
    const n=total+offset
    tab.mergeCells('F'+n+':G'+n)
    tab.getCell('F'+n).value=offset===3?'Revised Equity %':'Revised Equity % after 12 months of RSP'
    tab.getCell('F'+n).alignment={wrapText:true}
    tab.getRow(n).height=34
    formula('H'+n,`IF(AND(I${total}>0,H${total+5}=0,ISNUMBER(${ref}E${offset}),ISNUMBER(H${offset===3?total+1:n-1})),H${offset===3?total+1:n-1}+${ref}E${offset}/I${total},"")`)
  }
  tab.getCell('G'+(total+14)).value='Stocks + ETFs'
  formula('H'+(total+14),['Stock','ETF'].map(t=>`SUMIF(B2:B${end},"${t}",H2:H${end})`).join('+'),sum?rows.filter(h=>/^(stock|etf)$/i.test(h.productType)).reduce((a,h)=>a+h.value,0)/sum:0)
  return book
}
