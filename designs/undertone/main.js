import { ocean } from './ocean.js'

const get = (id) => document.getElementById(id)
const canvas = document.querySelector('canvas')
const species = ['Velaria', 'Sola', 'Nerine']
const colors = ['#92eeff', '#ffdb91', '#8bffde']
const preference = matchMedia('(prefers-reduced-motion: reduce)')
let paused = preference.matches
let view
try {
  view = ocean(canvas)
} catch (error) {
  console.warn('Undertone is running without WebGL', error)
  document.querySelector('.fallback').hidden = false
  get('guide').hidden = true
  get('motion').hidden = true
}

// Short overlapping envelopes let the last chord ring out as the next one arrives.
const scales = [
  [50, 57, 62, 64, 69, 73, 76, 81],
  [45, 52, 57, 60, 64, 67, 72, 76],
  [41, 48, 55, 60, 64, 67, 69, 72],
]
let sound,
  master,
  limiter,
  note = 0,
  lastSound = -Infinity
function ring(frequency, start, gain) {
  for (const [ratio, volume] of [
    [1, 0.107],
    [2.003, 0.022],
    [3.99, 0.007],
  ]) {
    const oscillator = sound.createOscillator()
    const envelope = sound.createGain()
    oscillator.frequency.value = frequency * ratio
    envelope.gain.setValueAtTime(0, start)
    envelope.gain.linearRampToValueAtTime(volume * gain, start + 0.046)
    envelope.gain.exponentialRampToValueAtTime(0.00001, start + 4.8 / Math.sqrt(ratio))
    oscillator.connect(envelope).connect(master)
    oscillator.start(start)
    oscillator.stop(start + 5)
  }
}
function chord() {
  if (!master || sound.currentTime - lastSound < 0.12) return
  const now = (lastSound = sound.currentTime)
  const scale = scales[current]
  const root = [0, 2, 1, 3, 2, 0, 1, 2][note++ % 8]
  for (const [i, step] of [0, 2, 3, 4].entries()) {
    const start = now + 0.086 * i
    const frequency = 440 * 2 ** ((scale[root + step] - 69) / 12)
    ring(frequency, start, 1 / (1 + i * 0.36))
  }
}
get('audio').onclick = async () => {
  const button = get('audio')
  if (master) {
    master.gain.setTargetAtTime(0, sound.currentTime, 0.025)
    master = null
  } else {
    if (!sound) {
      sound = new AudioContext()
      limiter = sound.createDynamicsCompressor()
      limiter.connect(sound.destination)
    }
    await sound.resume()
    master = sound.createGain()
    master.connect(limiter)
    pulse()
  }
  button.setAttribute('aria-pressed', String(!!master))
  button.querySelector('span').textContent = master ? 'Sound on' : 'Sound off'
  get('guide').firstChild.textContent = master ? 'Drag to play ' : 'Drag to turn '
}

let current = 0,
  yaw = 0,
  pitch = 0,
  time = 0,
  frame,
  last
