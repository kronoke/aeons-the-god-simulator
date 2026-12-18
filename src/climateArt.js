import * as T from 'three'
import {TAU,rng,clamp,smooth,rand,unit} from './core.js'
import {Batch,dispose,halo,line,pbr,shape,sub,tangent} from './shape.js'
import {FireField} from './ruins.js'
import {climateOf,activeIncident,declination,orbitalWeather} from './climate.js'

// Curtains follow magnetic latitude. Their lower and upper edges ripple at
// independent frequencies. Only the excited gas emits its own light.
function auroras(parent){
  const uniforms={time:{value:0},energy:{value:1}}
  const mesh=new T.Mesh(new T.SphereGeometry(1.116,128,84),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms,side:T.DoubleSide,
    vertexShader:'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 p; uniform float time,energy;void main(){',
      ' vec3 n=normalize(p);float a=atan(n.z,n.x);float y=abs(n.y);',
      ' float w=a+time*.11;float loc=.811+sin(5.*w)*.024+.021*sin(9.*a-time*.17);',
      ' float x=y-loc;float base=smoothstep(-.011,.016,x)*(1.-smoothstep(.01,.145,x));',
      ' float curtain=.28+.59*pow(.5+.5*sin(a*54.+3.*sin(16.*a+time)+time*1.41),2.);',
      ' vec3 col=mix(vec3(.12,.91,.559),vec3(.55,.22,.93),smoothstep(-.02,.09,x));',
      ' gl_FragColor=vec4(col,energy*(base*curtain+.49*exp(-abs(x)*91.)));',
      '#include <colorspace_fragment>',
      '}'].join('\n')
  }))
  mesh.rotation.z=.124
  parent.add(mesh)
  return uniforms
}
const scratch=new T.Vector3()
function vortex(parent,e,geo){
  const rig=new T.Group()
  rig.matrixAutoUpdate=false;rig.matrix.copy(tangent(e.point,1.044))
  parent.add(rig)
  const b=new Batch(),r=rng(e.k)
  const radius=e.radius*.8
  const dust=e.kind==='dust'||e.kind==='drought'||e.kind==='heat'
  const fire=['eruption','impact','wildfire'].includes(e.kind)
  const n=fire?42:dust?78:152
  const colors=fire?[0x514650,0x75606a,0xbda399]:dust?[0xc58451,0xebbc7e,0xffe4b2]:[0xb3c1d6,0xd9e5f6,0xfff9f2]
  for(let i=0;i<n;i++){
    const arm=i%4
    const u=(i+r())/n,a=arm*TAU/4+u*TAU*.92+.49*r()
    const h=e.kind==='cyclone'?.13+(u*.81):fire?.046+u*.48:u*.94
    const d=radius*h
    const scale=radius*(.19+.31*r())*(1-u*.61)
    const f=sub(new T.Matrix4(),Math.sin(a)*d,.029+(.019*r())-.49*d*d,Math.cos(a)*d,a)
    b.add('ico:1',colors[i%3],f,0,0,0,scale,.022+scale*.25,scale*.67,[.08,a,.21],fire||dust||i%6===0?'smoke':'matte')
  }
  const deck=b.finish(rig,false)
  return {rig,deck}
}
function vent(parent,e,geo){
  const f=tangent(e.point),p=scratch.set(.065,0,-.065).applyMatrix4(f).normalize().toArray()
  const root=sub(tangent(p,geo.snap(p)),0,0,0,0,.043)
  const b=new Batch(),r=rng(e.k)
  b.add('cyl:17:0.13',0x614653,root,0,.34,0,1.43,.81,1.48)
  b.add('cyl:17',0xff641e,root,0,.743,0,.373,.043,.375,0,'shine')
  b.add('torus:24:0.055',0xffb834,root,0,.76,0,.372,.42,.375,0,'shine')
  for(let i=0;i<8;i++){
    const a=i*TAU/8+r()*.21
    const tr=sub(root,0,0,0,a)
    for(let j=0;j<6;j++){
      const d=j/6
      b.add('box',j%2?0xff8428:0xffb438,tr,.013*(r()-.5),.696-.76*d,.234+.532*d,.032,.19,.028,[-.61,0,.08*r()],'shine')
    }
  }
  b.finish(parent)
  return new FireField(parent,[{frame:sub(root,0,.75,0),size:.29,seed:e.k}])
}
function showers(parent,e){
  const r=rng(e.k),stars=[]
  const comet=e.kind==='comet'||e.kind==='burst'
  for(let i=0;i<(comet?1:13);i++){
    const group=new T.Group()
    parent.add(group)
    const color=i%2?0xfec582:0xa2ffff
    const core=halo(color,comet?.64:.088,.94)
    group.add(core)
    const streak=halo(0xfff8dc,comet?.2:.033,1)
    group.add(streak)
    if(e.kind!=='burst'){
      const n=comet?5:2
      for(let j=0;j<n;j++){
        const p=[new T.Vector3()]
        const a=(r()-.5)*.16
        for(let k=1;k<10;k++)p.push(new T.Vector3(-k*.037,k*.013+k*k*.00026+a*k*.017,.019*k))
        group.add(line(p,color,(comet?.84:.62)-j*.08))
      }
    }
    if(comet)group.scale.setScalar(3.71)
    stars.push({group,core,seed:r(),z:1.34-.32*r(),y:.88*r()-.47})
  }
  return {stars,comet}
}
export class PlanetWeather{
  constructor(planet){
    this.planet=planet
    this.climate=climateOf(planet.meta)
    const c=this.climate
    this.atmosphere=c.gas?1:smooth(0,.19,Math.sqrt(c.pressure||0))
    this.layer=0
  }
  sync(u,live=true){
    const {meta,w,surface,geo}=this.planet
    this.incident=activeIncident(w,u.t)
    this.space=orbitalWeather(u,meta,0,live)
    const e=this.incident,s=this.space
    const key=[s?.k,s?.kind,e?.k,e?.kind,!!e?.protected,w?.protect>u.t].join('-')
    if(key===this.key)return
    this.key=key
    dispose(this.root)
    this.root=new T.Group()
    surface.add(this.root)
    this.aurora=this.vortex=this.flames=this.shower=this.ward=null
    if(s?.kind==='cme'&&this.climate.field>.08)this.aurora=auroras(this.root)
    if(s&&['shower','comet','burst'].includes(s.kind))this.shower=showers(this.root,s)
    if(s?.kind==='flare'){
      const n=halo(0xff9979,4.87,.64);n.position.set(1.36,1.12,-.76);this.root.add(n)
    }
    if(e&&!meta.gas){
      if(e.kind!=='quake')this.vortex=vortex(this.root,e,geo)
      if(e.kind==='eruption')this.flames=vent(this.root,e,geo)
      if(e.kind==='impact'||e.kind==='wildfire'){
        const r=rng(e.k)
        const src=Array.from({length:7},()=>{
          const q=scratch.set((r()-.5)*.09,0,(r()-.5)*.09).applyMatrix4(tangent(e.point)).normalize().toArray()
          return {frame:tangent(q,geo.snap(q)),size:.006+r()*.012,seed:r()*5417}
        })
        this.flames=new FireField(this.root,src)
      }
    }
    if(w?.protect>u.t){
      this.ward=new T.Mesh(new T.IcosahedronGeometry(1.13,5),pbr({color:0xabe7ff,emissive:0x699cfc,transparent:true,opacity:.2,depthWrite:false,wireframe:true}))
      this.root.add(this.ward)
    }
  }
  update(time,nav,fraction=0){
    const p=this.planet
    const zoom=nav.zoom
    if(p.land){
      p.land.season.value=declination(this.climate,p.time+fraction)
      p.land.layer.value=this.layer
      if(p.forest)p.forest.visible=!this.layer||zoom>8
    }
    if(this.vortex){
      this.vortex.rig.visible=zoom<6.5&&!this.layer
      this.vortex.deck.rotation.y=time*.084*(this.incident.point[1]>0?1:-1)
    }
    if(this.aurora){
      this.aurora.time.value=time
      this.aurora.energy.value=(.52+this.space.level*.46)*(1-smooth(4,9,zoom))
    }
    if(this.ward){
      this.ward.visible=zoom<3.6
      this.ward.material.opacity=.13+.057*Math.sin(time*2)
    }
    this.flames?.update(time)
    if(this.shower){
      const {stars,comet}=this.shower
      for(const {group,core,y,z,seed} of stars){
        group.visible=zoom<4.6
        const t=(time*(.35+seed*.17)+seed)%1
        if(comet){
          group.position.set(1.36+.19*Math.cos(time*.09),.87+.14*Math.sin(time*.14),-.53)
          core.material.opacity=.78+.2*Math.sin(time*1.4)
        }else{
          group.position.set(-1.74+t*3.1,1.05+y-1.26*t,z)
          group.scale.setScalar(smooth(.02,.19,t)*(1-smooth(.62,.93,t)))
        }
      }
    }
  }
}
