import * as T from 'three'
import { waterways, scoreRoute, scoreLake, extent, clamp } from './waterways.js'

const vertex = `
attribute vec4 bed;
attribute vec3 flow;
attribute float branch;
uniform float selected;
varying float vSelected;
uniform float front;
varying vec3 vSite;
varying vec3 vFlow;
void main() {
  float wet = 1.0 - smoothstep(front-.55,front+.55,position.x);
  float shore = mix(bed.y,bed.x,wet);
  float ground = mix(bed.w,bed.z,wet);
  vec3 p = vec3(position.x,max(ground,0.),position.z);
  vSite=vec3(position.x,shore,position.z); vFlow=flow;
  vSelected = selected > 0. && branch == selected ? 1. : 0.;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const fragment = `
precision highp float;
uniform float time;
varying vec3 vSite;
varying vec3 vFlow;
varying float vSelected;
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
void main() {
  float x=vSite.x,z=vSite.z, shore=vSite.y, h=vFlow.z;
  float grain=hash(floor(vSite.xz*120.));
  float contour=h*6.4+.065*sin(x*2.8+z);
  float ridge=1.-smoothstep(.04,.14+fwidth(contour),abs(fract(contour)-.5));
  vec3 ground=mix(vec3(.46,.39,.31),vec3(.65,.58,.43),smoothstep(.1,1.1,h));
  ground=mix(ground,vec3(.33,.405,.345),smoothstep(.95,2.5,h));
  ground=mix(ground,vec3(.81,.68,.46),1.-smoothstep(.02,.32,shore));
  float slope=clamp(dFdy(h)*20.-dFdx(h)*10.,-.18,.18);
  ground+=vec3(slope+.035*sin(x*1.4+sin(z))+ridge*.068+(grain-.5)*.043);
  float side=vFlow.x, pool=vFlow.y;
  vec3 water=mix(vec3(.085,.417,.43),vec3(.24,.68,.65),smoothstep(-.85,-.12,shore));
  float lanes=side*22.+.72*sin(x*2.2+side*8.)+.45*sin(x*4.-time*.65);
  float filament=1.-smoothstep(.12,.4+fwidth(lanes),abs(sin(lanes)));
  float drift=sin(x*3.6-time*2.6+side*8.+sin(side*13.));
  float ripples=filament*smoothstep(.24,.9,drift);
  float lakeWave=sin(z*23.+.64*sin(x*3.-time)+x*1.6);
  ripples=mix(ripples,smoothstep(.86,1.,lakeWave)*smoothstep(.3,.94,sin(x*4.-time*2.+z*3.)),pool);
  // Narrow downstream-pointing crests remain readable when motion is reduced.
  float crest=abs(fract((x+abs(side)*1.7-time*.64)*.48)-.5);
  ripples+=.75*(1.-smoothstep(.008,.025+fwidth(crest),crest))*(1.-smoothstep(.12,.24,abs(side)))*(1.-pool);
  water+=vec3(.3,.28,.20)*ripples;
  water+=.032*sin(x*2.1-time+side*7.);
  float lip=1.-smoothstep(.014,.075+fwidth(shore),abs(shore+.025));
  vec3 tint=mix(water,ground,smoothstep(-.03,.04,shore));
  tint=mix(tint,vec3(.88,.82,.65),lip*.78);
  if (vSelected > .0 && shore < .0) {
    float rim = 1. - smoothstep(.05, .12, abs(shore + .12));
    float trace = 1. - smoothstep(.03, .075 + fwidth(side), abs(side));
    float mark = mix(trace, rim, pool);
    tint = mix(tint, vec3(.99,.88,.72), vSelected * (.16 + .70 * mark));
  }
  gl_FragColor=vec4(tint,1.);
}`

function reliefHeight(x, z, d) {
  d = Math.min(d, 4.6)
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
    rotation = -0.08,
    frame = 0,
    start = 0,
    releaseStart = 0,
    outlet = false,
    releaseFrom = 0,
    releaseTo = extent.x
  let labelPoints = [],
    sceneTag
  scene.add(new T.HemisphereLight(0xfff3d0, 0x605048, 1.8))
  const sun = new T.DirectionalLight(0xffddb1, 2.45)
  sun.position.set(-6, 12, -6)
  scene.add(sun)

  function sample(x, z, target) {
    let d = 50,
      side = z * 0.35,
      pool = 0,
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
    let before = d
    for (const r of plan.routes) {
      const v = scoreRoute(r, x, z)
      if (v < d) {
        d = v
        side = z - r.center(x)
        pool = 0
        branch = r.junction?.branch ?? 0
      }
      if (r.person.id !== target) before = Math.min(before, v)
    }
    return {
      d,
      before,
      side,
      pool,
      branch,
      h: reliefHeight(x, z, d),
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
    const nx = Math.ceil(halfWidth * 22),
      nz = 116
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
        flows.push(s.side, s.pool, s.h)
        branches.push(s.branch)
        if (i < nx && j < nz) {
          const a = j * (nx + 1) + i
          indices.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2)
        }
      }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
    geo.setAttribute('bed', new T.Float32BufferAttribute(beds, 4))
    geo.setAttribute('flow', new T.Float32BufferAttribute(flows, 3))
    geo.setAttribute('branch', new T.Float32BufferAttribute(branches, 1))
    geo.setIndex(indices)
    group.add(new T.Mesh(geo, groundMaterial))
    for (let i = 0; i <= nx; i++) edge.push(i)
    for (let j = 1; j <= nz; j++) edge.push(j * (nx + 1) + nx)
    for (let i = nx - 1; i >= 0; i--) edge.push(nz * (nx + 1) + i)
    for (let j = nz - 1; j >= 0; j--) edge.push(j * (nx + 1))
    const walls = [],
      tones = [],
      strata = [0x585046, 0x795f4d, 0xb39570, 0x51494b, 0x9d8265]
    for (let i = 1; i < edge.length; i++) {
      const a = edge[i - 1],
        b = edge[i]
      for (let layer = 0; layer < strata.length; layer++) {
        const corner = (n, k) => {
          const x = positions[n * 3],
            z = positions[n * 3 + 2],
            wobble = 0.035 * Math.sin(x * 1.4 + z)
          const y = [
            Math.max(0, beds[n * 4 + 2]),
            -0.12 + wobble,
            -0.42 + wobble,
            -0.51 + wobble,
            -0.77 + wobble,
            -0.94,
          ][k]
          walls.push(x, y, z)
          const color = new T.Color(strata[layer])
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
    plant()
  }
  function plant() {
    let seed = 721
    const random = () =>
      (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
    const trees = [],
      rocks = []
    for (let i = 0; i < (52 * halfWidth) / extent.x; i++) {
      const cx = (random() - 0.5) * (2 * halfWidth - 1.2),
        cz = (random() - 0.5) * 10
      const grove = random() > 0.28
      for (let j = 0; j < 9; j++) {
        const x = cx + (random() - 0.5) * 1.45,
          z = cz + (random() - 0.5) * 0.83
        if (Math.abs(x) > halfWidth - 0.14 || Math.abs(z) > 5.26) continue
        const { d, h } = sample(x, z)
        if (d < (grove ? 0.44 : 0.12)) continue
        const s = 0.13 + random() * 0.19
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
      trees,
      new T.IcosahedronGeometry(1, 0),
      0x344b44,
      0x879074,
      (p) => {
        marker.position.set(p.x, p.h + p.s * 1.62, p.z)
        marker.scale.set(p.s * 0.66, p.s * 1.38, p.s * 0.72)
      },
    )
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
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75))
    renderer.setSize(w, h, false)
    const mobile = canvas.parentElement.clientWidth < 620
    group.scale.set(mobile ? 0.66 : 1, 1, mobile ? 1.06 : 1)
    camera.position.set(
      Math.sin(rotation) * 18,
      mobile ? 23 : 17,
      Math.cos(rotation) * 18,
    )
    camera.lookAt(0, 0.75, 0)
    camera.updateMatrixWorld()
    const aspect = w / h
    // Include the rotated corners of a longer slab, including the cut face.
    const across = halfWidth * group.scale.x
    const depth = extent.z * group.scale.z
    const sin = Math.abs(Math.sin(rotation)),
      cos = Math.cos(rotation)
    const tilt = camera.position.y / Math.hypot(camera.position.y, 18)
    const extra = (halfWidth - extent.x) * group.scale.x
    const halfH = Math.max(
      mobile ? 5.65 : 5.95,
      ((mobile ? 8.85 : 13.05) + extra) / aspect,
      (mobile ? 8.85 : 12.6) * sin * 0.55 + 4.7,
      plan.wide ? (across * cos + depth * sin + 0.2) / aspect : 0,
      plan.wide ? (across * sin + depth * cos) * tilt + 1.4 : 0,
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
    if (!reduced.matches) uniforms.time.value = (stamp - start) * 0.001
    if (outlet) {
      const t = reduced.matches ? 1 : clamp((stamp - releaseStart) / 2600, 0, 1)
      uniforms.front.value = releaseFrom - 1 + (releaseTo + 2 - releaseFrom) * t
      if (t === 1) {
        outlet = false
        uniforms.front.value = halfWidth + 4
        canvas.dataset.flow = 'open'
      }
    }
    renderer.render(scene, camera)
    if (!reduced.matches) frame = requestAnimationFrame(animate)
  }
  function wake() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(animate)
  }
  document.addEventListener('visibilitychange', wake)
  reduced.addEventListener('change', wake)
  return {
    set(focus, mate, children, namedChildren, event) {
      this.setPlan(waterways(focus, mate, children), namedChildren, event)
    },
    setPlan(next, namedChildren, event, selectedId = null) {
      visible = true
      plan = next
      halfWidth = plan.halfWidth ?? extent.x
      plan.junctions.forEach((lake, i) => {
        lake.branch = i + 1
      })
      uniforms.selected.value =
        plan.junctions.find((lake) => lake.mate.id === selectedId)?.branch ?? 0
      const tag = JSON.stringify(plan.routes.map((r) => r.person.id))
      if (tag !== sceneTag) rotation = -0.08
      sceneTag = tag
      const target = plan.routes.find((r) => r.person.id === event?.id)
      build(target?.person.id)
      outlet = !!target && !reduced.matches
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
          z: r.center(r.labelX),
        }))
      cameraFit()
      wake()
    },
    select(id) {
      uniforms.selected.value =
        plan.junctions.find((lake) => lake.mate.id === id)?.branch ?? 0
      renderer.render(scene, camera)
    },
    lakeAt(clientX, clientY) {
      const rect = canvas.getBoundingClientRect()
      const x = ((clientX - rect.left) / rect.width) * 2 - 1
      const y = 1 - ((clientY - rect.top) / rect.height) * 2
      scratch.set(x, y, 0).unproject(camera)
      const direction = camera.getWorldDirection(new T.Vector3())
      scratch.addScaledVector(direction, -scratch.y / direction.y)
      group.worldToLocal(scratch)
      return plan.junctions.find(
        (j) => j.paired && scoreLake(scratch.x, scratch.z, j) <= 0,
      )?.mate.id
    },
    resize: cameraFit,
    rotate(amount) {
      rotation = clamp(rotation + amount, -0.46, 0.46)
      cameraFit()
    },
    hide() {
      visible = false
      cancelAnimationFrame(frame)
    },
  }
}
