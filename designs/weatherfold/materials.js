import * as T from 'three'
import { waterLevels } from './biomes.js'

const vary = `
varying vec3 site;
varying vec3 n;
uniform float progress, edge, time, night;
uniform float frost;
uniform vec3 moisture;
uniform vec4 disturbance;
uniform int biome;
float hash(vec2 p) {return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float band(float t, float width) {
  float aa=fwidth(t);
  return (1.-smoothstep(width,width+aa,abs(fract(t)-.5))) * (1.-smoothstep(.25,.85,aa));
}
float echo(vec2 pos) {
  float age=disturbance.z;
  float front=distance(pos,disturbance.xy)-age*1.62;
  return disturbance.w * (1.-smoothstep(.05,.20,abs(front)))
    * (.64+.36*cos(front*24.)) * (1.-smoothstep(.35,3.2,age));
}
vec3 air(vec3 c) {
  vec3 moon=c*vec3(.43,.54,.78)+vec3(.035,.041,.082);
  return mix(c,moon,night);
}
`

const vertex = `
varying vec3 site;
varying vec3 n;
void main() {
  site=position; n=normal;
  vec4 eye=modelViewMatrix*vec4(position,1.);
  gl_Position=projectionMatrix*eye;
}`

const sand = `
float p=site.y;
float sun=dot(normalize(n),normalize(vec3(mix(-.72,.72,night),.55,-.25)));
vec3 c=mix(vec3(.49,.245,.19),vec3(.98,.734,.47),smoothstep(-.12,.90,sun));
float contour=band(p*4.25+.06*sin(x*2.+z),.028);
float ripple=band(7.*z+2.3*x+1.8*sin(.9*x+z*.24)+.55*sin(z*1.8+x*.8),.082);
c+=vec3(.075,.066,.045)*contour + ripple*.038 + .019*sin(p*3.4);
float bases[3]; bases[0]=-6.2; bases[1]=.3; bases[2]=6.1;
for(int i=0;i<3;i++) {
  float damp=moisture[i]*exp(-dot(vec2(x-bases[i],z)*vec2(1.4,1.8),vec2(x-bases[i],z)));
  c=mix(c,vec3(.40,.30,.21),damp*.77);
}
c+=vec3(.28,.19,.093)*echo(vec2(x,z))*(.3+.7*hash(floor(vec2(x,z)*32.)));
`

const marsh = `
float h=site.y;
float level=-.72+progress*1.99;
float wet=1.-smoothstep(level,level+.38,h);
vec3 c=mix(vec3(.41,.44,.29),vec3(.73,.65,.45),smoothstep(.35,.98,n.y)*.8+.15*sin(x));
c=mix(c,vec3(.29,.395,.31),wet*.78);
c+=.065*band(h*8.,.042)+.03*sin(z*2.+x)+.022*sin(x*4.3+z*2.);
c+=vec3(.22,.25,.16)*echo(vec2(x,z))*.8;
`

const fell = `
float h=site.y;
float lit=dot(normalize(n),normalize(vec3(-.62,.76,-.29)));
float moss=.5+.5*sin(x*1.2+sin(z*2.1))*cos(z*.87+x*.33);
vec3 land=mix(vec3(.40,.40,.26),vec3(.67,.59,.38),moss);
land=mix(land,vec3(.39,.285,.26),smoothstep(.6,1.,sin(x*1.7+z*.67))*.54);
float footprint=.45+.18*sin(x*.56+z*.3)+.17*cos(z*1.13-x*.4)-.12*h+.07*sin(x*2.2+z)+.025*sin(z*5.+x);
float snow=smoothstep(progress-.04,progress+.045,footprint);
float chill=.54-.18*h+.24*sin(x*.8+z*1.3);
float hoar=frost*smoothstep(.54-.40*frost,.82-.25*frost,chill);
hoar *= 1.-disturbance.w*exp(-distance(site.xz,disturbance.xy)*3.)*(1.-smoothstep(.2,3.,disturbance.z));
snow=max(snow,hoar*.91);
vec3 c=mix(land,mix(vec3(.62,.71,.75),vec3(.95,.94,.855),lit),snow);
c*=.74+.33*lit;
c+=band(h*5.,.036)*.046;
c+=vec3(.14,.18,.12)*echo(site.xz);
`
const forest = `
float h=site.y;
float wet=clamp(progress*.75+exp(-abs(x-1.45*sin(z*.57)-.42*z)*1.3)*.44,0.,1.);
float slope=dot(normalize(n),normalize(vec3(-.65,.73,-.22)));
vec3 loam=mix(vec3(.28,.25,.12),vec3(.53,.48,.25),clamp(slope,0.,1.));
float moss=smoothstep(-.3,.58,sin(x*1.26+sin(z*.92))*cos(z*1.74+x*.38));
vec3 c=mix(loam,vec3(.34,.44,.17),moss*.76);
c=mix(c,c*vec3(.56,.71,.69),wet*.84);
c+=vec3(.06,.055,.014)*band(h*6.5,.035);
c+=vec3(.21,.18,.045)*echo(site.xz)*.5;
`
const reef = `
float h=site.y;
float shallow=smoothstep(-1.2,.6,h);
vec3 c=mix(vec3(.155,.48,.49),vec3(.58,.73,.57),shallow);
float grit=sin(x*9.+sin(z*4.)*.75)*cos(z*9.2-x*2.8);
c+=.035*grit+.05*band(h*6.,.074);
vec2 caustics=vec2(x,z)+vec2(sin(z*.9+time*.45),cos(x*.75-time*.38))*.58;
float light=min(abs(sin(caustics.x*2.8+caustics.y*.7)),abs(sin(caustics.y*2.5-caustics.x*.9)));
c+=vec3(.18,.27,.20)*(1.-smoothstep(.015,.15,light))*(.45+.55*shallow)*(1.-night*.82);
c+=vec3(.20,.19,.08)*echo(site.xz)*.54;
`

