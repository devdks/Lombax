import {
  Color, IcosahedronGeometry, Mesh, PerspectiveCamera, Scene,
  ShaderMaterial, Vector2, WebGLRenderer,
} from 'three'

// Displace the same point identically across adjacent facets, including at the seam.
function nucleus(seed) {
  const shape = new IcosahedronGeometry(1, 15)
  const vertices = shape.getAttribute('position')
  for (let i = 0; i < vertices.count; i++) {
    const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i)
    let r = 1
    for (const frequency of [3, 7, 16, 29]) {
      r += Math.sin(x * frequency + seed) * Math.sin(y * frequency - seed * 3)
        * Math.cos(z * frequency + seed * 2) * .85 / frequency
    }
    vertices.setXYZ(i, x * r, y * r * .8, z * r * .86)
  }
  return shape
}

const vertexShader = /* glsl */ `
  varying vec3 surface;
  void main() {
    surface = (modelViewMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * vec4(surface, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  varying vec3 surface;
  uniform vec3 tint;
  uniform vec2 sun;
  uniform float opacity;
  void main() {
    vec3 n = normalize(cross(dFdx(surface), dFdy(surface)));
    vec3 light = normalize(vec3(sun, 0.34));
    float diffuse = max(dot(n, light), 0.0);
    float ice = pow(max(dot(n, normalize(light - normalize(surface))), 0.0), 9.0);
    float rim = pow(1.0 - clamp(dot(n, -normalize(surface)), 0.0, 1.0), 3.0);
    vec3 color = vec3(0.008) + tint * (0.036 + rim * 0.23)
      + mix(tint, vec3(1.0), 0.56) * (diffuse * diffuse * 0.7 + ice);
    gl_FragColor = vec4(color, opacity);
    #include <colorspace_fragment>
  }
`

export function createSpace(canvas, projects) {
  if (!canvas.getContext('webgl2', { alpha: true, antialias: true })) return null
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6))
  renderer.setClearColor(0, 0)
  const scene = new Scene()
  const distance = 1900
  const camera = new PerspectiveCamera(40, 1, 10, 2400)
  camera.position.z = distance

  const bodies = projects.map((project, index) => {
    const uniforms = {
      tint: { value: new Color(project.color) },
      sun: { value: new Vector2(-Math.cos(project.heading), Math.sin(project.heading)) },
      opacity: { value: 1 },
    }
    const material = new ShaderMaterial({ uniforms, vertexShader, fragmentShader, transparent: true })
    const body = new Mesh(nucleus(index * 2.4 + 1), material)
    scene.add(body)
    return body
  })

  let width = 0
  let height = 0
  function resize(w, h) {
    if (!w || !h || (w === width && h === height)) return
    width = w
    height = h
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = 2 * Math.atan(h / (2 * distance)) * 180 / Math.PI
    camera.updateProjectionMatrix()
  }

  function draw(projects, time, lookX, lookY) {
    projects.forEach((project, index) => {
      const body = bodies[index]
      body.visible = project.visible
      if (!body.visible) return
      const z = project.depth + project.reveal * 225
      const scale = (distance - z) / distance
      body.position.set((project.x - width / 2) * scale, (height / 2 - project.y) * scale, z)
      body.rotation.set(time * .12 + index, time * .15 + lookX * .3, -project.heading + lookY * .3 + index)
      body.scale.setScalar(project.r * scale * .32)
      body.material.uniforms.opacity.value = project.alpha
    })
    renderer.render(scene, camera)
  }

  return { resize, draw }
}
