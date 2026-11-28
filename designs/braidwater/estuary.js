import * as T from 'three'
import { Water } from 'three/addons/objects/Water.js'

export function estuary(scene) {
  const sky = new T.Mesh(
    new T.SphereGeometry(84, 48, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
   varying vec3 ray;
   void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader: `
   varying vec3 ray;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
   float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);}
   void main(){
     vec3 n=normalize(ray);float a=atan(n.x,n.z);float y=n.y;
     vec3 color=mix(vec3(.90,.77,.60),vec3(.36,.60,.62),smoothstep(0.,.52,y));
     float field=n.x+.63*n.z;
     float haze=noise(vec2(field*5.,y*26.))*.55+noise(vec2(field*12.,y*63.))*.3+noise(vec2(field*24.,y*125.))*.15;
     color=mix(color,vec3(.95,.85,.70),smoothstep(.48,.84,haze)*.44);
     float sun=distance(n,normalize(vec3(-.38,.16,-1.)));
     color+=vec3(.22,.15,.06)*exp(-sun*6.)+vec3(.44,.33,.17)*(1.-smoothstep(.033,.036,sun));
     float ridge=.043+.029*sin(a*10.)+.017*sin(a*24.)+.007*sin(a*65.)+.002*sin(a*338.);
     color=mix(color,vec3(.59,.68,.61),1.-smoothstep(ridge-.004,ridge+.002,y));
     float forest=.012+.013*sin(a*16.)+.006*sin(a*42.)+.003*sin(a*180.)+.0015*sin(a*1150.);
     color=mix(color,vec3(.42,.56,.50),1.-smoothstep(forest-.001,forest+.001,y));
     gl_FragColor=vec4(color,1.);
     #include <colorspace_fragment>
   }`,
    }),
  )
  scene.add(sky)
  const N = 128,
    data = new Uint8Array(N * N * 4)
  const wave = (x, y) =>
    0.44 * Math.sin(x * 6 + y * 2 + 0.8 * Math.sin(y * 3)) +
    0.24 * Math.sin(x * 4 - y * 7) +
    0.15 * Math.cos(x * 13 + y * 7)
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = (i / N) * Math.PI * 2,
        y = (j / N) * Math.PI * 2,
        k = (j * N + i) * 4
      data[k] = 128 + (wave(x + 0.05, y) - wave(x - 0.05, y)) * 85
      data[k + 1] = 128 + (wave(x, y + 0.05) - wave(x, y - 0.05)) * 85
      data[k + 2] = 249
      data[k + 3] = 255
    }
  const normal = new T.DataTexture(data, N, N)
  normal.wrapS = normal.wrapT = T.RepeatWrapping
  normal.magFilter = T.LinearFilter
  normal.minFilter = T.LinearFilter
  normal.needsUpdate = true
  const water = new Water(new T.PlaneGeometry(130, 130), {
    waterNormals: normal,
    waterColor: 0x77aa93,
    sunColor: 0xffe4b3,
    sunDirection: new T.Vector3(-0.38, 0.31, -1).normalize(),
    textureWidth: 768,
    textureHeight: 512,
    distortionScale: 1.25,
    fog: true,
    clipBias: 0.001,
  })
  water.rotation.x = -Math.PI / 2
  water.material.uniforms.size.value = 17
  water.position.y = -0.005
  scene.add(water)
  return water
}
