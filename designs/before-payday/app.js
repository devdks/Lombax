import { dateLabel, dateRange, days, example, forecast, isoAt, money, offsetOf, savedPlan, scheduledItems, storePlan } from './plan.js'
import { drawChart } from './chart.js'

const byId = id => document.getElementById(id)
const chart = byId('chart')
const billPicker = byId('bill')
const earlier = byId('earlier')
const later = byId('later')
const suggestion = byId('suggestion')
const resetTrial = byId('reset-trial')
const dialog = byId('plan-dialog')
const form = byId('plan-form')
const startField = form.elements.start
const itemsEditor = byId('editor-items')
const addItem = byId('add-item')

let plan = savedPlan()
let selected = null
let trialDay = null
let original
let trial
let draftStart
let draftExample

const selectedBill = () => plan.items.find(item => item.id === selected)
const rangeDate = day => dateLabel(plan.start, day)

function laterDepositDate(bill) {
  const deposit = scheduledItems(plan).find(item => item.kind === 'deposit' && item.day >= bill.day)
  return deposit && deposit.day < days - 1 ? deposit.day + 1 : null
}

function renderReading() {
  const current = trial ?? original
  const { lowest, shortDays } = current
  const hasShortfall = lowest.cents < 0
  let heading = hasShortfall ? `${money(-lowest.cents)} short` : 'No shortfall'
  let detail = hasShortfall
    ? `Lowest ${rangeDate(lowest.day)} · ${shortDays.length} ${shortDays.length === 1 ? 'day' : 'days'} below $0`
    : `${money(lowest.cents)} at the lowest point on ${rangeDate(lowest.day)}`

  if (trial && !hasShortfall && original.lowest.cents < 0) {
    heading = 'Shortfall avoided'
    detail = `Lowest balance rises from ${money(original.lowest.cents)} to ${money(lowest.cents)}`
  } else if (trial && hasShortfall) {
    detail = `Lowest ${rangeDate(lowest.day)} · ${money(original.lowest.cents)} as planned`
  }
  byId('reading').dataset.state = hasShortfall ? 'short' : 'clear'
  byId('reading-title').textContent = heading
  byId('reading-detail').textContent = detail
  chart.setAttribute('aria-label', `Projected balance after each transaction. ${heading}. ${detail}. See Daily balances for a table.`)
}

function renderDaily() {
  const rows = original.closing.map((balance, day) => {
    const row = document.createElement('tr')
    const date = document.createElement('th')
    date.scope = 'row'
    date.textContent = rangeDate(day)
    row.append(date)
    for (const cents of trial ? [balance, trial.closing[day]] : [balance]) {
      const cell = row.insertCell()
      cell.textContent = money(cents)
      cell.toggleAttribute('data-short', cents < 0)
    }
    return row
  })
  byId('trial-column').hidden = !trial
  byId('balances').replaceChildren(...rows)
}

function paint() {
  if (original) drawChart(chart, plan.start, original, trial)
}

function updateComparison() {
  const bill = selectedBill()
  const move = bill && trialDay !== bill.day ? { id: selected, day: trialDay } : null
  trial = move ? forecast(plan, move) : null
  byId('trial-key').hidden = !trial
  byId('rehearsal-controls').hidden = !bill
  byId('rehearsal-subtitle').textContent = bill
    ? `${trial ? 'Originally scheduled for' : 'Scheduled for'} ${rangeDate(bill.day)}`
    : 'Add a payment in Edit plan to try another date.'

  if (bill) {
    byId('trial-date').value = rangeDate(trialDay)
    earlier.setAttribute('aria-disabled', String(trialDay === 0))
    later.setAttribute('aria-disabled', String(trialDay === days - 1))
    const target = laterDepositDate(bill)
    suggestion.hidden = target === null || target === trialDay
    resetTrial.hidden = !trial
  }
  renderReading()
  renderDaily()
  paint()
}

function renderPlan() {
  original = forecast(plan)
  byId('period').textContent = dateRange(plan.start)
  byId('plan-label').textContent = plan.example ? 'Example plan' : 'Your plan'
  byId('opening-balance').textContent = money(plan.opening)
  const schedule = scheduledItems(plan)
  const bills = schedule.filter(item => item.kind === 'bill')
  selected = bills.find(item => item.id === selected)?.id ?? bills.find(item => item.label === 'Internet bill')?.id ?? bills[0]?.id ?? null
  trialDay = selectedBill()?.day ?? null
  billPicker.replaceChildren(...bills.map(bill => new Option(`${bill.label} · ${money(bill.cents)}`, bill.id)))
  billPicker.value = selected ?? ''

  byId('activity').replaceChildren(...schedule.map(item => {
    const row = document.createElement('li')
    const date = document.createElement('time')
    date.dateTime = isoAt(plan.start, item.day)
    date.textContent = rangeDate(item.day)
    const label = document.createElement('span')
    label.textContent = item.label
    const amount = document.createElement('strong')
    amount.textContent = item.kind === 'deposit' ? `+${money(item.cents)}` : money(-item.cents)
    amount.toggleAttribute('data-deposit', item.kind === 'deposit')
    row.append(date, label, amount)
    return row
  }))
  updateComparison()
}

