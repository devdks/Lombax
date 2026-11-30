import { biomes } from './biomes.js'
import { clamp } from './transect.js'
import { makeRelief } from './relief.js'
import { makeProfile } from './profile.js'

const $ = (id) => document.getElementById(id)
const choose = $('biome'),
  slider = $('progress'),
  inspect = $('inspect'),
  play = $('play'),
  note = $('note'),
  pin = $('pin')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const states = new Map()
let id,
  p = 0,
  cut = false,
  playing = false,
  frame = 0,
  last = 0,
  time = 0,
  dirty = true
let night = false
let canvas = $('land')
let lastPin = ''
function pinAt(x, y, text) {
  const key = [Math.round(x), Math.round(y), text, canvas.clientWidth].join('/')
  if (key === lastPin) return
  lastPin = key
  pin.hidden = !text
  pin.setAttribute(
    'aria-label',
    cut ? 'Return to the surface at ' + text : 'Inspect ' + text,
  )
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
  const bio = biomes[id],
    [phase, report] = bio.status(p, cut)
  if ($('phase').textContent !== phase) $('phase').textContent = phase
  if ($('report').textContent !== report) $('report').textContent = report
  canvas.setAttribute('aria-label', bio.region + '. ' + phase + '. ' + report)
  const value = Math.round(100 * p)
  slider.value = value
  slider.style.setProperty('--value', value + '%')
  slider.setAttribute('aria-valuetext', value + ' percent. ' + phase)
  inspect.setAttribute('aria-pressed', String(cut))
  $('lens').textContent = cut ? 'Back to surface' : bio.inspect
  const passage = {
    namib: 'fog pass',
    mangrove: 'flood tide',
    tundra: 'summer thaw',
  }[id]
  play.setAttribute(
    'aria-label',
    (playing
      ? 'Pause'
      : p >= 1
        ? reduced.matches
          ? 'Reset'
          : 'Replay'
        : reduced.matches
          ? 'Complete'
          : 'Play') +
      ' ' +
      passage,
  )
  play.firstElementChild.textContent = playing ? 'Ⅱ' : p >= 1 ? '↺' : '▶'
}
function apply(value, section = cut) {
  p = clamp(value)
  cut = section
  relief.set(p, cut)
  describe()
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
  if (!reduced.matches) time += dt
  if (playing) {
    p = clamp(p + dt / 10)
    if (p >= 1) playing = false
    relief.set(p, cut)
    describe()
    dirty = true
  }
  const ambient = !reduced.matches && (id !== 'tundra' || p > 0.17)
  if (dirty || ambient) {
    relief.draw(time)
    dirty = false
  }
  if (playing || ambient) wake()
}
function select(key, writeHash) {
  if (!Object.hasOwn(biomes, key)) key = 'namib'
  if (id) states.set(id, { p, cut })
  id = key
  const bio = biomes[id]
  playing = false
  time = 0
  last = 0
  choose.value = id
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
  $('source').href = bio.source
  document.title = bio.title.join(' ') + ' · Weatherfold'
  const saved = states.get(id)
  relief.choose(id)
  apply(saved?.p ?? 0, saved?.cut ?? false)
}
choose.addEventListener('change', () => select(choose.value, true))
$('night').addEventListener('click', () => {
  night = !night
  document.body.classList.toggle('night', night)
  $('night').setAttribute('aria-pressed', String(night))
  relief.light(night)
  dirty = true
  wake()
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
  playing = false
  apply(Number(slider.value) / 100)
})
inspect.addEventListener('click', () => apply(p, !cut))
pin.addEventListener('click', () => apply(p, !cut))
play.addEventListener('click', () => {
  if (reduced.matches) {
    playing = false
    apply(p >= 1 ? 0 : 1)
    return
  }
  if (p >= 1) p = 0
  playing = !playing
  last = 0
  apply(p)
})
let drag
canvas.addEventListener('pointerdown', (event) => {
  if (!event.isPrimary || event.button !== 0) return
  drag = { x: event.clientX, p }
  canvas.setPointerCapture(event.pointerId)
})
canvas.addEventListener('pointermove', (event) => {
  if (!drag || !canvas.hasPointerCapture(event.pointerId)) return
  playing = false
  apply(drag.p + (event.clientX - drag.x) / (canvas.clientWidth * 0.65))
})
canvas.addEventListener('lostpointercapture', () => {
  drag = undefined
})
$('fieldnote').addEventListener('click', () => {
  playing = false
  describe()
  note.showModal()
})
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
  if (reduced.matches && playing) {
    playing = false
    apply(1)
  } else apply(p)
})
document.addEventListener('visibilitychange', () => {
  last = 0
  if (document.hidden) {
    cancelAnimationFrame(frame)
    frame = 0
  } else wake()
})
select(location.hash.slice(1), false)
new ResizeObserver(() => {
  relief.resize()
  dirty = true
  wake()
}).observe(canvas)
