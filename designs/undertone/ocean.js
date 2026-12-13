import * as THREE from 'three'
import { jellyfish } from './jellyfish.js'

const common = /* glsl */ `
uniform float t, kind, beat, ribs;
uniform vec3 bellShape;
uniform vec2 pluck;
uniform vec3 waves, cool, warm, edge;
const float TAU = 6.2831853;
float pulse(float d) {
  vec3 delta = (waves - d) * 5.;
  return min(1.,dot(exp(-delta*delta), vec3(1.)));
}
float hash(vec2 p) {
  vec3 v = fract(p.xyx * vec3(.1031, .1030, .0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x+v.y)*v.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
             mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`

// A single rim function keeps the trailing filaments attached through each contraction.
const anatomy = /* glsl */ `
varying vec2 v;
varying vec3 pos;
float breathe() { return sin(t*1.52+.45*sin(t*1.52))*.062-beat*.122; }
vec3 dome(float a, float h) {
  float scallop = cos(a*ribs);
  float q = h * bellShape.z;
  float rim = pow(h, 6.);
  float r = sin(q)*bellShape.x;
  r *= 1. + breathe()*h + .014*sin(3.*a+1.4*t)*h
    + (.012*h+.045*rim)*scallop + .012*rim*sin(a*ribs*4.+t);
  float y = (cos(q)-.1)*bellShape.y;
  y += (1.-h)*(-breathe()) + h*(.075*sin(a*3.+t)+.04*cos(5.*a-t))
    + rim*(.082*scallop+.027*sin(a*ribs*4.+t));
  if (kind==3.) {
    // Eight cupped petals, each with a luminous eye at the end.
    r *= 1.+.18*scallop*h*h;
    y += h*h*(.27*scallop+.16*sin(a*8.+t*1.6));
  } else if (kind==4.) {
    // A pinched waist opens into a second fluted skirt.
    r *= 1.-.33*exp(-pow(abs(h-.73)*8.,2.))+.34*rim;
    y += .18*rim*scallop;
  }
  return vec3(r*cos(a), y, r*sin(a));
}
void place(vec3 p) {
  v=uv;
  pos=(modelViewMatrix*vec4(p,1.)).xyz;
  gl_Position=projectionMatrix*vec4(pos,1.);
}
`
const bellVertex =
  anatomy +
  /* glsl */ `
void main() { place(dome(uv.x*TAU,uv.y)); }
`

