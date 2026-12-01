import { biomes } from './biomes.js'
import { sampleDay, observeDay, secondsPerHour } from './day.js'
import { makeRelief } from './relief.js'
import { makeProfile } from './profile.js'
import { nextSwellStage } from './bellows.js'
import { nextPassStage } from './needlewake.js'
import { describeClearing, nextVesperStage, passageHours } from './vesper.js'

const $ = (id) => document.getElementById(id)
const choose = $('biome'),
  slider = $('progress'),
  inspect = $('inspect'),
  play = $('play'),
  note = $('note'),
  pin = $('pin')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const states = new Map()
const defaultModel = document.querySelector('#note .model').textContent
let id
let hours = 4
let season = 0.64
let preview = null
let cut = false
let playing = !reduced.matches
let lighting = null
let frame = 0
let last = 0
let time = 0
let reactionTime = 0
let dirty = true
let state
let canvas = $('land')
let lastPin = ''
function pinAt(x, y, text) {
  const key = [Math.round(x), Math.round(y), text, canvas.clientWidth].join('/')
  if (key === lastPin) return
  lastPin = key
  pin.hidden = !text
  pin.style.left = x + 'px'
  pin.style.top = y + 'px'
  if (pin.lastElementChild.textContent !== text)
    pin.lastElementChild.textContent = text
  const overflow = x + pin.lastElementChild.offsetWidth + 6 - canvas.clientWidth
  pin.style.setProperty('--pin-offset', -Math.max(0, overflow) + 'px')
}
let relief
try {
  relief = makeRelief(canvas, pinAt)
} catch {
  const fresh = canvas.cloneNode(false)
  canvas.replaceWith(fresh)
  canvas = fresh
  relief = makeProfile(canvas, pinAt)
  $('left').hidden = $('right').hidden = true
}

