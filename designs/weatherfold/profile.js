import { biomes, ground, waterLevel, schoolX } from './biomes.js'
import { plants, frontAt } from './transect.js'
import { reefShoal } from './reef.js'
import { frogBanks } from './fauna.js'
import { makeHeadlandProfile } from './headland-profile.js'
import { makeBasinProfile } from './basin-profile.js'
import { makeVesperProfile } from './vesper-profile.js'

// An elevation profile of the same sites for devices without WebGL.
export function makeProfile(canvas, onPin) {
  const ctx = canvas.getContext('2d')
  const headland = makeHeadlandProfile(ctx)
  const basin = makeBasinProfile(ctx)
  const grove = makeVesperProfile(ctx)
  let id,
    p = 0,
    cut = false,
    w,
    h,
    state,
    touch
  function resize() {
    w = canvas.clientWidth
    h = canvas.clientHeight
    const ratio = Math.min(devicePixelRatio, 2)
    canvas.width = w * ratio
    canvas.height = h * ratio
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
  }
  function draw(time, dt, still) {
    if (id === 'vesper') {
      grove.draw(w, h, state, cut, dt, still)
      onPin(-300, 0, '')
      return
    }
    if (id === 'needlewake') {
      basin.draw(w, h, state, cut, dt, still)
      onPin(-300, 0, '')
      return
    }
    if (id === 'bellows') {
      headland.draw(w, h, state, cut, time, dt, still)
      onPin(-300, 0, '')
      return
    }
    const meta = biomes[id],
      scale = Math.min(w / 25, h / 11),
      sx = (x) => w / 2 + x * scale
    const sy = (y) => h * 0.53 - y * scale,
      land = (x) => ground(id, x, 0.2)
    ctx.clearRect(0, 0, w, h)
    ctx.save()
    ctx.beginPath()
    ctx.rect(sx(-11), 0, 22 * scale, sy(-2.55))
    ctx.clip()
    function fillBelow(fn, color) {
      ctx.beginPath()
      ctx.moveTo(0, h)
      for (let px = 0; px <= w + 3; px += 3)
        ctx.lineTo(px, sy(fn((px - w / 2) / scale)))
      ctx.lineTo(w, h)
      ctx.fillStyle = color
      ctx.fill()
    }
    fillBelow(
      (x) => ground(id, x, -8) * 0.8 + 2.2,
      id === 'namib' ? '#dba67b' : id === 'mangrove' ? '#90a58a' : '#aaaeb0',
    )
    fillBelow(
      land,
      id === 'namib'
        ? '#cb9567'
        : id === 'mangrove'
          ? '#758369'
          : id === 'jungle'
            ? '#526745'
            : id === 'reef'
              ? '#58a59a'
              : p < 0.4
                ? '#dce2d9'
                : '#919573',
    )
    if (id === 'tundra' && state.frost > 0) {
      ctx.save()
      ctx.globalAlpha = state.frost
      fillBelow(land, '#dce2d9')
      ctx.restore()
    }
    for (let i = 1; i < 7; i++)
      fillBelow(
        (x) => land(x) - i * 0.45 - 0.12 * Math.sin(x * 0.9 + i),
        i % 2
          ? meta.earth
          : id === 'namib'
            ? '#955e44'
            : id === 'mangrove'
              ? '#47635c'
              : '#686977',
      )
    if (id === 'namib') {
      for (const [i, plant] of plants.entries()) {
        const x = sx(plant.x),
          y = sy(land(plant.x)),
          wet = state.intake[i]
        for (let j = -5; j <= 5; j++) {
          ctx.strokeStyle = '#686b3c'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(x, y)
          ctx.quadraticCurveTo(
            x + j * scale * 0.07,
            y - scale * 1.1,
            x + j * scale * 0.15,
            y - scale * (1.4 - Math.abs(j) * 0.1),
          )
          ctx.stroke()
          if (cut) {
            ctx.strokeStyle =
              wet.damp > 0.2 || wet.uptake > 0.2 ? '#83b4ad' : '#f7d399'
            ctx.beginPath()
            ctx.moveTo(x, y)
            ctx.lineTo(
              x + j * scale * 0.24,
              y + (0.36 + Math.abs(j) * 0.03) * scale,
            )
            ctx.stroke()
          }
        }
      }
      ctx.save()
      ctx.globalAlpha = state.fogOpacity
      const x = sx(frontAt(p)),
        y = sy(land(frontAt(p)) + 0.85)
      const fog = ctx.createRadialGradient(x, y, 0, x, y, scale * 2.3)
      fog.addColorStop(0, '#e6eeeadf')
      fog.addColorStop(1, '#e5ece700')
      ctx.fillStyle = fog
      ctx.fillRect(x - scale * 2.3, y - scale * 2.3, scale * 4.6, scale * 4.6)
      ctx.restore()
    } else {
      const mangrove = id === 'mangrove',
        jungle = id === 'jungle',
        reef = id === 'reef'
      if (!reef && (mangrove || jungle || p > 0.17)) {
        const level = waterLevel(id, p)
        const ice = state.frost
        ctx.fillStyle = mangrove
          ? '#51978b'
          : `rgb(${122 + 64 * ice}, ${169 + 41 * ice}, ${176 + 42 * ice})`
        const waterline = sy(level)
        for (let px = 0; px < w; px += 2) {
          const base = sy(land((px - w / 2) / scale))
          if (base > waterline) ctx.fillRect(px, waterline, 2, base - waterline)
        }
      }
      if (mangrove) {
        const level = waterLevel(id, p)
        for (const x of [-1.6, 4.9, 8.9]) {
          const y = land(x)
          ctx.lineWidth = scale * 0.085
          ctx.strokeStyle = '#5b513a'
          for (const side of [-1, 0, 1]) {
            ctx.beginPath()
            ctx.moveTo(sx(x), sy(y + 2))
            ctx.quadraticCurveTo(
              sx(x),
              sy(y + 0.9),
              sx(x + side),
              sy(land(x + side)),
            )
            ctx.stroke()
          }
          ctx.fillStyle = '#4d7655'
          ctx.beginPath()
          ctx.ellipse(sx(x), sy(y + 2), scale * 1.15, scale * 0.62, 0, 0, 7)
          ctx.fill()
        }
        if (cut) {
          ctx.fillStyle = '#e0ebcc'
          for (let i = 0; i < 10; i++) {
            const x = schoolX(p) + 0.55 * Math.sin(i * 1.5)
            ctx.beginPath()
            ctx.ellipse(
              sx(x),
              sy(level - 0.14 - (i % 3) * 0.065),
              scale * 0.1,
              scale * 0.037,
              0,
              0,
              7,
            )
            ctx.fill()
          }
        }
      } else if (jungle) {
        for (const [x, height] of [
          [-8, 2.6],
          [-4.1, 3.9],
          [-2, 2.4],
          [3.6, 3.3],
          [6.2, 3.8],
          [8.8, 2.5],
        ]) {
          const y = land(x)
          ctx.fillStyle = '#6b513b'
          ctx.fillRect(
            sx(x) - scale * 0.08,
            sy(y + height),
            scale * 0.16,
            height * scale,
          )
          ctx.fillStyle = '#40744d'
          ctx.beginPath()
          ctx.ellipse(
            sx(x),
            sy(y + height),
            scale * 1.05,
            scale * 0.52,
            -0.12,
            0,
            Math.PI * 2,
          )
          ctx.fill()
          ctx.strokeStyle = '#d2efe6'
          for (let i = 0; i < 8; i++) {
            if ((i + 0.5) / 8 > state.rain + state.drip * 0.5) continue
            const py = (i * 0.263 + time * 0.87) % 1,
              dx = (i - 3.5) * scale * 0.25
            ctx.beginPath()
            ctx.moveTo(sx(x) + dx, sy(y + height * (1 - py)))
            ctx.lineTo(sx(x) + dx, sy(y + height * (1 - py)) + scale * 0.19)
            ctx.stroke()
          }
        }
        if (state.frogs > 0.3) {
          ctx.fillStyle = '#b5d981'
          for (const [i, [x]] of frogBanks.entries()) {
            if (state.frogs < 0.3 + i * 0.14) continue
            const hop = Math.max(0, Math.sin(time * 3 + i)) ** 4 * 0.29
            ctx.beginPath()
            ctx.ellipse(
              sx(x),
              sy(land(x) + 0.14 + hop),
              scale * 0.21,
              scale * 0.13,
              0,
              0,
              Math.PI * 2,
            )
            ctx.fill()
          }
        }
      } else if (reef) {
        const color = ['#d18581', '#f3b58f', '#7ac5b7']
        for (let i = 0; i < 16; i++) {
          const x = (i - 7.5) * 1.29,
            y = land(x)
          if (Math.abs(x) < 2) continue
          ctx.lineWidth = scale * 0.1
          ctx.strokeStyle = color[i % 3]
          for (let b = -2; b <= 2; b++) {
            ctx.beginPath()
            ctx.moveTo(sx(x), sy(y))
            ctx.lineTo(sx(x + b * 0.25), sy(y + 0.72 + Math.sin(i) * 0.3))
            ctx.stroke()
          }
        }
        const nocturnal = state.reefNight > 0.4
        const center = nocturnal
          ? { x: -3.1 + Math.sin(time * 0.48) * 1.1, y: 0.84 }
          : reefShoal(state)
        ctx.fillStyle = nocturnal ? '#e3a574' : '#aef8dc'
        const scatter = touch
          ? Math.sin(Math.PI * Math.min(1, (still ? 0.6 : touch.age) / 3.6))
          : 0
        for (let i = 0; i < 16; i++) {
          const x = center.x + Math.sin(i * 2.4) * (0.4 + state.feeding * 0.8)
          const y = center.y + 0.33 * Math.cos(i * 3.5) - scatter * 0.42
          ctx.beginPath()
          ctx.ellipse(
            sx(x),
            sy(y),
            scale * 0.11,
            scale * 0.045,
            0,
            0,
            Math.PI * 2,
          )
          ctx.fill()
        }
        if (state.reefNight > 0.6) {
          const x = -1.9 + 1.65 * Math.sin(time * 0.47 + 0.4),
            y = land(x)
          ctx.fillStyle = '#e59779'
          ctx.beginPath()
          ctx.ellipse(
            sx(x),
            sy(y + 0.12),
            scale * 0.34,
            scale * 0.11,
            0,
            0,
            Math.PI * 2,
          )
          ctx.fill()
          ctx.strokeStyle = '#f7c995'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(sx(x + 0.2), sy(y + 0.14))
          ctx.lineTo(sx(x + 0.81), sy(y + 0.39))
          ctx.stroke()
        }
      } else if (cut)
        fillBelow(
          (x) => land(x) - 0.14 - p * (1.28 + 0.2 * Math.sin(x * 0.66)),
          '#8eaeb6',
        )
    }
    if (touch) {
      touch.age += dt
      if (touch.age >= 3.6) touch = null
      else {
        const age = still ? 0.55 : touch.age
        const radius = 4 + age * 22
        ctx.beginPath()
        ctx.ellipse(touch.x, touch.y, radius, radius * 0.39, 0, 0, Math.PI * 2)
        ctx.lineWidth = 2
        ctx.strokeStyle = id === 'namib' ? '#ffdaa3' : '#d5f5db'
        ctx.globalAlpha = 1 - age / 3.6
        ctx.stroke()
      }
    }
    ctx.restore()
    onPin(-300, 0, '')
  }
  return {
    choose(key) {
      id = key
      headland.reset()
      basin.reset()
      grove.reset()
      touch = null
      resize()
    },
    set(progress, section, daily) {
      p = progress
      cut = section
      state = daily
    },
    resize,
    draw,
    light(night) {
      canvas.style.filter = `brightness(${1 - night * 0.35}) sepia(${night * 0.25}) hue-rotate(${night * 175}deg)`
    },
    disturb(u, v) {
      if (id === 'vesper')
        return u === undefined ? grove.disturb() : grove.disturb(u * w, v * h)
      if (id === 'needlewake')
        return u === undefined ? basin.disturb() : basin.disturb(u * w, v * h)
      if (id === 'bellows')
        return u === undefined
          ? headland.disturb()
          : headland.disturb(u * w, v * h)
      u ??= 0.5
      v ??= 0.49
      const scale = Math.min(w / 25, h / 11),
        x = (u * w - w / 2) / scale
      if (Math.abs(x) > 11 || v < 0.16 || v > 0.79) return ''
      touch = { x: u * w, y: v * h, age: 0 }
      return id === 'namib'
        ? 'Loose sand lifts and settles.'
        : id === 'jungle'
          ? state.frogs > 0.3
            ? 'The frogs pause, then come back out.'
            : 'The forest profile shivers and settles.'
          : id === 'reef'
            ? state.reefNight > 0.4
              ? 'Cardinalfish duck toward the coral.'
              : 'The fish duck toward shelter.'
            : id === 'mangrove'
              ? 'A shiver crosses the creek profile.'
              : state.frost > 0.5
                ? 'The frost surface shivers.'
                : 'Ripples spread and fade.'
    },
    get settling() {
      return !!touch || headland.settling || basin.settling || grove.settling
    },
  }
}
