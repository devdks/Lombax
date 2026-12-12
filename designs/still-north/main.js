import { createSky, rotation } from './sky.js'
import { lakeSound } from './sound.js'

const find = selector => document.querySelector(selector)
const canvas = find('#sky')
const render = createSky(canvas, find('#polaris'), find('#save'))
const slider = find('#exposure')
const limit = Number(slider.max)
const play = find('#play')
const notes = find('dialog')
const restore = find('#restore')
const triangle = find('#symbol').getAttribute('d')
let frame
let minutes

function position(mark, fraction) {
  const offset = fraction * 2 - 1
  mark.style.setProperty('--x', fraction * 100 + '%')
  mark.style.setProperty('--y', offset ** 2)
  mark.style.setProperty('--angle', offset * -6 + 'deg')
}

function format(value) {
  return Math.floor(value / 60) + 'h ' + String(value % 60).padStart(2, '0') + 'm'
}

const marks = []
for (let time = 0; time <= limit; time += 2) {
  const mark = document.createElement('div')
  mark.className = 'tick'
  position(mark, time / limit)
  if (time % 30 === 0) {
    mark.classList.add('major')
    const label = document.createElement('span')
    label.textContent = time < 60 ? time + 'm' : time / 60 + 'h'
    mark.append(label)
  }
  find('.scale').append(mark)
  marks.push(mark)
}

function update(value) {
  minutes = Math.min(limit, Math.max(0, value))
  const rounded = Math.round(minutes)
  if (slider.valueAsNumber !== rounded) slider.value = rounded
  slider.setAttribute('aria-valuetext', Math.floor(rounded / 60) + ' hours ' + rounded % 60 + ' minutes')
  find('#hours').textContent = Math.floor(rounded / 60)
  find('#minutes').textContent = String(rounded % 60).padStart(2, '0')
  find('#less').disabled = rounded === 0
  find('#more').disabled = rounded === limit
  marks.forEach((mark, i) => mark.classList.toggle('past', i * 2 <= minutes))
  position(find('.needle'), minutes / limit)
  render(minutes)
}

function pause() {
  if (!frame) return
  cancelAnimationFrame(frame)
  frame = null
  if (!Number.isInteger(minutes)) update(Math.round(minutes))
  play.title = 'Play exposure'
  play.setAttribute('aria-label', play.title)
  find('#symbol').setAttribute('d', triangle)
}

function setTime(value) {
  pause()
  update(value)
}

play.onclick = () => {
  if (frame) return pause()
  play.title = 'Pause exposure'
  play.setAttribute('aria-label', play.title)
  find('#symbol').setAttribute('d', 'M6 4h4v16H6zM14 4h4v16h-4z')
  const start = performance.now()
  const initial = minutes >= limit ? 0 : minutes
  function advance(now) {
    update(initial + Math.max(0, now - start) / 120)
    if (minutes >= limit) pause()
    else frame = requestAnimationFrame(advance)
  }
  frame = requestAnimationFrame(advance)
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
slider.onpointerdown = pause
slider.oninput = () => setTime(slider.valueAsNumber)
find('#reset').onclick = () => setTime(0)
find('#less').onclick = () => setTime(slider.valueAsNumber - 5)
find('#more').onclick = () => setTime(slider.valueAsNumber + 5)
find('#notes').onclick = find('#polaris').onclick = () => {
  pause()
  find('#duration').textContent = format(slider.valueAsNumber)
  find('#angle').textContent = rotation(minutes).toFixed(1) + '° of rotation'
  notes.showModal()
}
find('#close').onclick = () => notes.close()
notes.onclick = event => {
  const box = notes.getBoundingClientRect()
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) notes.close()
}
find('#view').onclick = () => {
  restore.hidden = false
  restore.focus({ preventScroll: true })
}
restore.onclick = () => {
  restore.hidden = true
  find('#view').focus({ preventScroll: true })
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !restore.hidden) restore.click()
})
find('#save').onclick = () => {
  pause()
  const link = document.createElement('a')
  link.download = 'still-north-' + Math.round(minutes) + 'min.png'
  link.href = canvas.toDataURL()
  link.click()
}
find('#sound').onclick = async function () {
  const enabled = this.getAttribute('aria-pressed') === 'false'
  await lakeSound(enabled)
  this.setAttribute('aria-pressed', String(enabled))
  this.querySelector('span').textContent = enabled ? 'Sound on' : 'Sound off'
}
update(slider.valueAsNumber)
