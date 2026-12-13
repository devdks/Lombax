import '@fontsource/barlow-condensed/latin-800.css'
import { mountComets } from './comet.js'
import { drawCore } from './terrain.js'
import { seats } from './behind-the-pillar/room.js'
import { drawStage } from './behind-the-pillar/stage.js'

const coverSeat = seats.find(seat => seat.name === 'B2')

function previewArt(plate) {
  const image = plate.querySelector('img')
  if (image) return image.src

  const width = 640
  const height = 360
  const art = plate.querySelector('canvas') || document.createElement('canvas')
  art.width = width
  art.height = height
  const ctx = art.getContext('2d')
  const paragraph = plate.querySelector('.paragraph-preview')

  if (plate.querySelector('[data-stage]')) {
    drawStage(ctx, width, height, coverSeat, 1.8)
  } else if (paragraph) {
    ctx.fillStyle = '#73251e'
    ctx.fillRect(0, 0, width, height)
    ctx.font = '36px Georgia, serif'
    ctx.textAlign = 'center'
    ctx.fillStyle = '#f4dbce'
    const marked = paragraph.querySelector('span')
    const lead = marked.previousSibling.textContent
    const firstLine = lead + marked.textContent + marked.nextSibling.textContent
    ctx.fillText(firstLine, width / 2, 164)
    ctx.fillText(paragraph.lastChild.textContent, width / 2, 209)
    const start = (width - ctx.measureText(firstLine).width) / 2 + ctx.measureText(lead).width
    const end = start + ctx.measureText(marked.textContent).width
    ctx.beginPath()
    ctx.moveTo(start, 175)
    for (let x = start; x <= end; x++) {
      const y = 175 + Math.sin(x / 3) * 2
      ctx.lineTo(x, y)
    }
    ctx.strokeStyle = '#f4b38e'
    ctx.lineWidth = 2
    ctx.stroke()
  } else {
    drawCore(art, null, width, height)
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#1d3292'
    ctx.fillRect(0, 0, width, height)
  }
  return art.toDataURL('image/webp', .85)
}

const root = document.documentElement
const nav = document.querySelector('nav')
const buttons = [...nav.querySelectorAll('button')]
const directory = document.querySelector('.directory')
const filter = document.querySelector('.filter')
const input = filter.querySelector('input')
const plates = [...directory.querySelectorAll('.plate')]
const projects = plates.map(plate => ({
  href: plate.href,
  number: plate.querySelector('.number').textContent,
  title: plate.querySelector('h2').textContent,
  kind: plate.querySelector('small').textContent,
  image: previewArt(plate),
}))

const comets = mountComets(projects)
document.querySelector('[data-total]').textContent = projects.length
document.querySelector('.shuffle').addEventListener('click', () => {
  location.assign(projects[Math.floor(Math.random() * projects.length)].href)
})

function search() {
  const words = input.value.toLowerCase().trim().split(/\s+/)
  let count = 0
  plates.forEach((plate, index) => {
    const { number, title, kind } = projects[index]
    const haystack = [number, title, kind].join(' ').toLowerCase()
    plate.hidden = root.dataset.view === 'plates' && !words.every(word => haystack.includes(word))
    if (!plate.hidden) count++
  })
  filter.querySelector('output').textContent = count + (count === 1 ? ' project' : ' projects')
  directory.querySelector('.empty').hidden = count > 0
}

input.addEventListener('input', search)
directory.querySelector('.empty button').addEventListener('click', () => {
  input.value = ''
  search()
  input.focus()
})

const colors = { '3d': '#070a0d', '2d': '#ffdf37', plates: '#f5f3ed' }
function showView() {
  const urlMode = new URLSearchParams(location.search).get('view')
  let mode = urlMode || history.state?.mode
  try { mode ||= sessionStorage.getItem('lombax-vault-dimensions') } catch {}
  if (!Object.hasOwn(colors, mode)) mode = '3d'
  if (mode !== 'plates') {
    try { sessionStorage.setItem('lombax-vault-dimensions', mode) } catch {}
  }
  history.replaceState({ ...history.state, mode }, '')
  root.dataset.view = mode
  document.querySelector('meta[name=theme-color]').content = colors[mode]
  buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.mode === mode))
  directory.hidden = mode === '3d'
  filter.hidden = mode !== 'plates'
  search()
  comets.show(mode === '3d')
}

buttons.forEach(button => button.addEventListener('click', () => {
  const mode = button.dataset.mode
  if (root.dataset.view === mode) return
  const url = new URL(location.href)
  url.searchParams.set('view', mode)
  url.hash = ''
  history.pushState({ mode, orbit: history.state.orbit }, '', url)
  showView()
  window.scrollTo(0, 0)
}))

// Entries link back to the vault root. Restore the directory or orbit the visitor left.
window.addEventListener('pagehide', () => {
  const view = { ...history.state, scroll: window.scrollY, query: input.value }
  try { sessionStorage.setItem('lombax-vault-return', JSON.stringify(view)) } catch {}
})

const returning = !location.search && projects.some(p => document.referrer.startsWith(p.href))
if (returning && !history.state) {
  let saved
  try { saved = JSON.parse(sessionStorage.getItem('lombax-vault-return')) } catch {}
  if (saved) {
    history.replaceState(saved, '')
    input.value = saved.query
  }
}
window.addEventListener('popstate', showView)
nav.hidden = false
showView()
if (returning && history.state.scroll) window.scrollTo(0, history.state.scroll)
