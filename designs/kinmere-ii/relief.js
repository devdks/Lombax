import * as T from 'three'
import { scoreLake, extent, clamp } from '../kinmere/waterways.js'

const vertex = `
attribute vec4 bed;
attribute vec4 flow;
attribute vec3 channel;
attribute float shade;
varying float vShade;
uniform float target;
uniform float stopAt;
uniform float selected;
varying float vSelected;
uniform float front;
varying vec3 vSite;
varying vec4 vFlow;
void main() {
  float wet = 1.0 - smoothstep(front-.55,front+.55,position.x);
  float shore = mix(bed.y,bed.x,wet);
  float ground = mix(bed.w,bed.z,wet);
  vec3 p = vec3(position.x,max(ground,0.),position.z);
  vSite=vec3(position.x,shore,position.z); vFlow=flow;
  vShade=shade;
  bool tributary = selected > 0. && channel.x == selected;
  bool child = target > 0. && channel.y == target;
  bool source = stopAt > position.x && channel.y == 1.;
  vSelected = source || child || (tributary && (target==0. || channel.z>0.)) ? 1. : 0.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const fragment = `
precision highp float;
uniform float time;
varying float vShade;
varying vec3 vSite;
varying vec4 vFlow;
varying float vSelected;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main() {
  float x=vSite.x,z=vSite.z, shore=vSite.y, h=vFlow.z;
  float grain=hash(floor(vSite.xz*120.));
  float contour=h*6.4+.065*sin(x*2.8+z);
  float ridge=1.-smoothstep(.04,.14+fwidth(contour),abs(fract(contour)-.5));
  vec3 ground=mix(vec3(.57,.44,.28),vec3(.78,.68,.49),smoothstep(.1,1.1,h));
  ground=mix(ground,vec3(.28,.44,.33),smoothstep(.68,2.48,h));
  ground=mix(ground,vec3(.96,.80,.52),1.-smoothstep(.02,.49,shore));
  float slope=clamp(dFdy(h)*20.-dFdx(h)*10.,-.18,.18);
  ground+=vec3(slope+.035*sin(x*1.4+sin(z))+ridge*.074+(grain-.5)*.068);
  ground *= 1. - vShade*vec3(.41,.34,.29);
  float side=vFlow.x, pool=vFlow.y;
  vec3 water=mix(vec3(.015,.36,.38),vec3(.17,.74,.70),smoothstep(-.85,-.12,shore));
  // Along-stream distance and signed bank distance move the highlights
  // around each bend. The outer lanes drift more slowly in shallow water.
  float along=vFlow.w;
  float edge=smoothstep(.15,.95,abs(side));
  float eddy=sin(2.6*along-time*1.4+side*2.);
  float lane=side*14.+.65*eddy+.58*sin(along*4.6-time*2.+side*5.);
  float strands=1.-smoothstep(.06,.29+fwidth(lane)*.4,abs(sin(lane)));
  float phase=along*3.4+side*6.+sin(side*17.);
  float drift=mix(sin(phase-time*3.4),sin(phase-time*2.1),edge);
  float ripples=strands*smoothstep(.21,.88,drift);
  ripples*=1.-smoothstep(.76,2.,fwidth(along));
  float wave=sin(z*21.+1.9*sin(x*2.-time)+x*1.6+sin(z*5.+time*.8));
  float shimmer=smoothstep(.88,1.,wave)*smoothstep(.35,.94,sin(x*5.-time*2.+z*3.));
  // Short travelling flecks pick up the fast current through the centre.
  float streak=1.-smoothstep(.03,.13+fwidth(lane)*.3,abs(sin(lane*.72)));
  ripples+=streak*smoothstep(.78,.97,sin(along*4.8-time*5.4+side*9.))*(1.-edge)*.8;
  ripples=mix(ripples,shimmer,pool);
  water+=vec3(.39,.34,.29)*ripples+.036*eddy*(1.-pool);
  water+=vec3(.01,.07,.07)*sin(shore*7.+.4*sin(x*3.+z*4.-time));
  float lip=1.-smoothstep(.014,.075+fwidth(shore),abs(shore+.025));
  vec3 tint=mix(water,ground,smoothstep(-.03,.04,shore));
  tint=mix(tint,vec3(.88,.82,.65),lip*.78);
  if (vSelected > .0 && shore < .0) {
    float rim = 1. - smoothstep(.05, .12, abs(shore + .12));
    float trace = 1. - smoothstep(.055, .15 + fwidth(side), abs(side));
    float mark = mix(trace, rim, pool);
    tint = mix(tint, vec3(1.,.88,.52), vSelected * (.23 + (.63+.13*sin(along*3.-time*3.)) * mark));
  }
  gl_FragColor=vec4(tint,1.);
}`

function reliefHeight(x, z, d) {
  // Ease onto a plateau before reaching the spatial index boundary.
  if (d > 1.45) d = 1.45 + 0.7 * (1 - (1 - clamp((d - 1.45) / 1, 0, 1)) ** 2)
  const broad =
    0.5 +
    0.24 * Math.sin(x * 0.55 + z * 0.48) +
    0.19 * Math.cos(z * 1.3 - x * 0.33) +
    0.13 * Math.sin(x * 1.25 + Math.sin(z * 1.6))
  const ridge =
    1.35 * Math.exp(-((x + 4) ** 2 / 18 + (z + 4.5) ** 2 / 1.9)) +
    0.78 * Math.exp(-((x - 5) ** 2 / 24 + (z - 4.7) ** 2 / 2.4))
  return d < 0
    ? d * 0.55
    : (0.24 + 1.4 * broad + ridge) * (1 - Math.exp(-d * 1.15)) + 0.1 * d
}

export function riverRelief(canvas, onLabels, reduced) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
  })
  renderer.setClearColor(0, 0)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-15, 15, 8, -8, 0.1, 100)
  const group = new T.Group()
  scene.add(group)
  const uniforms = {
    time: { value: 0 },
    front: { value: 16 },
    selected: { value: 0 },
    target: { value: 0 },
    stopAt: { value: -10000 },
  }
  const groundMaterial = new T.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms,
    side: T.DoubleSide,
  })
  const scratch = new T.Vector3(),
    marker = new T.Object3D()
  let plan,
    halfWidth = extent.x,
    visible = false,
    rotation = 0,
    paused = false,
    frame = 0,
    start = 0,
    releaseStart = 0,
    outlet = false,
    releaseFrom = 0,
    releaseTo = extent.x
  let labelPoints = []
  scene.add(new T.HemisphereLight(0xfff3d0, 0x605048, 1.8))
  const sun = new T.DirectionalLight(0xffddb1, 2.45)
  sun.position.set(-6, 12, -6)
  scene.add(sun)

  // Round the cusps where independently sampled shores meet.
  function blend(a, b) {
    const k = 0.48
    return Math.min(a, b) - Math.max(0, k - Math.abs(a - b)) ** 2 / (4 * k)
  }
  function sample(x, z, target) {
    let d = 50,
      side = 0,
      along = x,
      pool = 0,
      route = 0,
      source = 1,
      branch = 0
    for (const lake of plan.junctions) {
      if (!lake.paired) continue
      const score = scoreLake(x, z, lake)
      if (score < d) {
        d = score
        pool = 1
        branch = lake.branch
      }
    }
    let before = d,
      shore = d
    const lakeDistance = d
    plan.sample(x, z, (r, v, travel, lateral) => {
      if (v < d) {
        d = v
        side = lateral
        along = travel
        pool = 0
        route = r.number
        source = +(r.person === r.junction?.mate)
        branch = r.junction?.branch ?? 0
      }
      shore = blend(shore, v)
      if (r.person.id !== target) before = blend(before, v)
    })
    return {
      d: shore,
      along,
      before,
      side,
      pool: Math.max(pool, clamp((0.36 - lakeDistance) / 0.81, 0, 1)),
      branch,
      route,
      source,
      h: reliefHeight(x, z, shore),
      old: reliefHeight(x, z, before),
    }
  }
  function clear() {
    group.traverse((o) => {
      o.geometry?.dispose()
      if (o.material && o.material !== groundMaterial) o.material.dispose()
      if (o.isInstancedMesh) o.dispose()
    })
    group.clear()
  }
  function build(target) {
    clear()
    const nx = Math.ceil(halfWidth * 27),
      nz = 148
    const positions = [],
      beds = [],
      flows = [],
      branches = [],
      indices = [],
      edge = []
    for (let j = 0; j <= nz; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx,
          v = j / nz
        const x = (2 * u - 1) * halfWidth,
          z = (2 * v - 1) * extent.z
        const s = sample(x, z, target)
        positions.push(x, 0, z)
        beds.push(s.d, s.before, s.h, s.old)
        flows.push(s.side, s.pool, s.h, s.along)
        branches.push(s.branch, s.route, s.source)
        if (i < nx && j < nz) {
          const a = j * (nx + 1) + i
          indices.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2)
        }
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('bed', new T.Float32BufferAttribute(beds, 4))
    geo.setAttribute('flow', new T.Float32BufferAttribute(flows, 4))
    geo.setAttribute('channel', new T.Float32BufferAttribute(branches, 3))
    geo.setIndex(indices)
    group.add(new T.Mesh(geo, groundMaterial))
    for (let i = 0; i <= nx; i++) edge.push(i)
    for (let j = 1; j <= nz; j++) edge.push(j * (nx + 1) + nx)
    for (let i = nx - 1; i >= 0; i--) edge.push(nz * (nx + 1) + i)
    for (let j = nz - 1; j >= 0; j--) edge.push(j * (nx + 1))
    const walls = [],
      tones = [],
      strata = [0x876349, 0xaa7451, 0xe7b777, 0x624638, 0x986545]
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1],
        b = edge[i]
      for (let layer = 0; layer < strata.length; layer++) {
        const corner = (n, k) => {
          const x = positions[n * 3],
            z = positions[n * 3 + 2],
            wobble = 0.06 * Math.sin(x * 1.4 + z) + 0.05 * Math.cos(x * 0.6 - z)
          const y = [
            Math.max(0, beds[n * 4 + 2]),
            -0.12 + wobble,
            -0.42 + wobble,
            -0.51 + wobble,
            -0.77 + wobble,
            -0.94,
          ][k]
          walls.push(x, y, z)
          const color = new T.Color(strata[layer]).multiplyScalar(
            (Math.abs(z) < extent.z - 0.001 ? 0.62 : 1) *
              (0.78 + 0.14 * Math.sin(x * 0.77) + 0.065 * Math.cos(x * 7 + z)),
          )
          tones.push(color.r, color.g, color.b)
        }
        corner(a, layer)
        corner(b, layer)
        corner(a, layer + 1)
        corner(b, layer)
        corner(b, layer + 1)
        corner(a, layer + 1)
      }
    }
    const skin = new T.BufferGeometry()
    skin.setAttribute('position', new T.Float32BufferAttribute(walls, 3))
    skin.setAttribute('color', new T.Float32BufferAttribute(tones, 3))
    group.add(
      new T.Mesh(
        skin,
        new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide }),
      ),
    )
    plant(geo, nx, nz)
  }
  function plant(geo, nx, nz) {
    let seed = 721
    const random = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    const trees = [],
      rocks = []
    for (let i = 0; i < (72 * halfWidth) / extent.x; i++) {
      const cx = (random() - 0.5) * (2 * halfWidth - 1.2),
        cz = (random() - 0.5) * 10
      const grove = random() > 0.28
      for (let j = 0; j < 9; j++) {
        const x = cx + (random() - 0.5) * 1.45,
          z = cz + (random() - 0.5) * 0.83
        if (Math.abs(x) > halfWidth - 0.14 || Math.abs(z) > 5.26) continue
        const { d, h } = sample(x, z)
        if (d < (grove ? 0.56 : 0.12)) continue
        const s = 0.11 + random() * 0.21
        if (
          grove &&
          plan.routes.some((r) => Math.hypot(x - r.labelX, z - r.labelZ) < 1.32)
        )
          continue
        ;(grove ? trees : rocks).push({
          x,
          z,
          h,
          s,
          angle: random() * 6.28,
          tone: random(),
        })
      }
    }
    // Bake soft contact shadows into the sampled sand, in river coordinates.
    const shade = new Float32Array((nx + 1) * (nz + 1))
    for (const p of [...trees, ...rocks]) {
      const col = Math.round(((p.x / halfWidth + 1) * nx) / 2)
      const row = Math.round(((p.z / extent.z + 1) * nz) / 2)
      for (let j = Math.max(0, row - 5); j <= Math.min(nz, row + 8); j++)
        for (let i = Math.max(0, col - 6); i <= Math.min(nx, col + 10); i++) {
          const dx = (((2 * i) / nx - 1) * halfWidth - p.x) / p.s
          const dz = (((2 * j) / nz - 1) * extent.z - p.z) / p.s
          const dist = (dx + dz - 1) ** 2 * 0.27 + (dx - dz) ** 2 * 1.25
          const a = j * (nx + 1) + i
          shade[a] = Math.min(1, shade[a] + Math.exp(-dist) * 0.92)
        }
    }
    geo.setAttribute('shade', new T.BufferAttribute(shade, 1))
    function instances(items, shape, base, tip, transform) {
      const mesh = new T.InstancedMesh(
        shape,
        new T.MeshStandardMaterial({ roughness: 1, flatShading: true }),
        items.length,
      )
      items.forEach((p, i) => {
        transform(p)
        marker.rotation.y = p.angle
        marker.updateMatrix()
        mesh.setMatrixAt(i, marker.matrix)
        mesh.setColorAt(i, new T.Color(base).lerp(new T.Color(tip), p.tone))
      })
      group.add(mesh)
    }
    instances(
      trees,
      new T.CylinderGeometry(0.05, 0.08, 1, 5),
      0x4b4136,
      0x594d3d,
      (p) => {
        marker.position.set(p.x, p.h + p.s * 0.6, p.z)
        marker.scale.set(1, p.s * 1.25, 1)
      },
    )
    instances(
      trees.filter((p) => p.tone > 0.4),
      new T.IcosahedronGeometry(1, 0),
      0x234936,
      0xa2ad59,
      (p) => {
        marker.position.set(p.x, p.h + p.s * 1.62, p.z)
        marker.scale.set(p.s * 0.66, p.s * 1.38, p.s * 0.72)
      },
    )
    for (const tier of [0, 1]) {
      instances(
        trees.filter((p) => p.tone <= 0.4),
        new T.ConeGeometry(1, 1, 7),
        tier ? 0x285c44 : 0x183f33,
        0x679268,
        (p) => {
          marker.position.set(p.x, p.h + p.s * (1.55 + tier), p.z)
          marker.scale.setScalar(p.s * (0.9 - 0.18 * tier))
          marker.scale.y = p.s * 2.35
        },
      )
    }
    instances(
      rocks,
      new T.DodecahedronGeometry(1, 0),
      0x887c6a,
      0xc6b89d,
      (p) => {
        marker.position.set(p.x, p.h + p.s * 0.12, p.z)
        marker.scale.set(p.s * 0.94, p.s * 0.44, p.s * 0.65)
      },
    )
  }
  function cameraFit() {
    if (!visible) return
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(devicePixelRatio, 1.75)
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr)
    if (
      canvas.width !== Math.floor(w * dpr) ||
      canvas.height !== Math.floor(h * dpr)
    )
      renderer.setSize(w, h, false)
    const mobile = canvas.parentElement.clientWidth < 620
    const stretch = clamp(halfWidth / 15, 1, 2.25)
    group.scale.set(
      mobile ? 0.62 : clamp((w / h) * 0.5, 0.86, 1.56),
      1,
      mobile
        ? clamp((h / w) * 1.52, 1.22, 1.72)
        : Math.max(stretch, clamp((h / w) * 1.55, 1, 1.62)),
    )
    // On a very long shore a full turn compresses adjacent outlets into
    // the same screen pixels. Reduce the swing as the terrain grows.
    const yaw = rotation * Math.min(1, 18 / halfWidth)
    camera.position.set(
      Math.sin(yaw) * 18,
      mobile ? 27 : 18,
      Math.cos(yaw) * 18,
    )
    camera.lookAt(0, 0.75, 0)
    camera.updateMatrixWorld()
    const aspect = w / h
    // Include the rotated corners of a longer slab, including the cut face.
    const across = halfWidth * group.scale.x
    const depth = extent.z * group.scale.z
    const sin = Math.abs(Math.sin(yaw)),
      cos = Math.cos(yaw)
    const tilt =
      (camera.position.y - 0.75) / Math.hypot(camera.position.y - 0.75, 18)

    const halfH = Math.max(
      5.2,
      (across * cos + depth * sin + 0.48) / aspect,

      (across * sin + depth * cos) * tilt + 1.35,
    )
    camera.left = -halfH * aspect
    camera.right = halfH * aspect
    camera.top = halfH
    camera.bottom = -halfH
    camera.updateProjectionMatrix()
    group.updateMatrixWorld()
    function project(p) {
      scratch.set(p.x, 0, p.z)
      group.localToWorld(scratch)
      scratch.project(camera)
      return { ...p, x: (scratch.x + 1) * 50, y: (1 - scratch.y) * 50 }
    }
    onLabels(labelPoints.map(project), plan.junctions.map(project), plan.wide)
    renderer.render(scene, camera)
  }
  function animate(stamp) {
    frame = 0
    if (!visible || document.hidden) return
    if (!start) start = stamp
    if (!reduced.matches && !paused)
      uniforms.time.value += Math.min(80, stamp - start) * 0.001
    start = stamp
    if (outlet) {
      const t =
        reduced.matches || paused
          ? 1
          : clamp((stamp - releaseStart) / 2600, 0, 1)
      uniforms.front.value = releaseFrom - 1 + (releaseTo + 2 - releaseFrom) * t
      if (t === 1) {
        outlet = false
        uniforms.front.value = halfWidth + 4
        canvas.dataset.flow = 'open'
      }
    }
    renderer.render(scene, camera)
    if ((!reduced.matches && !paused) || outlet)
      frame = requestAnimationFrame(animate)
  }
  function wake() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(animate)
  }
  document.addEventListener('visibilitychange', wake)
  reduced.addEventListener('change', wake)
  function select(id, childId) {
    const lake = plan.junctions.find((l) => l.mate.id === id)
    const child =
      childId &&
      plan.routes.find((r) => r.person.id === childId && r.junction === lake)
    uniforms.selected.value = lake?.branch ?? 0
    uniforms.target.value = child?.number ?? 0
    uniforms.stopAt.value = lake?.x ?? child?.from ?? -10000
  }
  function locationAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect()
    scratch
      .set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((clientY - rect.top) / rect.height) * 2,
        0,
      )
      .unproject(camera)
    const direction = camera.getWorldDirection(new T.Vector3())
    scratch.addScaledVector(direction, -scratch.y / direction.y)
    return group.worldToLocal(scratch)
  }
  return {
    setPlan(next, namedChildren, event, selectedId, childId, angle) {
      visible = true
      plan = next
      halfWidth = plan.halfWidth ?? extent.x
      plan.junctions.forEach((lake, i) => {
        lake.branch = i + 1
      })
      plan.routes.forEach((r, i) => (r.number = i + 1))
      select(selectedId, childId)
      rotation = angle
      const target = plan.routes.find((r) => r.person.id === event?.id)
      build(target?.person.id)
      outlet = !!target && !reduced.matches && !paused
      releaseStart = performance.now()
      releaseFrom = target?.from ?? -halfWidth
      releaseTo = target?.to ?? halfWidth
      uniforms.front.value = outlet ? releaseFrom - 1 : halfWidth + 4
      canvas.dataset.flow = outlet ? 'opening' : 'open'
      const named = new Set([
        plan.routes[0].person,
        ...plan.junctions.map((j) => j.mate),
        ...namedChildren,
      ])
      labelPoints = plan.routes
        .filter((r) => named.has(r.person))
        .map((r, i) => ({
          person: r.person,
          junction: r.junction,
          role:
            i === 0
              ? 'Selected life'
              : r.person !== r.junction?.mate
                ? 'Child'
                : r.junction.paired
                  ? 'Partner'
                  : 'Co-parent',
          x: r.labelX,
          z: r.labelZ,
        }))
      cameraFit()
      wake()
    },
    pause(value) {
      paused = value
      wake()
    },
    select(id, childId) {
      select(id, childId)
      renderer.render(scene, camera)
    },
    streamAt(clientX, clientY) {
      const { x, z } = locationAt(clientX, clientY)
      let nearest,
        best = 0.16
      plan.sample(x, z, (r, d) => {
        if (d < best) {
          nearest = r
          best = d
        }
      })
      return nearest
    },
    lakeAt(clientX, clientY) {
      const { x, z } = locationAt(clientX, clientY)
      return plan.junctions.find((j) => j.paired && scoreLake(x, z, j) <= 0)
        ?.mate.id
    },
    resize: cameraFit,
    rotate(amount) {
      rotation = amount
      cameraFit()
    },
    hide() {
      visible = false
      cancelAnimationFrame(frame)
    },
  }
}