const bellFragment = /* glsl */ `
varying vec2 v;
varying vec3 pos;
uniform float lining;
float line(float x, float w) {
  return 1.-smoothstep(0.,w+fwidth(x),abs(fract(x+.5)-.5));
}
void main() {
  vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
  vec3 eye=normalize(-pos);
  float rim=1.-abs(dot(normal,eye));
  float h=v.y;
  float a=v.x*ribs;
  vec2 p=vec2(a,h*8.);
  float cells=noise(p*2.7+.3*sin(t*.4+p));
  float grain=noise(p*24.);
  float ripples=sin((cells-.5)*5.+a*TAU*3.+h*31.)*.5+.5;
  float wale=cos(TAU*a+.28*sin(h*12.+a*TAU+t*.5))*.5+.5;
  float lace=a+.055*sin(h*17.+t*.55+a*TAU)+.037*(cells-.5);
  float split=.24*pow(abs(sin(h*9.5)),.8);
  float veins=line(lace,.034)+.55*(line(lace+split,.014)+line(lace-split,.014));
  veins *= smoothstep(.08,.44,h);
  float fringe=smoothstep(.72,1.,h);
  float threads=line(5.*lace+cells*.38,.065)*fringe;
  float seam=line(2.*h-.06*cells*fringe,.027)*fringe;
  vec2 speck=vec2(a*7.,h*49.);
  vec2 id=floor(speck);
  float pearls=(1.-smoothstep(.07,.26,length(fract(speck)-.5)))
    * step(.74,hash(id))*smoothstep(.26,.65,h);
  float iridescence=.5+.5*sin(h*17.+1.4*rim+3.*cells+2.*sin(v.x*TAU*3.+t*.23));
  vec3 ink=mix(cool,warm,.16+.55*iridescence);
  float light=pow(max(0.,dot(normal,normalize(vec3(-.43,.68,.59)))),6.);
  vec3 col=ink*(.16+.2*grain+.13*ripples+.27*wale);
  col+=edge*(pow(rim,2.)*.93+light*(.28+cells*.44)+.12*fringe);
  col+=mix(edge,warm,wale)*pow(wale,6.)*.23;
  col+=mix(warm,vec3(1.),.43)*(veins*(.25+.46*h)+threads*.72+pearls*.86+seam*.62);
  col+=edge*1.15*smoothstep(.97,.998,h);
  col+=warm*pow(1.-h,3.)*.92;
  if(kind==3.) {
    vec2 eyelet=vec2(fract(a+.5)-.5,(h-.78)*1.6);
    float ring=length(eyelet);
    col+=edge*(1.-smoothstep(.0,.032,abs(ring-.19)));
    col+=warm*1.23*(1.-smoothstep(.02,.13,ring));
  } else if(kind==4.) {
    float comb=line(a,.18)*line(22.*h-t*.8,.21)*smoothstep(.13,.41,h);
    col+=edge*(comb+.48*line(1.7*(h-.73),.032));
  }
  col+=pulse(h*.6)*(vec3(.22)+warm*.56);
  float arc=cos(TAU*(v.x-pluck.x));
  col+=smoothstep(.88,1.,arc)*pluck.y*(.43+.64*veins)*edge;
  float alpha= .35+.38*rim+.17*wale+.29*veins+.3*fringe+.32*pearls;
  if(lining>.5) { col*=.83; alpha*=.76; }
  gl_FragColor=vec4(col,min(1.,alpha));
}
`

