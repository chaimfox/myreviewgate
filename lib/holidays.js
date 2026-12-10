import { HebrewCalendar } from '@hebcal/core'

// Israeli holidays that change business hours, with a suggested setting: closed, short day, or listed only.
const RULES = [
  [/^(Pesach I|Pesach VII|Shavuot|Rosh Hashana( \d+| II)|Yom Kippur|Sukkot I|Shmini Atzeret)$/, 'chag', 'closed'],
  [/^Erev (Pesach|Shavuot|Rosh Hashana|Yom Kippur|Sukkot)$/, 'erev', 'short'],
  [/^Sukkot VII \(Hoshana Raba\)$|^Pesach VI \(CH''M\)$/, 'erev', 'short'],
  [/\(CH''M\)$/, 'cholhamoed', 'regular'],
  [/^(Yom HaZikaron|Yom HaAtzma'ut|Yom HaShoah|Tish'a B'Av|Purim|Shushan Purim)$/, 'national', 'regular'],
]
const NAMES = { "Pesach VI (CH''M)": 'ערב שביעי של פסח', 'Sukkot VII (Hoshana Raba)': 'הושענא רבה (ערב שמחת תורה)', 'Shmini Atzeret': 'שמחת תורה' }
const strip = s => s.replace(/[֑-ׇ]/g, '')

export const SHORT_DAY = { open: '08:00', close: '14:00' }

// The coming holidays in Israel → [{ date: 'YYYY-MM-DD', name, kind, suggest: 'closed' | 'short' | 'regular' }].
export function upcomingHolidays(days = 180, from = new Date()) {
  const end = new Date(from.getTime() + days * 86_400_000)
  const events = HebrewCalendar.calendar({ start: from, end, il: true, noRoshChodesh: true, noSpecialShabbat: true, noMinorFast: true })
  const out = []
  for (const ev of events) {
    const desc = ev.getDesc()
    const rule = RULES.find(([re]) => re.test(desc))
    if (!rule) continue
    const g = ev.getDate().greg()
    const date = `${g.getFullYear()}-${String(g.getMonth() + 1).padStart(2, '0')}-${String(g.getDate()).padStart(2, '0')}`
    if (out.some(h => h.date === date)) continue
    out.push({ date, name: NAMES[desc] ?? strip(ev.render('he')), kind: rule[1], suggest: rule[2] })
  }
  return out
}
