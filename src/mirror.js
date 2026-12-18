import * as T from 'three'
import {TAU,smooth,mix,rng,CIVS,worldMeta} from './core.js'
import {Batch,pbr,halo,line,dispose,sub} from './shape.js'
import {person,stride} from './people.js'
import {Geography} from './geography.js'
import {terrain,clouds,makeAtmosphere} from './surface.js'
import {climateOf,declination} from './climate.js'

// A pocket universe in a brass instrument. It uses the speaker's own world
// mesh, sky and species. The scene shares the renderer with the live game.
const gold=0xffc982,copper=0xa15b38,pearl=0xfff1bc,ink=0x263552,azure=0x72f5ec
const identity=new T.Matrix4()
function ring(group,r,t,color,sweep=TAU){
  const mesh=new T.Mesh(new T.TorusGeometry(r,t,8,144,sweep),pbr({color,metalness:.7,roughness:.27,emissive:color,emissiveIntensity:.135}))
  group.add(mesh)
  return mesh
}
function instrument(parent,r,index){
  const group=new T.Group()
  parent.add(group)
  const color=[gold,azure,0xe4bbff][index]
  ring(group,r,index?.009:.017,color)
  ring(group,r-.042,.003,color)
  if(index!==2)ring(group,r+.024,.0032,pearl)
  const b=new Batch()
  const count=index?96:144
  for(let i=0;i<count;i++){
    const a=i*TAU/count
    const f=new T.Matrix4().makeRotationZ(a)
    const prime=i%(count/12)===0
    const w=prime?.093:i%3===0?.032:.015
    b.add('box',prime?pearl:gold,f,0,r-.015,0,prime?.014:.005,w,.016,0,prime?'shine':'metal')
    if(!prime)continue
    b.add('gem',color,f,0,r+.065,0,.079,.144,.072,0,'metal')
    b.add('gem',pearl,f,0,r+.07,.037,.034,.071,.018,0,'shine')
  }
  for(let i=0;i<4;i++){
    const f=new T.Matrix4().makeRotationZ(i*TAU/4)
    const a=.085+i*.021
    b.add('sphere:12',i===1?0xeeeeff:ink,f,0,r,0,a,a,a,0,'metal')
    const s=halo(color,.35,.87)
    s.position.set(0,r,.014).applyMatrix4(f)
    group.add(s)
  }
  b.finish(group,false)
  return group
}
function dais(parent){
  const floor=new T.Group()
  parent.add(floor)
  floor.position.y=-1.67
  const b=new Batch()
  b.add('cyl:128',0x162442,identity,0,-.076,0,4.8,.15,4.8,0,'metal')
  for(const [d,col,h] of [[4.82,copper,.028],[4.74,gold,.042],[4.32,gold,.018],[3.84,azure,.021],[2.74,gold,.02],[1.98,azure,.023]]){
    b.add('torus:144:0.002',col,identity,0,.013,0,d,h*270,d,0,col===azure?'shine':'metal')
  }
  for(let i=0;i<48;i++){
    const f=sub(identity,0,0,0,TAU*i/48)
    b.add('gem',i%4?0xc79769:pearl,f,0,.021,2.262,.07,.035,i%4?.08:.28,0,'metal')
    b.add('box',gold,f,0,.018,1.69,.009,.007,.58,0,'metal')
  }
  b.finish(floor,false)
  return floor
}
function filaments(parent){
  const group=new T.Group()
  parent.add(group)
  for(const side of [-1,1]){
    for(let i=0;i<12;i++){
      const points=[]
      for(let j=0;j<76;j++){
        const f=j/75,d=1.2+f*4.82
        points.push(new T.Vector3(side*d,Math.sin(i*.5+f*4.4)*(.14+f*1.14)+.2-f*.41,-2+Math.cos(f*3+i*.27)*.8))
      }
      const arc=line(points,i%3?0xa6a3f7:gold,i%3?.16:.4)
      arc.material.blending=T.AdditiveBlending
      group.add(arc)
    }
  }
  return group
}
function stars(scene,random){
  const g=new T.BufferGeometry()
  const pos=[],colors=[],seed=[]
  for(let i=0;i<3500;i++){
    const theta=TAU*random()
    const rr=1+random()**1.6*6
    const z=(random()-.6)*4.1
    const size=i%11?.022:.089
    const tone=new T.Color([0xf6c490,0xef96ec,0x6ce3ff,0xfff5ba][i%4]).multiplyScalar(.53+.58*random())
    colors.push(tone.r,tone.g,tone.b)
    pos.push(rr*Math.cos(theta),rr*Math.sin(theta),z)
    seed.push(theta,rr,z,size)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('seed',new T.Float32BufferAttribute(seed,4))
  const uniforms={time:{value:0},collapse:{value:0},lens:{value:1}}
  const star=new T.Points(g,new T.ShaderMaterial({
    vertexShader:[
      'attribute vec3 color; attribute vec4 seed; varying vec3 tint;uniform float time,collapse,lens;',
      'void main(){',
      ' float f=clamp((collapse-seed.y*.052)*1.57,0.,1.);',
      ' float ang=seed.x+time*.037+(f*f)*5.;',
      ' float d=seed.y*(1.-f);',
      ' vec3 p=vec3(d*cos(ang),d*sin(ang),seed.z*(1.-f));',
      ' vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;',
      ' gl_PointSize=clamp(seed.w*lens/max(.14,-v.z),1.85,45.);',
      ' tint=color*(.66+.3*sin(time*1.9+seed.x*5.132+seed.z*39.))*(1.-smoothstep(.89,1.,f));',
      '}'
    ].join('\n'),
    fragmentShader:[
      'varying vec3 tint;void main(){',
      ' vec2 p=abs(gl_PointCoord-.5)*2.;float q=length(p);',
      ' float b=exp(-q*4.)+exp(-min(p.x,p.y)*17.)*(1.-smoothstep(.07,1.,q));',
      ' gl_FragColor=vec4(tint,b);',
      '#include <colorspace_fragment>','}'
    ].join('\n'),
    blending:T.AdditiveBlending,uniforms,transparent:true,depthWrite:false
  }))
  star.frustumCulled=false
  scene.add(star)
  return uniforms
}
function chamber(scene,k){
  const b=new Batch(),random=rng(k)
  for(let i=0;i<36;i++){
    const theta=(.5+i)*TAU/36
    const d=6+random()*2
    const f=sub(identity,Math.sin(theta)*d,-2.6-random()*3,-Math.cos(theta)*d,theta)
    const size=.19+.29*random()
    const h=random()*4+3.4
    b.add('gem',i%2?0x313954:0x285177,f,0,0,0,size,h,size,[.132,.6,.1],'metal')
    b.add('gem',i%2?0xfbd794:0x74e8ed,f,0,h*.5+.12,0,size*.13,.17,size*.13,0,'shine')
  }
  b.finish(scene,false)
}
const at=new T.Vector3()
export class Mirror{
  constructor(game,u,a){
    this.view=game.view
    this.anim=game.prefs.motion
    this.a=a
    const c=u.civs[a.id],meta=worldMeta(u.seed,c.home,c.homeIx)
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(34,1,.028,55)
    const set=this.set=new T.Group()
    this.scene.add(set)
    const random=rng(a.evidence)
    this.stars=stars(this.scene,random)
    this.filaments=filaments(set)
    this.dais=dais(set)
    chamber(set,a.evidence)
    const body=this.body=person(2+(a.avatar%12),a.avatar,a.id,17,false)
    set.add(body)
    this.device=new T.Group()
    set.add(this.device)
    this.rings=[1.28,1.071,.95].map((r,i)=>instrument(this.device,r,i))
    const glare=halo(0xfaaf70,.93,1)
    this.rings[0].add(glare)
    glare.position.set(0,1.28,.13)
    this.orb=new T.Group()
    set.add(this.orb)
    const geo=new Geography(meta,false)
    this.base=climateOf(meta)
    this.map=terrain(geo,this.orb,79)
    this.map.season.value=declination(this.base,u.t)
    if(this.base.vapour)this.clouds=clouds(geo,this.orb)
    const air=makeAtmosphere(this.orb,meta.biome)
    air[0].uniforms.strength.value=1;air[1].uniforms.strength.value=.72
    this.nimbus=halo(CIVS[a.id].color,5.48,.68)
    this.nimbus.position.z=-.67
    this.orb.add(this.nimbus)
    this.beacon=halo(0xb6e6ff,3.4,.56)
    this.beacon.position.set(0,.23,-1.6)
    this.set.add(this.beacon)
    const beam=this.beam=halo(0xf3d2a6,1.2,.76)
    this.set.add(beam)
    const key=new T.DirectionalLight(0xffe2bb,2.78)
    key.position.set(-2.1,3.15,4.5)
    const rim=new T.DirectionalLight(0x92d9ff,3.17)
    rim.position.set(2,1.7,-2)
    const back=new T.DirectionalLight(0xfcadf2,2.1)
    back.position.set(-4,.35,-3)
    this.light=new T.PointLight(azure,1.25,3.5,1.52)
    this.scene.add(new T.HemisphereLight(0xffefee,0xe9bdcf,1.19),key,rim,back,this.light)
  }
  render(playhead,seconds,phase){
    const {view:v,scene,camera,body,device,orb}=this
    if(v.lost)return
    const renderer=v.renderer
    const time=this.anim?seconds:0
    const choice=phase!=='story'
    const aspect=v.w/v.h
    const wide=aspect>1.22&&v.w>784
    const t=this.anim?playhead:playhead<8?4:playhead<14?12:19
    const reveal=smooth(7.1,10.62,t)
    const close=smooth(13.5,17.62,t)
    const pull=smooth(20,25,t)
    const end=this.a.intent==='seal'
    const shut=end?smooth(26.6,33,t):0
    const tx=choice&&wide?.895:0
    const state=choice?1:0
    this.slide=mix(this.slide??tx,tx,this.anim?.116:1)
    this.stars.time.value=time
    this.stars.lens.value=.66*v.h
    this.stars.collapse.value=shut
    this.filaments.rotation.z=Math.sin(time*.11)*.146+.17*shut
    this.device.position.set(0,-.034+Math.sin(time*.38)*.019,-.89*reveal)
    this.device.scale.setScalar((1+.12*reveal)*(1-.999*shut))
    const size=(.774-reveal*.601)*(1-shut)
    orb.scale.setScalar(Math.max(.001,size))
    orb.rotation.y=.21*time-.71
    orb.rotation.x=.07+.106*Math.cos(time*.32)
    this.map.waves.value=time
    const float=Math.cos(time*1.68)*.033
    orb.position.set(-.607*reveal*(1-shut),.152+float-.31*reveal*(1-shut),.12+.391*reveal)
    if(this.clouds)this.clouds.rotation.y=.019*time
    this.beam.position.copy(orb.position)
    this.beam.material.opacity=shut*.83
    this.beam.scale.setScalar(1+2.6*shut)
    this.light.position.copy(orb.position)
    this.light.intensity=.26+.38*reveal+shut*.66
    this.nimbus.material.opacity=.71+.14*Math.sin(time)
    this.rings[0].rotation.set(.09+.19*Math.cos(time*.22),.16+.37*Math.sin(time*.21),time*.094+shut*2.11)
    this.rings[1].rotation.set(.956-.34*reveal,.52*Math.cos(time*.36),time*.37+shut*3.51)
    this.rings[2].rotation.set(.38+.35*Math.sin(time*.31),1.21-.424*reveal,time*.14+shut*2.65)
    const scale=Math.max(.0001,reveal*(1-smooth(.49,.914,shut)))
    body.visible=scale>.001
    body.scale.setScalar(1.99*scale)
    body.position.set(0,-1.642+.02*Math.sin(time*.69),-.31+.56*reveal)
    body.rotation.y=.11-.38*(1-close)
    this.dais.scale.setScalar(Math.max(.001,1-shut))
    stride(body,time,0,0)
    const {face,arms,hands,torso}=body.userData
    face.rotation.x=.01+.12*(1-close)+shut*.48+.019*Math.cos(time*1.7)
    face.rotation.y=-.073-.56*(1-close)+.02*Math.sin(time*1.61)
    torso.rotation.z=.026*Math.sin(time)
    arms[0].rotation.set(-.68,0,-.53)
    arms[1].rotation.set(-.115-.944*shut,0,.158+.041*Math.sin(time*.61))
    hands[0].rotation.x=-1.35+.071*Math.sin(time*1.68)
    hands[1].rotation.x=-.222-shut*.54
    if(shut>.12){face.userData.closedEyes.visible=true;face.userData.openEyes.visible=false}
    const d=(5.73-.88*smooth(2,7,t)-1.433*close+1.21*pull+shut*1.57)*Math.max(1,.94/aspect)
    const angle=.253*(1-smooth(3,10,t))+.048*Math.cos(time*.26)
    camera.aspect=aspect
    camera.position.set(this.slide+Math.sin(angle)*d,.371-.389*close+.091*Math.sin(time*.47),Math.cos(angle)*d)
    const baseline=-.155-.139*reveal+.135*close-(state&&!wide?.66:0)
    camera.lookAt(at.set(this.slide,baseline,.01))
    camera.updateProjectionMatrix()
    renderer.info.reset()
    renderer.setRenderTarget(null)
    renderer.clear()
    v.sky.render(time,.47+time*.056,.34,false,1,shut<.38)
    renderer.render(scene,camera)
  }
  destroy(){dispose(this.scene)}
}
