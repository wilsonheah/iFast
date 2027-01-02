export function dateLabel(date:string) {
  const [year,month,day] = date.split('-')
  return day+('JanFebMarAprMayJunJulAugSepOctNovDec'.slice((+month-1)*3,+month*3))+year.slice(-2)
}