billPicker.addEventListener('change', () => {
  selected = billPicker.value
  trialDay = selectedBill().day
  updateComparison()
})

function stepDate(direction) {
  const next = trialDay + direction
  if (next < 0 || next >= days) return
  trialDay = next
  updateComparison()
}

earlier.addEventListener('click', () => stepDate(-1))
later.addEventListener('click', () => stepDate(1))
suggestion.addEventListener('click', () => {
  trialDay = laterDepositDate(selectedBill())
  updateComparison()
  resetTrial.focus()
})
resetTrial.addEventListener('click', () => {
  trialDay = selectedBill().day
  updateComparison()
  if (suggestion.hidden) later.focus()
  else suggestion.focus()
})

byId('daily-link').addEventListener('click', event => {
  event.preventDefault()
  const daily = byId('daily')
  daily.open = true
  daily.querySelector('summary').focus({ preventScroll: true })
  daily.scrollIntoView({ block: 'nearest' })
})

function setDateBounds(field, start) {
  field.min = start
  field.max = isoAt(start, days - 1)
}

function editorRow(item) {
  const row = byId('item-template').content.firstElementChild.cloneNode(true)
  row.dataset.id = item.id
  row.querySelector('legend').textContent = item.label || 'New transaction'
  const label = row.querySelector('[name="label"]')
  label.value = item.label
  label.addEventListener('input', () => label.setCustomValidity(''))
  row.querySelector('[name="kind"]').value = item.kind
  row.querySelector('[name="amount"]').value = item.cents ? item.cents / 100 : ''
  const date = row.querySelector('[name="date"]')
  setDateBounds(date, draftStart)
  date.value = isoAt(draftStart, item.day)
  const remove = row.querySelector('.remove-item')
  remove.setAttribute('aria-label', item.label ? `Remove ${item.label}` : 'Remove new transaction')
  remove.addEventListener('click', () => {
    const next = row.nextElementSibling ?? row.previousElementSibling
    row.remove()
    const focusTarget = next?.querySelector('[name="label"]') ?? addItem
    focusTarget.focus()
  })
  return row
}

function loadDraft(source) {
  draftStart = source.start
  draftExample = source.example ? source : null
  startField.value = draftStart
  form.elements.opening.value = source.opening / 100
  itemsEditor.replaceChildren(...source.items.map(editorRow))
}

byId('edit-plan').addEventListener('click', () => {
  loadDraft(plan)
  dialog.showModal()
  startField.focus()
})
byId('close-plan').addEventListener('click', () => dialog.close())
byId('load-example').addEventListener('click', () => {
  loadDraft(example())
  startField.focus()
})

function shiftDraftDates() {
  if (!startField.validity.valid || startField.value === draftStart) return
  const start = startField.value
  for (const date of itemsEditor.querySelectorAll('[name="date"]')) {
    const offset = offsetOf(draftStart, date.value)
    setDateBounds(date, start)
    if (Number.isInteger(offset) && offset >= 0 && offset < days) date.value = isoAt(start, offset)
  }
  draftStart = start
}

startField.addEventListener('change', shiftDraftDates)
addItem.addEventListener('click', () => {
  shiftDraftDates()
  const row = editorRow({ id: crypto.randomUUID(), label: '', kind: 'bill', day: 0, cents: 0 })
  itemsEditor.append(row)
  row.querySelector('[name="label"]').focus()
})

form.addEventListener('submit', event => {
  event.preventDefault()
  shiftDraftDates()
  for (const field of itemsEditor.querySelectorAll('[name="label"]')) {
    if (!field.value.trim()) field.setCustomValidity('Enter a transaction description.')
  }
  if (!form.reportValidity()) return

  const items = [...itemsEditor.children].map(row => ({
    id: row.dataset.id,
    label: row.querySelector('[name="label"]').value.trim(),
    day: offsetOf(draftStart, row.querySelector('[name="date"]').value),
    cents: Math.round(row.querySelector('[name="amount"]').valueAsNumber * 100),
    kind: row.querySelector('[name="kind"]').value,
  }))
  const opening = Math.round(form.elements.opening.valueAsNumber * 100)
  const isExample = draftExample?.start === draftStart && draftExample.opening === opening &&
    JSON.stringify(draftExample.items) === JSON.stringify(items)
  plan = { start: draftStart, opening, items, example: isExample }
  storePlan(plan)
  renderPlan()
  dialog.close()
})

renderPlan()
new ResizeObserver(paint).observe(chart)
