import * as T from 'three'
import {TAU,clamp,rng,hash,smooth} from './core.js'
import {Batch,dispose,haloTexture,pbr,sub} from './shape.js'
import {regionAt,weatherAt,localIncident} from './climate.js'

// Water, rock and soil use the same lighting and shadows as the neighborhood.
// The waterline rises in the streets, leaving a dry interior for cutaway rooms.
function inundation(root,e,extent){
  const radius=Math.min(74,Math.max(21,extent+4))
  const g=new T.CircleGeometry(radius,88)
  g.rotateX(-Math.PI/2)
  const mat=pbr({color:0x377e9e,transparent:true,opacity:.57,roughness:.16,metalness:.07,depthWrite:false})
  const ticks={value:0}
  mat.onBeforeCompile=sh=>{
    sh.uniforms.tide=ticks
    sh.vertexShader='varying vec2 pool;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npool=position.xz;')
    sh.fragmentShader='varying vec2 pool;uniform float tide;\n'+sh.fragmentShader.replace('#include <color_fragment>',[
      '#include <color_fragment>',
      'float flow=pool.x*.57+pool.y*.4+tide*.53;',
      'float h=sin(flow+sin(pool.y*2.-tide))*sin(pool.x*.473-pool.y*3.12+tide);',
      'float g=sin(pool.y*8.+h*2.2+tide*2.);',
      'float stripe=smoothstep(.78,.98,g)*smoothstep(.12,.53,h);',
      'diffuseColor.rgb*=1.+.19*h;diffuseColor.rgb+=vec3(.34,.51,.57)*stripe;',
      'diffuseColor.a=clamp(diffuseColor.a+stripe*.31+h*.083,.1,.94)*(1.-smoothstep(.79,1.,length(pool)/'+radius.toFixed(3)+'));'
    ].join('\n'))
  }
  const water=new T.Mesh(g,mat)
  water.receiveShadow=true;water.renderOrder=-1
  root.add(water)
  return {water,ticks}
}
function fissures(root,e){
  const b=new Batch(),r=rng(e.k)
  const rock=[0x8e7767,0x85766d,0xb39475,0x493236]
  const frame=new T.Matrix4()
  for(let j=0;j<5;j++){
    const a=TAU*(r()*.08+j/5)
    let x=(r()-.5)*4,z=(r()-.5)*4
    for(let k=0;k<12;k++){
      const turn=a+1.19*(r()-.5),len=.7+r()*1.9
      const dx=Math.sin(turn)*len,dz=Math.cos(turn)*len
      const f=sub(frame,x+dx*.5,.033,z+dz*.5,turn)
      const width=(.19+e.level*.36)*(1-.062*k)
      b.add('box',0x3b2f32,f,0,0,0,width,.025,len+.19)
      for(let m=0;m<4;m++){
        const size=.15+width*.55*r()
        b.add('rock',rock[(j+k+m)%4],f,(m%2?1:-1)*width*.67,.043,(r()-.5)*len,size,.84*size,size,[r(),r(),r()])
      }
      if(e.kind==='eruption')b.add('box',0xff8833,f,0,.029,0,width*.26,.019,len+.08,0,'shine')
      x+=dx;z+=dz
    }
  }
  b.finish(root)
}
function landslip(root,e){
  const r=rng(e.k),b=new Batch()
  const f=sub(new T.Matrix4(),0,0,0,TAU*r())
  for(let i=0;i<122;i++){
    const z=2.8+Math.sqrt(r())*20,width=Math.sqrt(z)
    const size=.16+r()*(z*.14)
    b.add('rock',[0x8f6b51,0x9e8360,0xb6986d,0x6f5945][i%4],f,(r()-.5)*width*2,size*.13,-z,size,.9*size,1.22*size,[r(),r(),r()])
  }
  b.finish(root)
}
function fallout(root,k){
  const n=1776,geom=new T.BufferGeometry()
  const p=new T.BufferAttribute(new Float32Array(n*3),3)
  p.setUsage(T.DynamicDrawUsage)
  geom.setAttribute('position',p)
  const r=rng(k)
  const seeds=Array.from({length:n},()=>[r()*40,r()*13,r()*40,.35+r()*.7])
  const mat=new T.PointsMaterial({color:0xe6f9ff,size:.132,transparent:true,map:haloTexture(),depthWrite:false})
  const cloud=new T.Points(geom,mat)
  cloud.frustumCulled=false
  cloud.visible=false
  root.add(cloud)
  return {cloud,seeds,p,mat}
}
function ripples(root,k){
  const r=rng(k),count=125
  const mat=pbr({color:0xb1e0e5,emissive:0x467285,roughness:.25,transparent:true,opacity:.36,depthWrite:false})
  const ring=new T.RingGeometry(.93,1,16);ring.rotateX(-Math.PI/2)
  const mesh=new T.InstancedMesh(ring,mat,count)
  mesh.frustumCulled=false
  mesh.renderOrder=1
  root.add(mesh)
  const seeds=Array.from({length:count},()=>[(r()-.5)*33,(r()-.5)*33,r(),.1+r()*.27])
  return {mesh,seeds}
}
const matrix=new T.Matrix4()
export class GroundWeather{
  constructor(root,k){
    this.root=root;this.k=k
    this.snow=fallout(root,hash(k,325))
    this.ripples=ripples(root,hash(k,189))
  }
  weather(v){
    const planet=v.planet,p=planet.sites[v.townIndex]
    if(this.region?.p!==p)this.region=regionAt(planet.weather.climate,p,planet.geo)
    const event=localIncident(v.world,v.town,v.u.t)
    if(event?.k!==this.event?.k){
      dispose(this.site)
      this.site=null;this.flood=null
      this.event=event
      if(event){
        const group=this.site=new T.Group()
        this.root.add(group)
        if(event.kind==='flood'||event.kind==='cyclone')this.flood=inundation(group,event,v.plan.extent)
        if(['quake','eruption','impact'].includes(event.kind))fissures(group,event)
        if(event.kind==='landslide')landslip(group,event)
      }
    }
    const q=weatherAt(this.region,v.u.t+v.clock.fraction,event)
    this.now=q
    return q
  }
  update(v,time,amount,outside,visibility){
    const q=this.now,water=this.flood
    const {snow,dust,smoke,kind,level}=q
    const dry=kind==='wildfire'||kind==='drought'||kind==='heat'
    const winter=this.region.c.vapour?clamp((-q.temp+1)*.14+snow*.65,0,.98):0
    const terrain=v.garden?.userData?.weather
    if(terrain)terrain.value.set(winter,clamp(amount),dry?level:0,smoke)
    if(this.site)this.site.visible=outside&&visibility>.025
    if(water){
      water.ticks.value=time
      water.water.position.y=.076+level*(kind==='cyclone'?.205:.32)+.014*Math.cos(time*1.67)
      water.water.material.opacity=visibility*.65
    }
    const particles=this.snow
    const weight=Math.max(snow,dust,smoke)
    const anchor=v.avatar?v.cam.position:v.center
    particles.cloud.visible=outside&&weight>.01&&visibility>.02
    if(particles.cloud.visible){
      const {cloud,seeds,p,mat}=particles
      const velocity=snow?1.24:smoke?.62:2.7
      const wind=snow?1+q.wind*.046:smoke?2.3:8.38
      const count=Math.round(seeds.length*(.21+weight*.79))
      cloud.geometry.setDrawRange(0,count)
      mat.size=snow?.169:dust?.234:.156
      mat.color.set(snow?0xdaf4ff:dust?0xeac385:kind==='wildfire'?0xffad6d:0x745e63)
      mat.opacity=visibility*(.47+.52*weight)
      for(let i=0;i<count;i++){
        const [x,y,z,f]=seeds[i]
        const h=13-(y+time*(.65+f*.53)*velocity)%13
        const dx=(x+time*wind*(.87+.16*f))%40-20
        p.setXYZ(i,dx+Math.sin(time+f*45)*.36,kind==='wildfire'?13-h:h,z-20+Math.cos(h*.65+f)*.44)
      }
      cloud.position.set(anchor.x,0,anchor.z)
      p.needsUpdate=true
    }
    const {mesh,seeds}=this.ripples
    mesh.visible=outside&&amount>.32&&visibility>.1
    if(mesh.visible){
      const plane=(water?.water.position.y||0)+.032
      mesh.material.opacity=amount*.36*visibility
      mesh.count=Math.floor(seeds.length*amount)
      for(let i=0;i<mesh.count;i++){
        const [x,z,phase,scale]=seeds[i]
        const f=(time*(1.57+phase*.48)+phase)%1
        const d=scale*(.18+f)
        matrix.makeScale(d,1,d*.83).setPosition(x,plane,z)
        mesh.setMatrixAt(i,matrix)
      }
      mesh.instanceMatrix.needsUpdate=true
    }
  }
}