export function materials(id) {
  const tag = ['namib', 'mangrove', 'tundra', 'jungle', 'reef'].indexOf(id)
  const [low, rise] = waterLevels[id] ?? [0, 0]
  const uniforms = {
    night: { value: 0 },
    frost: { value: 0 },
    moisture: { value: new T.Vector3() },
    disturbance: { value: new T.Vector4(0, 0, 0, 0) },
    progress: { value: 0 },
    edge: { value: 5.7 },
    time: { value: 0 },
    biome: { value: tag },
  }
  const material = (fragment, vert = vertex) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader: vert,
      fragmentShader: vary + fragment,
      side: T.DoubleSide,
    })
  const terrain = material(`
    uniform sampler2D shade;
    void main(){
      float x=site.x,z=site.z;
      if(z>edge)discard;
      ${[sand, marsh, fell, forest, reef][tag]}
      c*=mix(vec3(1.),texture2D(shade,clamp(site.xz/64.+.5,0.,1.)).rgb,.46);
      c+=(hash(floor(site.xz*88.))-.5)*.032;
      gl_FragColor=vec4(air(c),1.);
    }`)
  const face = material(
    `
    varying float depth;
    void main(){
      float x=site.x, d=depth;
      float lay=d+.145*sin(.7*x+d*.7)+.14*sin(.29*x-d*.32);
      float lamina=band(lay*2.9+.12*sin(x*.9),.055);
      vec3 c;
      if(biome==0){
        c=mix(vec3(.77,.49,.32),vec3(.65,.385,.25),smoothstep(.17,.23,lay));
        c=mix(c,vec3(.55,.305,.225),smoothstep(.61,.65,lay));
        c=mix(c,vec3(.69,.42,.29),smoothstep(1.10,1.16,lay+.13*sin(x*.46)));
        c=mix(c,vec3(.48,.26,.21),smoothstep(1.63,1.67,lay));
        c=mix(c,vec3(.40,.20,.18),smoothstep(2.75,2.84,lay));
        float bedding=lay*2.4+.18*sin(x*.34+lay*.9)+.10*x;
        c+=.024*sin(bedding*6.28)+.017*sin(lay*15.)+band(bedding,.065)*.052;
        float bases[3]; bases[0]=-6.2; bases[1]=.3; bases[2]=6.1;
        for(int i=0;i<3;i++){
          float caught=moisture[i];
          vec2 delta=vec2((x-bases[i])/1.4,(d-.34)/.83);
          float footprint=(1.-smoothstep(.1,1.,length(delta)/max(.02,sqrt(caught))))*caught;
          c=mix(c,vec3(.18,.28,.26),footprint*step(edge,1.));
        }
      }else if(biome==1){
        c=mix(vec3(.31,.34,.235),vec3(.115,.21,.20),smoothstep(0.,3.,d));
        c+=.033*sin(lay*7.)+.025*sin(lay*17.)+lamina*.05;
      }else if(biome==3){
        c=mix(vec3(.29,.27,.14),vec3(.48,.27,.16),smoothstep(.12,.45,lay));
        c=mix(c,vec3(.24,.19,.15),smoothstep(1.6,2.9,lay));
        float litter=(1.-smoothstep(.05,.24,d))*(.28+.72*progress);
        c=mix(c,vec3(.20,.23,.115),litter);
        c+=.06*band(lay*2.1,.06)+.028*sin(lay*17.);
      }else if(biome==4){
        c=mix(vec3(.53,.63,.55),vec3(.22,.39,.41),smoothstep(.15,2.4,d));
        float rubble=sin(x*13.+site.z*10.)*sin(d*21.+sin(x*6.));
        c+=.12*smoothstep(.09,.85,rubble)+.044*sin(lay*15.)+lamina*.058;
      }else{
        float thaw=.14+progress*(1.28+.20*sin(x*.66));
        float ice=smoothstep(thaw,thaw+.045,d);
        vec3 peat=mix(vec3(.33,.27,.23),vec3(.20,.21,.205),smoothstep(.05,.65,d));
        vec3 frozen=mix(vec3(.345,.39,.43),vec3(.48,.62,.64),.5+.5*sin(lay*3.));
        float lens=band(lay*1.17+.15*sin(x*1.2),.086)*smoothstep(-.6,.55,sin(x*.43+lay*.72));
        frozen+=vec3(.23,.25,.22)*lens;
        c=mix(peat,frozen,ice)+lamina*.05;
      }
      float floorBand=site.y+.035*sin(x*.6+site.z*.45);
      c+=.10*echo(site.xz)*(1.-smoothstep(.04,.5,d));
      c=mix(c,c*.62,1.-smoothstep(-2.21,-2.14,floorBand));
      c+=vec3(.12,.1,.075)*(1.-smoothstep(.026,.045,abs(floorBand+2.37)));
      c+=(hash(floor(vec2((x+site.z)*85.,site.y*65.)))-.5)*.055;
      gl_FragColor=vec4(air(c),1.);
    }`,
    vertex
      .replace(
        'void main()',
        'attribute float burial; varying float depth; void main()',
      )
      .replace('site=position;', 'depth=burial; site=position;'),
  )

  // The water shares the sampled bed elevation, including at the section face.
  const waterVert = vertex
    .replace(
      'void main()',
      'uniform float progress; varying float bed; void main()',
    )
    .replace(
      'site=position;',
      `bed=position.y; site=position; site.y=${low.toFixed(3)}+${rise.toFixed(3)}*progress;`,
    )
    .replace('vec4(position,1.)', 'vec4(site,1.)')
  const water = material(
    `
    varying float bed;
    void main(){
      float d=site.y-bed;
      if(site.z>edge || d<0. || (biome==2 && progress<.17)) discard;
      float x=site.x,z=site.z;
      vec3 deep=biome==1?vec3(.09,.38,.395):vec3(.25,.41,.46);
      vec3 shoal=biome==1?vec3(.49,.74,.63):vec3(.67,.78,.77);
      vec3 c=mix(shoal,deep,smoothstep(0.,1.15,d));
      if(biome==3) c=mix(vec3(.40,.64,.52),vec3(.10,.30,.27),smoothstep(.03,.68,d));
      float side=x+4.7-1.65*sin(z*.43)-.7*sin(z*.82);
      float lane=side*13.+1.8*sin(z*2.2+side*2.)+.68*sin(z*4.-time*.65);
      float filament=1.-smoothstep(.08,.38+fwidth(lane),abs(sin(lane)));
      float drift=sin(z*3.6-time*1.6+side*6.+sin(side*8.));
      float calm=sin(z*15.+.7*sin(x*2.7-time*.42)+x*2.3);
      float ripples=biome==1?filament*smoothstep(.18,.92,drift):smoothstep(.84,.97,calm)*smoothstep(.2,.9,sin(x*4.-time*1.3+z*2.));
      if(biome==3){
        float channel=x-1.45*sin(z*.57)-.42*z;
        ripples=band(channel*8.+.5*sin(z*3.),.075)*smoothstep(.35,.95,sin(z*7.+channel*5.-time*(1.7+progress*4.)));
      }
      c+=vec3(.19,.205,.17)*ripples*(biome==2?1.-frost:1.);
      if(biome==2) {
        float ice=frost*(.68+.22*sin(x*2.+sin(z*2.4)));
        float split=sin(x*2.5+z*3.4+1.2*sin(z*3.3))*sin(z*4.1-x*2.);
        float chip=disturbance.w*(1.-smoothstep(.2,3.4,disturbance.z))
          *(1.-smoothstep(.3,.92,distance(site.xz,disturbance.xy)+split*.22));
        ice*=1.-chip*.9;
        c=mix(c,vec3(.66,.76,.80)+.12*band(split*1.7,.045),ice);
      }
      c=mix(c,vec3(.88,.95,.88),echo(site.xz)*.65);
      c+=.024*sin(z*3.4+side*.5-time*.3);
      c=mix(c,vec3(.88,.88,.72),(1.-smoothstep(.012,.063,d))*.7);
      float opacity=1.;
      if(biome==1) {
        opacity=mix(.52,.91,smoothstep(.15,1.22,d));
        if(edge<1.) opacity=min(opacity,mix(.27,.94,smoothstep(.02,1.8,edge-z)));
      }
      gl_FragColor=vec4(air(c),opacity);
    }`,
    waterVert,
  )
  water.transparent = true
  water.depthWrite = false
  return { uniforms, terrain, face, water }
}