const trailVertex =
  anatomy +
  /* glsl */ `
attribute vec4 strand;
varying float seed, travel;
void main(){
  float a=strand.x, len=strand.y, width=strand.z;
  seed=strand.w;
  float s=uv.y, side=uv.x*2.-1.;
  float d=s*len, u=t*.83-d*1.86+seed*3.;
  vec3 root=dome(a,1.);
  vec3 radial=vec3(cos(a),0,sin(a)), tangent=vec3(-sin(a),0,cos(a));
  vec3 p;
  #ifdef FRILL
    p=root*vec3(.23,.18,.23)+vec3(0,.35,0);
    float curl=a+1.58*d+.5*sin(u+2.*a);
    vec3 fold=vec3(cos(curl),0,sin(curl));
    float lobe=sin(d*10.+2.*sin(d*3.-t)+a+t);
    float flare=width*(.32+.78*pow(1.-s,.47))*(.84+.16*lobe);
    p+=radial*(.16*sin(d*2.+t+a)+.18*s)+tangent*.19*sin(u);
    float pleat=d*19.+2.6*sin(4.*d+a-t)+side*2.+t*1.4;
    p+=fold*side*flare*(1.+.093*sin(pleat*2.));
    p+=vec3(-fold.z,0,fold.x)*flare*(lobe*.57+sin(pleat)*side*side*.48);
    p.y+=side*.042*sin(2.*pleat);
    if(kind==3.) p+=radial*(.77*sin(s*3.14));
    if(kind==4.) {
      float twist=a+d*2.-t*.62;
      p+=vec3(cos(twist),0,sin(twist))*.48*smoothstep(0.,.9,d);
    }
    travel=.38+d*.36;
  #else
    p=root;
    p+=radial*(.36*sin(d*1.33+seed*7.-t*.62)+.55*sin(d*.91+seed*2.))*smoothstep(0.,1.4,d);
    p+=tangent*(.28*sin(u+a)+.16*cos(3.2*d-t+a))*smoothstep(0.,1.,d);
    p+=radial*.036*sin(9.*d+a-t)*s;
    if(kind==3.) {
      float bead=pow(.5+.5*cos(s*88.),5.);
      width+=.046*bead;
      p+=tangent*.12*sin(d*7.-t)*smoothstep(0.,.6,d);
    }
    if(kind==4.) p+=tangent*.46*sin(d*1.7-t*.5)*smoothstep(0.,.7,d);
    travel=.6+d*.36;
  #endif
  p.y-=d;
  p.x+=(.41*sin(d*1.17-t*.54)+.47*sin(a*2.+d*.55+t*.33)-.18*d)*smoothstep(0.,2.8,d);
  p.z+=(.48*cos(u*.57+a)+.29*sin(2.*d-t))*smoothstep(0.,2.,d);
  p.y+=.13*sin(u)*s;
  place(p);
  #ifndef FRILL
    pos.x+=width*side*(1.-s*.84);
    gl_Position=projectionMatrix*vec4(pos,1.);
  #endif
}
`
const trailFragment = /* glsl */ `
varying float seed, travel;
varying vec2 v;
varying vec3 pos;
void main(){
  float fade=(1.-smoothstep(.43,1.,v.y))*smoothstep(-13.,-7.5,pos.z);
  float side=abs(v.x*2.-1.);
  float wave=pulse(travel);
  vec3 color=mix(cool,warm,seed);
  #ifdef FRILL
    vec3 normal=normalize(cross(dFdx(pos),dFdy(pos)));
    float rim=1.-abs(dot(normal,normalize(pos)));
    float lace=noise(v*vec2(12.,102.)+t*.24);
    float silk=sin(v.x*116.+lace*3.+v.y*20.)*.5+.5;
    float hem=smoothstep(.74,.99,side);
    color=mix(warm,cool,.5+.42*sin(seed*5.+v.y*12.+t*.53));
    color=color*(.66+.48*lace+.18*silk)+edge*(.6*rim+.37*hem);
    float power=.13+.33*rim+.37*hem+.18*silk+.23*lace;
  #else
    float pearls=pow(.5+.5*sin(v.y*300.+seed*40.-t*3.),12.);
    if(kind==3.) pearls=pow(.5+.5*cos(v.y*88.),5.);
    color+=edge*(.14+.7*pearls);
    float power=(1.-side*side)*(.48+seed*.51);
  #endif
  gl_FragColor=vec4(color+wave*(edge*.57+.22),fade*(power+.24*wave));
}
`

const seaFragment = /* glsl */ `
varying vec2 v;
uniform float aspect;
void main() {
  vec2 p=(v-vec2(.57,.72))*vec2(aspect,1.);
  float light=exp(-length(p*vec2(1.4,1.)) * 2.8);
  float shaft=(v.x-.63)*aspect/(1.65-v.y);
  float rays=noise(vec2(shaft*17.+t*.09,t*.07))*.66+noise(vec2(shaft*39.,t*.11))*.34;
  float sun=exp(-length((p-vec2(.12,.44))*vec2(1.13,1.))*2.4);
  vec3 sea=vec3(.005,.016,.061)+cool*(light*.16+sun*(.12+rays*.57));
  sea+=edge*pow(sun,2.)*(rays*.52)+warm*.043*light;
  sea+=(hash(gl_FragCoord.xy)-.5)*.021;
  gl_FragColor=vec4(sea,1.);
}
`

