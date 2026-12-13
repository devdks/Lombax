import { createDust } from './comet-dust.js'

// Centroids and diameters on the flight chart. Keep the lower right clear for the horizon.
const paths = [
  { wide: [54, 30, 138], narrow: [27, 40, 84], color: '#52d3ff', depth: 55, heading: -.62 },
  { wide: [81, 24, 102], narrow: [74, 36, 68], color: '#ffb54d', depth: -60, heading: -.76 },
  { wide: [73, 52, 123], narrow: [72, 63, 81], color: '#b198ff', depth: 25, heading: -.51 },
  { wide: [48, 66, 104], narrow: [24, 67, 69], color: '#ff7a56', depth: -20, heading: -.86 },
]
const pad = n => String(n).padStart(2, '0')

export function mountComets(entries) {
  const sky = document.querySelector('.sky')
  const group = sky.querySelector('.group')
  const spaceCanvas = sky.querySelector('.space')
  const preview = sky.querySelector('.preview')
  const motion = sky.querySelector('.motion')
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const narrow = matchMedia('(max-width: 760px), (max-aspect-ratio: 9/10)')
  const dust = createDust(sky.querySelector('.dust'), sky.querySelector('.plasma'))

  // Balance the last few orbits so that no project has to travel alone.
  const orbitCount = Math.ceil(entries.length / paths.length)
  const projects = entries.map((entry, index) => {
    const orbit = Math.floor(index * orbitCount / entries.length)
    const slot = index - Math.ceil(orbit * entries.length / orbitCount)
    const count = Math.ceil((orbit + 1) * entries.length / orbitCount) - (index - slot)
    const path = count === 3 && slot === 2
      ? { ...paths[slot], wide: [63, 57, 122], narrow: [47, 65, 92] }
      : paths[slot]
    const anchor = document.createElement('a')
    anchor.href = entry.href
    anchor.className = 'comet'
    anchor.style.setProperty('--tint', path.color)
    anchor.innerHTML = '<span><small></small><strong></strong></span>'
    anchor.querySelector('small').textContent = 'NO. ' + entry.number
    anchor.querySelector('strong').textContent = entry.title
    anchor.setAttribute('aria-label', entry.title + ', ' + entry.kind)
    group.append(anchor)
    return { ...entry, ...path, anchor, index, slot, orbit, reveal: 0 }
  })

  let active = null, space, spacePromise, frame, last
  let paused = reduced.matches
  let orbit = 0
  let time = 0
  let width = 0
  let height = 0
  let pointerX = 0, pointerY = 0, lookX = 0, lookY = 0
  let flight = null

  function invalidate() {
    if (!sky.hidden && !document.hidden && !frame) frame = requestAnimationFrame(render)
  }

  function select(project) {
    active = project
    preview.hidden = !project || narrow.matches
    sky.classList.toggle('inspecting', !preview.hidden)
    if (!preview.hidden) {
      preview.querySelector('img').src = project.image
      preview.querySelector('.eyebrow').textContent = project.kind
      preview.querySelector('strong').textContent = project.title
    }
    invalidate()
  }

  projects.forEach(project => {
    const { anchor } = project
    anchor.addEventListener('pointerenter', event => {
      if ((!flight || performance.now() - flight.start > 480) && event.pointerType === 'mouse') select(project)
    })
    anchor.addEventListener('pointerleave', () => {
      if (active === project && !anchor.matches(':focus-visible')) select(null)
    })
    anchor.addEventListener('focus', () => {
      if (anchor.matches(':focus-visible')) select(project)
    })
    anchor.addEventListener('blur', () => {
      if (active === project) select(null)
    })
  })

  const steps = Array.from({ length: orbitCount }, (_, index) => {
    const step = document.createElement('button')
    const names = projects.filter(p => p.orbit === index).map(p => p.title).join(', ')
    step.title = names
    step.setAttribute('aria-label', 'Orbit ' + (index + 1) + ', ' + names)
    step.addEventListener('click', () => travel(index))
    sky.querySelector('.steps').append(step)
    return step
  })

  function travel(next, animate = true) {
    const destination = (next + orbitCount) % orbitCount
    if (animate && destination === orbit) return
    const focusComet = group.contains(document.activeElement)
    select(null)
    flight = animate && !paused ? { from: orbit, start: performance.now(), direction: Math.sign(next - orbit) } : null
    orbit = destination
    history.replaceState({ ...history.state, orbit }, '')
    projects.forEach(project => {
      project.anchor.inert = project.orbit !== orbit
      project.anchor.hidden = project.orbit !== orbit && project.orbit !== flight?.from
    })
    steps.forEach((step, index) => step.setAttribute('aria-pressed', index === orbit))
    sky.querySelector('.readout').textContent = 'Orbit ' + pad(orbit + 1) + ' / ' + pad(orbitCount)
    if (focusComet) projects.find(p => p.orbit === orbit).anchor.focus({ preventScroll: true })
    invalidate()
  }

  sky.querySelector('.prev').addEventListener('click', () => travel(orbit - 1))
  sky.querySelector('.next').addEventListener('click', () => travel(orbit + 1))
  document.addEventListener('keydown', event => {
    if (sky.hidden || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key === 'Escape') select(null)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    if (!event.repeat) travel(orbit + (event.key === 'ArrowLeft' ? -1 : 1))
  })

  // Treat a trackpad flick and its momentum as one turn.
  let wheelTime = 0, wheelDistance = 0, turned = false
  window.addEventListener('wheel', event => {
    if (sky.hidden || event.ctrlKey || sky.offsetHeight > innerHeight + 1) return
    if (event.timeStamp - wheelTime > 170) {
      wheelDistance = 0
      turned = false
    }
    wheelTime = event.timeStamp
    wheelDistance += event.deltaY * (event.deltaMode ? 30 : 1)
    if (!turned && Math.abs(wheelDistance) >= 30) {
      turned = true
      travel(orbit + Math.sign(wheelDistance))
    }
  }, { passive: true })

  let touch
  sky.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 ? event.touches[0] : null
  }, { passive: true })
  sky.addEventListener('touchend', event => {
    if (!touch) return
    const end = event.changedTouches[0]
    const dx = touch.clientX - end.clientX
    const dy = touch.clientY - end.clientY
    if (Math.abs(dx) > Math.max(50, Math.abs(dy))) travel(orbit + Math.sign(dx))
    touch = null
  })

  window.addEventListener('pointermove', event => {
    if (sky.hidden || event.pointerType !== 'mouse') return
    pointerX = event.clientX / innerWidth * 2 - 1
    pointerY = event.clientY / innerHeight * 2 - 1
  })

  function resize() {
    if (sky.hidden) return
    width = sky.clientWidth
    height = sky.clientHeight
    dust?.resize(width, height)
    space?.resize(width, height)
    select(active)
  }
  new ResizeObserver(resize).observe(sky)
  narrow.addEventListener('change', resize)

  function render(now) {
    frame = null
    const dt = last ? Math.min((now - last) / 1000, .05) : 0
    last = now
    if (!paused) time += dt
    const ease = paused ? 1 : 1 - Math.exp(-dt * 10)
    lookX += ((paused ? 0 : pointerX) - lookX) * ease
    lookY += ((paused ? 0 : pointerY) - lookY) * ease
    const compact = narrow.matches
    const unit = compact ? Math.min(width / 390, height / 800, 1.65) : Math.min(width / 1370, height / 850, 1.6)
    const progress = flight ? Math.min(1, (now - flight.start) / 620) : 1
    if (flight && (progress >= 1 || paused)) {
      flight = null
      const hovered = projects.find(p => p.orbit === orbit && p.anchor.matches(':hover'))
      if (!active && hovered && matchMedia('(hover: hover)').matches) select(hovered)
    }

    for (const project of projects) {
      const current = project.orbit === orbit
      project.visible = current || project.orbit === flight?.from
      const { anchor, index } = project
      if (!project.visible) {
        if (!anchor.hidden) anchor.hidden = true
        continue
      }
      const [x, y, size] = compact ? project.narrow : project.wide
      const phase = time * .8 + index * 1.81
      const drift = paused ? 0 : 4 * (1 - project.reveal)
      const depth = compact ? 0 : 9 + project.depth * .1
      const t = Math.max(0, Math.min(1, progress * 1.15 - project.slot * .05))
      const distance = flight ? flight.direction * (current ? (1 - t) ** 3 : -(t ** 2)) : 0
      project.reveal += (Number(active === project) - project.reveal) * ease
      project.x = width * x / 100 + lookX * depth + Math.cos(phase) * drift + distance * width * .44
      project.y = height * y / 100 + lookY * depth + Math.sin(phase) * drift - distance * height * .45
      project.r = size * unit * (.5 + project.reveal * .08)
      project.alpha = Math.max(0, 1 - Math.abs(distance) * (current ? 2 : 5))
      project.speed = Math.abs(distance)
      anchor.style.transform = 'translate3d(' + project.x + 'px,' + project.y + 'px,0) translate(-50%,-50%)'
      anchor.style.width = project.r * 2 + 'px'
      anchor.style.opacity = project.alpha
    }
    dust?.draw(projects, { time, lookX, lookY })
    space?.draw(projects, time, lookX, lookY)
    if (!paused) invalidate()
  }

  function setPaused(value) {
    paused = value
    motion.setAttribute('aria-label', paused ? 'Play motion' : 'Pause motion')
    motion.querySelector('use').setAttribute('href', paused ? '#play' : '#pause')
    invalidate()
  }
  motion.addEventListener('click', () => setPaused(!paused))
  reduced.addEventListener('change', () => setPaused(reduced.matches))
  setPaused(paused)
  document.addEventListener('visibilitychange', invalidate)
  spaceCanvas.addEventListener('webglcontextlost', () => {
    space = null
    spaceCanvas.hidden = true
  })

  async function show(visible) {
    sky.hidden = !visible
    if (!visible) {
      select(null)
      cancelAnimationFrame(frame)
      frame = last = null
      return
    }
    travel(history.state?.orbit ?? orbit, false)
    resize()
    if (spacePromise) return
    spacePromise = import('./comet-space.js').then(module => module.createSpace(spaceCanvas, projects))
    space = await spacePromise.catch(() => null)
    if (space) resize()
  }

  return { show }
}
