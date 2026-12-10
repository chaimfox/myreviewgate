import { describe, it, expect } from 'vitest'
import { upcomingHolidays } from '../lib/holidays.js'

describe('Israeli holidays', () => {
  it('finds Pesach 2027 with the right dates and suggestions', () => {
    const h = upcomingHolidays(180, new Date('2027-04-01T12:00:00'))
    const at = d => h.find(x => x.date === d)
    expect(at('2027-04-21')).toMatchObject({ name: 'ערב פסח', suggest: 'short' })
    expect(at('2027-04-22')).toMatchObject({ suggest: 'closed', kind: 'chag' })
    expect(at('2027-04-23')).toMatchObject({ suggest: 'regular', kind: 'cholhamoed' })
    expect(at('2027-04-27')).toMatchObject({ name: 'ערב שביעי של פסח', suggest: 'short' })
    expect(at('2027-04-28')).toMatchObject({ suggest: 'closed' })
    expect(h.some(x => /חנוכה|ט״ו בשבט/.test(x.name))).toBe(false)
  })

  it('finds Yom Kippur 2027 closed and its eve short', () => {
    const h = upcomingHolidays(60, new Date('2027-09-15T12:00:00'))
    expect(h.find(x => x.date === '2027-10-11')).toMatchObject({ suggest: 'closed' })
    expect(h.find(x => x.date === '2027-10-10')).toMatchObject({ suggest: 'short' })
  })
})