export function ocean(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: false })
  const finish = waterGlow(renderer)
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60)
  camera.position.z = 9
  const scene = new THREE.Scene()
  const animal = new THREE.Group()
  scene.add(animal)
  const uniforms = {
    kind: { value: 0 },
    ribs: { value: 0 },
    bellShape: { value: new THREE.Vector3() },
    t: { value: 0 },
    beat: { value: 0 },
    aspect: { value: 1 },
    pluck: { value: new THREE.Vector2() },
    waves: { value: new THREE.Vector3(-10, -10, -10) },
    cool: { value: new THREE.Vector3() },
    warm: { value: new THREE.Vector3() },
    edge: { value: new THREE.Vector3() },
  }
  function layer(parent, geometry, vertex, fragment, options = {}) {
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: common + vertex,
      fragmentShader: common + fragment,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      ...options,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.frustumCulled = false
    mesh.renderOrder = parent.children.length
    parent.add(mesh)
    return mesh
  }
  const sea = layer(
    scene,
    new THREE.PlaneGeometry(2, 2),
    'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
    seaFragment,
    { transparent: false, blending: THREE.NoBlending },
  )
  sea.renderOrder = -2
  const bell = new THREE.PlaneGeometry(1, 1, 384, 100)
  // UV direction runs from crown to rim, with the outward normal on the front.
  function shell(lining) {
    layer(animal, bell, bellVertex, bellFragment, {
      uniforms: { ...uniforms, lining: { value: Number(lining) } },
      side: lining ? THREE.BackSide : THREE.FrontSide,
      blending: THREE.NormalBlending,
    })
  }
  shell(true)
  function trails(frill) {
    const geo = new THREE.InstancedBufferGeometry().copy(
      new THREE.PlaneGeometry(1, 1, frill ? 18 : 1, frill ? 308 : 154),
    )
    const capacity = Math.max(...jellyfish.map((fish) => (frill ? fish.arms : fish.hairs)))
    const strands = new THREE.InstancedBufferAttribute(new Float32Array(4 * capacity), 4)
    geo.setAttribute('strand', strands)
    layer(animal, geo, trailVertex, trailFragment, {
      defines: frill ? { FRILL: 1 } : {},
      side: THREE.DoubleSide,
      forceSinglePass: true,
      blending: frill ? THREE.NormalBlending : THREE.AdditiveBlending,
    })
    return geo
  }
  const hair = trails(false),
    arms = trails(true)
  shell(false)
  const random = (i) => (((Math.sin(i * 12.9898 + 9.4) * 43758.5453) % 1) + 1) % 1
  function select(kind) {
    uniforms.kind.value = kind
    const fish = jellyfish[kind]
    uniforms.ribs.value = fish.ribs
    uniforms.bellShape.value.fromArray(fish.bell)
    const palette = fish.palette
    for (const [i, key] of ['cool', 'warm', 'edge'].entries()) uniforms[key].value.fromArray(palette[i])
    for (const geo of [hair, arms]) {
      const frill = geo === arms
      const count = (geo.instanceCount = frill ? fish.arms : fish.hairs)
      const strand = geo.getAttribute('strand')
      for (let i = 0; i < count; i++) {
        const length = frill ? (2.55 + random(i) * 2.65) * fish.length : 1.1 + random(i + 55) * 6.8
        const width = frill ? fish.width : 0.005 + random(i + 12) ** 4 * 0.022
        strand.setXYZW(i, ((i + 0.32 * random(i + 9)) * Math.PI * 2) / count, length, width, random(i + 32))
      }
      strand.needsUpdate = true
    }
  }

  const dust = new THREE.BufferGeometry()
  const points = new Float32Array(3 * 1700)
  for (let i = 0; i < points.length; i++) points[i] = random(i)
  dust.setAttribute('position', new THREE.BufferAttribute(points, 3))
  const motes = new THREE.Points(
    dust,
    new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      vertexShader:
        common +
        `
      varying float b;
      void main(){
        float z=position.z;
        vec2 p=position.xy+vec2(.012*sin(t*.29+z*89.),t*(.004+.008*z));
        gl_Position=vec4(fract(p)*2.-1.,0.,1.);
        gl_PointSize=1.+pow(z,6.)*4.+pow(z,76.)*18.;
        b=(.08+.45*z)*(.67+.33*sin(t+position.x*121.));
      }`,
      fragmentShader:
        common +
        `
      varying float b;
      void main(){
        float r=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(edge,b*exp(-5.*r*r));
      }`,
    }),
  )
  motes.frustumCulled = false
  motes.renderOrder = -1
  scene.add(motes)
  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    camera.aspect = uniforms.aspect.value = w / h
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(2200000 / (w * h))))
    renderer.setSize(w, h, false)
    finish.resize(canvas.width, canvas.height)
  }
  resize()
  function draw(time, yaw, pitch, waves, beat, pluck) {
    uniforms.t.value = time
    uniforms.waves.value.fromArray(waves)
    uniforms.beat.value = beat
    uniforms.pluck.value.fromArray(pluck)
    const a = camera.aspect
    const scale = Math.min(1.04, a * 1.29)
    animal.scale.setScalar(scale)
    animal.position.set(
      Math.min(0.94, Math.max(0.06, (a - 0.68) * 0.96)),
      0.72 + 0.08 * Math.sin(time * 1.52) + beat * 0.065 + (1 - scale) * 0.8,
      0,
    )
    animal.rotation.set(
      -0.31 + pitch + 0.06 * Math.sin(time * 0.51),
      yaw + 0.08 * time,
      -Math.min(0.38, a * 0.35) + 0.08 * Math.cos(time * 0.41),
      'ZXY',
    )
    finish.render(scene, camera)
  }
  return { resize, select, draw }
}

