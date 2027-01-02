import {it,expect} from 'vitest'
import {compose} from './Recommendations'
it('keeps incomplete and failed research out of AI text',()=>{
  expect(compose(undefined,'4% weight','Unusual')).toBe('')
  expect(compose({error:'No match'},'4% weight','Unusual')).toBe('')
})
it('attaches the source date and weight, and prioritises unusual moves',()=>{
  const input={article:{title:'Example',date:'2026-12-14',url:'https://example.org',summary:'Test'},reason:'Check demand.',action:'monitor'}
  expect(compose(input,'4% weight','Unusual')).toContain('Investigate price move — 4% weight. Check demand. [News 2026-12-14]')
})
