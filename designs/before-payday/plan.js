export const days = 14
const dayLength = 86_400_000
const storageKey = 'lombax:before-payday:v1'
const dateFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const rangeFormatter = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const moneyFormatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', trailingZeroDisplay: 'stripIfInteger' })

export const dateAt = (start, offset) => new Date(Date.parse(start) + offset * dayLength)
export const isoAt = (start, offset) => dateAt(start, offset).toISOString().slice(0, 10)
export const offsetOf = (start, date) => (Date.parse(date) - Date.parse(start)) / dayLength
export const dateLabel = (start, offset) => dateFormatter.format(dateAt(start, offset))
export const dateRange = start => rangeFormatter.formatRange(dateAt(start, 0), dateAt(start, days - 1))
export const money = cents => moneyFormatter.format((cents || 0) / 100).replace('-', '−')

export function example() {
  const today = new Date()
  const start = new Date(today.getTime() - today.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  const items = [
    ['Rent', 2, 35000, 'bill'],
    ['Groceries', 4, 7000, 'bill'],
    ['Internet bill', 5, 6800, 'bill'],
    ['Paycheck', 7, 68000, 'deposit'],
    ['Electricity', 9, 9500, 'bill'],
    ['Transit pass', 11, 3000, 'bill'],
    ['Freelance deposit', 12, 16000, 'deposit'],
  ].map(([label, day, cents, kind], id) => ({ id: String(id), label, day, cents, kind }))
  return { start, opening: 44500, items, example: true }
}

export function savedPlan() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (saved && /^\d{4}-\d{2}-\d{2}$/.test(saved.start) && Number.isFinite(Date.parse(saved.start)) &&
      Number.isSafeInteger(saved.opening) && Array.isArray(saved.items) && saved.items.every(item =>
        typeof item?.id === 'string' && typeof item.label === 'string' && Number.isInteger(item.day) &&
        item.day >= 0 && item.day < days && Number.isSafeInteger(item.cents) && item.cents > 0 &&
        ['bill', 'deposit'].includes(item.kind))) return saved
  } catch {
    // The sample also works in browsers that block local storage.
  }
  return example()
}

export function storePlan(plan) {
  try {
    localStorage.setItem(storageKey, JSON.stringify(plan))
  } catch {
    // Keep using the plan in memory when the browser blocks storage.
  }
}

export function scheduledItems(plan, trial) {
  return plan.items
    .map(item => item.id === trial?.id ? { ...item, day: trial.day } : item)
    .sort((a, b) => a.day - b.day || Number(a.kind === 'deposit') - Number(b.kind === 'deposit'))
}

export function forecast(plan, trial) {
  const schedule = scheduledItems(plan, trial)
  let balance = plan.opening
  let lowest = { cents: balance, day: 0 }
  const events = []
  const closing = []
  const shortDays = []
  let cursor = 0

  for (let day = 0; day < days; day += 1) {
    let short = balance < 0
    const dailyItems = []
    while (schedule[cursor]?.day === day) {
      dailyItems.push(schedule[cursor])
      cursor += 1
    }
    dailyItems.forEach((item, index) => {
      balance += item.kind === 'bill' ? -item.cents : item.cents
      const x = day + (index + 1) / (dailyItems.length + 1)
      events.push({ ...item, x, balance })
      if (balance < lowest.cents) lowest = { cents: balance, day }
      if (balance < 0) short = true
    })
    closing.push(balance)
    if (short) shortDays.push(day)
  }
  return { opening: plan.opening, events, lowest, closing, shortDays }
}