// Scatter the brightest light into nearby water. Only the sharp image needs full resolution.
function waterGlow(renderer) {
  const full = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, samples: 4 })
  const small = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false })
  const haze = small.clone()
  const step = new THREE.Vector2()
  const plane = new THREE.PlaneGeometry(2, 2)
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  function pass(source, code) {
    return new THREE.Mesh(
      plane,
      new THREE.ShaderMaterial({
        depthTest: false,
        depthWrite: false,
        uniforms: {
          source: { value: source.texture },
          glow: { value: small.texture },
          pixel: { value: step },
        },
        vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `
        uniform sampler2D source, glow;
        uniform vec2 pixel;
        varying vec2 v;
        void main(){ ${code} }
      `,
      }),
    )
  }
  const highlights = pass(
    full,
    `
    vec3 c=vec3(0.);
    for(int i=0;i<4;i++) {
      vec2 offset=vec2(i%2,i/2)-.5;
      c+=texture2D(source,v+offset*pixel*.5).rgb*.25;
    }
    gl_FragColor=vec4(max(c-.20,0.),1.);
  `,
  )
  function blur(source, axis) {
    return pass(
      source,
      `
      vec3 c=vec3(0.);
      for(int i=-7;i<=7;i++){
        float f=float(i);
        c+=texture2D(source,v+pixel*${axis}*f*1.65).rgb*exp(-f*f*.056);
      }
      gl_FragColor=vec4(c*.135,1.);
    `,
    )
  }
  const horizontal = blur(small, 'vec2(1.,0.)')
  const vertical = blur(haze, 'vec2(0.,1.)')
  const combine = pass(
    full,
    `
    vec3 c=texture2D(source,v).rgb;
    vec3 light=texture2D(glow,v).rgb;
    c+=light*(1.-c)*.82;
    c*=.98+.09*smoothstep(.04,.44,c);
    float shade=1.-smoothstep(.0,.32,v.y);
    c*=1.-shade*(.31+.42*(1.-smoothstep(.14,.43,v.x)));
    gl_FragColor=vec4(c,1.);
  `,
  )
  return {
    resize(w, h) {
      full.setSize(w, h)
      const x = Math.ceil(w / 4),
        y = Math.ceil(h / 4)
      small.setSize(x, y)
      haze.setSize(x, y)
      step.set(1 / x, 1 / y)
    },
    render(scene, eye) {
      renderer.setRenderTarget(full)
      renderer.render(scene, eye)
      renderer.setRenderTarget(small)
      renderer.render(highlights, camera)
      renderer.setRenderTarget(haze)
      renderer.render(horizontal, camera)
      renderer.setRenderTarget(small)
      renderer.render(vertical, camera)
      renderer.setRenderTarget(null)
      renderer.render(combine, camera)
    },
  }
}