let waves = [-10, -10, -10]
let pluck = [0, 0]
function turn(delta) {
  // The rib facing the camera passes the picking point once per angular division.
  const ribs = [16, 12, 24][current]
  const division = (Math.PI * 2) / ribs
  const angle = yaw + 0.08 * time
  const rib = Math.round((angle + delta) / division)
  yaw += delta
  if (!master || rib === Math.round(angle / division) || sound.currentTime - lastSound < 0.055) return
  lastSound = sound.currentTime
  const pitchIndex = ((rib % 8) + 8) % 8
  ring(440 * 2 ** ((scales[current][pitchIndex] - 69) / 12), lastSound, 0.84)
  pluck = [rib / ribs + 0.25, 1]
}
function draw(now) {
  frame = null
  const dt = last ? Math.min((now - last) / 1000, 0.065) : 0
  last = now
  if (!paused) time += dt
  if (!preference.matches) waves = waves.map((w) => (w < 0 || w > 4 ? -10 : w + 1.24 * dt))
  pluck[1] = Math.max(0, pluck[1] - dt * 2.7)
  const beat = Math.max(...waves.map((w) => Math.exp(-((w - 0.39) ** 2) * 14)))
  view?.draw(time, yaw, pitch, waves, preference.matches ? 0 : beat, pluck)
  if (view && (!paused || pluck[1] || (!preference.matches && waves.some((w) => w >= 0))))
    frame = requestAnimationFrame(draw)
}
function update() {
  if (!frame) {
    last = 0
    frame = requestAnimationFrame(draw)
  }
}
function setPaused(value) {
  paused = value
  get('motion').setAttribute('aria-label', paused ? 'Resume motion' : 'Pause motion')
  get('motion')
    .querySelector('path')
    .setAttribute('d', paused ? 'M5 3l11 7-11 7z' : 'M6 3v14m8-14v14')
  update()
}
preference.onchange = () => {
  waves.fill(-10)
  setPaused(preference.matches)
}
get('motion').onclick = () => setPaused(!paused)
const dial = get('pulse').querySelector('svg')
for (let i = 0; i < 112; i++) {
  const r = 57 + Math.cos((i * Math.PI) / 14) * 5 + Math.sin((i * Math.PI) / 7) * 2
  dial.insertAdjacentHTML(
    'beforeend',
    `<path transform="rotate(${(i * 360) / 112})" d="M0 43V${r + (i % 4 ? 0 : 5)}" opacity="${i % 4 ? 0.62 : 1}"/>`,
  )
}
function pulse() {
  chord()
  if (!preference.matches) {
    waves = [0, waves[0], waves[1]]
    dial.animate(
      [
        { transform: 'scale(.88)', opacity: 0.5 },
        { transform: 'scale(1.11)', opacity: 1, offset: 0.35 },
        { transform: 'scale(1)' },
      ],
      { duration: 790, easing: 'ease-out' },
    )
  } else {
    waves = [0.47, 1.1, 1.85]
    clearTimeout(pulse.timer)
    pulse.timer = setTimeout(() => {
      waves.fill(-10)
      update()
    }, 400)
  }
  update()
}
get('pulse').onclick = pulse
function select(index) {
  pluck[1] = 0
  current = (index + species.length) % species.length
  note = 0
  pitch = yaw = 0
  document.querySelector('h2').textContent = species[current]
  get('number').textContent = '0' + (current + 1)
  document.body.style.setProperty('--ice', colors[current])
  view?.select(current)
  waves.fill(-10)
  update()
}
function change(step) {
  select(current + step)
  if (!preference.matches) canvas.animate([{ opacity: 0.42 }, { opacity: 1 }], { duration: 510 })
  pulse()
}
get('prev').onclick = () => change(-1)
get('next').onclick = () => change(1)
window.addEventListener('keydown', (event) => {
  if (event.altKey || event.metaKey || event.ctrlKey) return
  if (event.key === ' ' && !event.target.closest('button,a')) {
    event.preventDefault()
    if (!event.repeat) pulse()
  }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    turn(((event.key === 'ArrowLeft' ? -1 : 1) * Math.PI * 2) / [16, 12, 24][current])
    update()
  }
  if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
    event.preventDefault()
    tilt(event.key === 'ArrowUp' ? -0.09 : 0.09)
    update()
  }
})
function tilt(delta) {
  pitch = Math.max(-1.06, Math.min(1.52, pitch + delta))
}
let drag
canvas.onpointerdown = (e) => {
  if (drag || e.button !== 0) return
  canvas.setPointerCapture(e.pointerId)
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, distance: 0 }
}
canvas.onpointermove = (e) => {
  if (e.pointerId !== drag?.id) return
  const x = e.clientX - drag.x,
    y = e.clientY - drag.y
  drag.distance += Math.hypot(x, y)
  drag.x = e.clientX
  drag.y = e.clientY
  turn((x * 5) / canvas.clientWidth)
  tilt((y * 3) / canvas.clientHeight)
  update()
}
canvas.onpointerup = (e) => {
  if (e.pointerId === drag?.id && drag.distance < 8) pulse()
}
canvas.onlostpointercapture = () => {
  drag = null
}
new ResizeObserver(() => {
  view?.resize()
  update()
}).observe(canvas)
select(0)
setPaused(paused)