function describe() {
  const bio = biomes[id]
  if (id === 'vesper') {
    const scene = describeClearing(state.passage, cut)
    if (canvas.getAttribute('aria-description') !== scene)
      canvas.setAttribute('aria-description', scene)
  }
  const [phase, report] =
    preview === null || id === 'jungle' || id === 'reef'
      ? observeDay(id, state, cut)
      : bio.status(preview, cut)
  if ($('phase').textContent !== phase) $('phase').textContent = phase
  if ($('report').textContent !== report) $('report').textContent = report
  const minutes = Math.floor(state.hour * 12) * 5
  const clock = [Math.floor(minutes / 60), minutes % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
  const label =
    (id === 'vesper'
      ? 'Watch ' + (state.passage.lap + 1)
      : id === 'needlewake'
        ? 'Orbit ' + (state.pass.lap + 1)
        : preview === null
          ? 'Day ' + (1 + Math.floor(hours / 24)) + ' · ' + clock
          : 'Manual preview') + (playing ? '' : ' · Paused')
  if ($('clock').textContent !== label) $('clock').textContent = label
  const value = Math.round(
    100 *
      (id === 'jungle'
        ? (preview ?? Math.min(1, Math.max(0, state.showerAge / 5)))
        : state.progress),
  )
  if (slider.style.getPropertyValue('--value') !== value + '%') {
    slider.value = value
    slider.style.setProperty('--value', value + '%')
    slider.setAttribute('aria-valuetext', value + ' percent')
  }
}

function apply() {
  state = sampleDay(id, hours, preview, season, lighting)
  inspect.setAttribute('aria-pressed', String(cut))
  $('lens').textContent = cut ? 'Back to surface' : biomes[id].inspect
  play.setAttribute(
    'aria-label',
    (playing ? 'Pause' : 'Resume') +
      (id === 'vesper'
        ? ' watch'
        : id === 'needlewake'
          ? ' orbit'
          : ' daily cycle'),
  )
  play.firstElementChild.textContent = playing ? 'Ⅱ' : '▶'
  dirty = true
  wake()
}

function wake() {
  if (!frame && !document.hidden) frame = requestAnimationFrame(tick)
}

function tick(stamp) {
  frame = 0
  const dt = last ? Math.min(0.12, (stamp - last) / 1000) : 0
  last = stamp
  if (playing && !note.open) {
    hours += dt / secondsPerHour
    state = sampleDay(id, hours, preview, season, lighting)
  }
  if (playing && !reduced.matches && !note.open) time += dt
  if (reactionTime > 0) {
    reactionTime -= dt
    if (reactionTime <= 0) $('reaction').textContent = ''
  }
  if (dirty || playing || reactionTime > 0 || relief.settling) {
    const dark = lighting ?? state.dark
    document.body.classList.toggle('night', dark > 0.58)
    relief.light(dark)
    relief.set(state.progress, cut, state)
    relief.draw(time, dt, reduced.matches)
    describe()
    dirty = false
  }
  if (playing || reactionTime > 0 || relief.settling) wake()
}
function select(key, writeHash) {
  if (!Object.hasOwn(biomes, key)) key = 'namib'
  if (id) states.set(id, { hours, preview, season, cut })
  id = key
  canvas.removeAttribute('aria-description')
  const bio = biomes[id]
  time = 0
  last = 0
  choose.value = id
  document.body.dataset.biome = id
  if (writeHash) history.replaceState(null, '', '#' + id)
  const css = document.documentElement.style
  for (const name of ['sky', 'ink', 'earth', 'accent'])
    css.setProperty('--' + name, bio[name])
  document.querySelector('meta[name=theme-color]').content = '#211f26'
  $('site-title').replaceChildren(
    bio.title[0] + ' ',
    Object.assign(document.createElement('em'), { textContent: bio.title[1] }),
  )
  for (const key of ['region', 'intro', 'action', 'from', 'to'])
    $(key).textContent = bio[key]
  $('note-title').textContent = bio.region
  $('note-text').textContent = bio.note
  document.querySelector('#note .model').textContent = bio.model ?? defaultModel
  $('source').hidden = !bio.source
  if (bio.source) $('source').href = bio.source
  $('step-swell').hidden = !['bellows', 'needlewake', 'vesper'].includes(id)
  $('step-label').textContent =
    id === 'vesper'
      ? 'Next moment'
      : id === 'needlewake'
        ? 'Next orbital stage'
        : 'Next swell stage'
  canvas.setAttribute(
    'aria-label',
    id === 'vesper'
      ? 'Touch the clearing, or press Enter to touch a crown'
      : id === 'needlewake'
        ? 'Touch the basin, or press Enter to disturb the sand or a feeding siftcup'
        : id === 'bellows'
          ? 'Tap the coast, or press Enter to disturb a vent'
          : 'Disturb the landscape',
  )
  document.title = bio.title.join(' ') + ' · Weatherfold'
  const saved = states.get(id)
  relief.choose(id)
  hours = saved?.hours ?? bio.start ?? 4
  season =
    saved?.season ??
    (id === 'needlewake' ? 0.08 : id === 'bellows' ? 0.15 : 0.64)
  preview = playing ? null : (saved?.preview ?? null)
  cut = saved?.cut ?? false
  reactionTime = 0
  $('reaction').textContent = ''
  apply()
}
choose.addEventListener('change', () => select(choose.value, true))
$('night').addEventListener('click', () => {
  lighting = lighting === null ? 1 : lighting === 1 ? 0 : null
  const button = $('night')
  button.setAttribute('aria-pressed', String(lighting === 1))
  button.lastChild.textContent =
    lighting === 1
      ? ' Day view'
      : lighting === 0
        ? ' Follow clock'
        : ' Night view'
  apply()
})
for (const [control, amount] of [
  ['left', -1],
  ['right', 1],
]) {
  $(control).addEventListener('click', () => {
    relief.turn(amount)
    dirty = true
    wake()
  })
}
window.addEventListener('hashchange', () =>
  select(location.hash.slice(1), false),
)
slider.addEventListener('input', () => {
  const value = Number(slider.value) / 100
  if (id === 'vesper') {
    playing = false
    hours = (state.passage.lap + Math.min(value, 0.99999)) * passageHours
  } else if (id === 'tundra' || id === 'bellows' || id === 'needlewake')
    season = value
  else {
    preview = value
    playing = false
  }
  apply()
})
inspect.addEventListener('click', () => {
  cut = !cut
  apply()
})
$('step-swell').addEventListener('click', () => {
  playing = false
  hours =
    id === 'vesper'
      ? nextVesperStage(hours)
      : id === 'needlewake'
        ? nextPassStage(hours)
        : nextSwellStage(hours)
  apply()
})
play.addEventListener('click', () => {
  playing = !playing
  if (playing) preview = null
  last = 0
  apply()
})

function disturb(x, y) {
  const effect = relief.disturb(x, y, reduced.matches)
  if (!effect) return
  $('reaction').textContent = effect
  reactionTime = 3.8
  dirty = true
  wake()
}
let touchStart
canvas.addEventListener('pointerdown', (event) => {
  if (event.isPrimary && event.button === 0)
    touchStart = { x: event.clientX, y: event.clientY }
})
canvas.addEventListener('pointercancel', () => {
  touchStart = undefined
})
canvas.addEventListener('pointerup', (event) => {
  if (!event.isPrimary || !touchStart) return
  const distance = Math.hypot(
    event.clientX - touchStart.x,
    event.clientY - touchStart.y,
  )
  touchStart = undefined
  if (distance > 9) return
  const bounds = canvas.getBoundingClientRect()
  disturb(
    (event.clientX - bounds.left) / bounds.width,
    (event.clientY - bounds.top) / bounds.height,
  )
})
canvas.addEventListener('keydown', (event) => {
  if (!['Enter', ' '].includes(event.key)) return
  event.preventDefault()
  if (!event.repeat) disturb()
})
$('fieldnote').addEventListener('click', () => note.showModal())
note.addEventListener('click', (event) => {
  if (
    event.target === note &&
    (event.offsetX < 0 ||
      event.offsetY < 0 ||
      event.offsetX > note.clientWidth ||
      event.offsetY > note.clientHeight)
  )
    note.close()
})
reduced.addEventListener('change', () => {
  if (reduced.matches) playing = false
  apply()
})
document.addEventListener('visibilitychange', () => {
  last = 0
  if (document.hidden) {
    cancelAnimationFrame(frame)
    frame = 0
  } else wake()
})
select(location.hash.slice(1), false)
choose.disabled = false
new ResizeObserver(() => {
  relief.resize()
  dirty = true
  wake()
}).observe(canvas)
