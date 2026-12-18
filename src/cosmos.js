import * as T from 'three'
import {shipModel} from './orbit.js'
import {CIVS, HOME, TAU, clamp, dot, hash, mix, pick, rand, rng, smooth, starMeta, worldMeta} from './core.js'
import {Batch, dispose, ellipse, glow, halo, haloTexture, line, pbr, shape, sub, tangent} from './shape.js'
import {noise3} from './geography.js'
import {fragments} from './ruinSpace.js'
import {palette} from './surface.js'
import {orbitalWeather,orbitEffects,stellarWindow} from './climate.js'

const pos=new T.Vector3()
const rgb=c=>new T.Color(c)

export function stellarBody(g,color,r=.7) {
  const star=new T.Group()
  g.add(star)
  const mat=new T.ShaderMaterial({
    uniforms:{time:{value:0},tone:{value:new T.Color(color)}},
    vertexShader:'varying vec3 p;varying vec3 n;void main(){p=position;n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec3 p;varying vec3 n;uniform float time;uniform vec3 tone;',
      'float hf(vec2 q){vec3 v=fract(vec3(q.xyx)*.1031);v+=dot(v,v.yxz+33.33);return fract((v.x+v.y)*v.z);}',
      'float noise(vec2 uv){vec2 i=floor(uv),u=fract(uv);u=u*u*(3.-2.*u);return mix(mix(hf(i),hf(i+vec2(1,0)),u.x),mix(hf(i+vec2(0,1)),hf(i+vec2(1,1)),u.x),u.y);}',
      'void main(){vec3 q=normalize(p);vec2 pt=vec2(atan(q.y,q.x),acos(q.z));',
      'float a=noise(pt*15.+time*.07)+noise(pt*88.+time*.16)*.62+noise(pt*190.-time*.34)*.38;',
      'float glow=1.-abs(normalize(n).z);vec3 c=tone*(1.23+.8*a-.72*glow);',
      'c.g*=.72+.2*a;c.b*=.5+.4*a;gl_FragColor=vec4(c,1.);',
      '#include <colorspace_fragment>','}'
    ].join('\n')
  })
  const mesh=new T.Mesh(new T.SphereGeometry(r,64,44),mat)
  star.add(mesh)
  const haloA=halo(color,r*9,.98),haloB=halo(color,r*17,.44),haloC=halo(0xffcb76,r*3.74,1)
  star.add(haloA,haloB,haloC)
  const corona=new T.Mesh(new T.RingGeometry(r*.96,r*1.83,128,1),new T.ShaderMaterial({
    uniforms:{time:mat.uniforms.time,tone:mat.uniforms.tone,r:{value:r},
      power:{value:0},phase:{value:0},emission:{value:new T.Color(0xffaf65)}},
    vertexShader:'varying vec2 v;void main(){v=position.xy;gl_Position=projectionMatrix*vec4((modelViewMatrix*vec4(0,0,0,1)).xyz+position,1.);}',
    fragmentShader:[
      'varying vec2 v;uniform float r;uniform vec3 tone;uniform float time,power,phase;uniform vec3 emission;',
      'void main(){float a=atan(v.y,v.x);float d=max(0.,length(v)/r-1.);',
      'float t=(.7+.19*sin(a*33.+.94*time+sin(a*76.))+.12*sin(a*187.-time*2.1)+.1*cos(a*316.+time))*(1.-smoothstep(.04,.84,d));',
      'float radiance=t*exp(-d*6.);',
      'vec3 light=tone;float energy=radiance;',
      'if(power>0.0){',
      ' float flare=0.;',
      ' for(int i=0;i<3;i++){',
      '  float j=float(i); float b=a+phase+2.19*j+.065*sin(j*4.+time*.49);',
      '  vec2 q=(1.+d)*vec2(cos(b),sin(b))-vec2(1.064,0.);',
      '  float s=.23+.068*sin(phase+6.*j+time*.44)+.095*j;',
      '  float w=length(q*vec2(.82,1.3))+.009*sin(d*32.+time*2.+j);',
      '  float loops=exp(-abs(w-s)*67.)+.57*exp(-abs(w-s*.8)*41.);',
      '  flare+=loops*(.67+.2*cos(27.*b-time*1.55))+.19*exp(-w*3.5);',
      ' }',
      ' float rays=pow(max(0.,cos(3.*(a+phase)+.17*sin(time))),11.);',
      ' float amount=power*(.76*flare+.145*rays*exp(-d*2.5))*(1.-smoothstep(.67,.83,d));',
      ' energy=min(1.,radiance+amount); light=mix(tone,emission,amount/max(.001,amount+radiance));',
      '}',
      'gl_FragColor=vec4(light,energy);',
      '#include <colorspace_fragment>','}'
    ].join('\n'),transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending
  }))
  star.add(corona)
  return {star,mat,corona}
}
// System and free-flight views share the same stellar activity. The
// planetary forecast separately accounts for travel time to each orbit.
export function lightStar(body,meta,u,time){
  body.mat.uniforms.time.value=time
  if(body.weatherTurn!==u.t){
    body.weatherTurn=u.t
    const event=stellarWindow(meta,u.t,u.risk)
    const visible=u.t>u.weatherSince&&event.at>=0&&u.t>=event.at&&u.t<event.until
    body.weather=visible?event:null
    const q=body.corona.material.uniforms
    q.phase.value=(event.k%1024)*TAU/1024
    q.power.value=visible?.95+event.level*.8:0
    q.emission.value.set(event.kind==='burst'?0x99c9ff:event.kind==='cme'?0xff6cb4:0xff8038)
  }
}
export function spherelet(meta,radius) {
  const seed=meta.k
  const n=noise3(seed)
  const g=new T.SphereGeometry(radius,meta.moon?16:56,meta.moon?12:32)
  const colors=palette(meta.biome)
  const giantPal=({storm:[0xb56b43,0xffdfa2,0x874c42],rings:[0xbb955f,0xfbe6ab,0xb4744a],bluegas:[0x435da1,0x5397e4,0x334d96],icegas:[0x4694ab,0x9edcef,0x6aa4aa]})[meta.biome]?.map(c=>rgb(c))
  const p=g.attributes.position,col=[]
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i)/radius,y=p.getY(i)/radius,z=p.getZ(i)/radius
    const f=n(x*3+15,y*3,z*3)*.87+n(x*8,y*8,z*8)*.37+.15*n(x*18+6,y*18,z*18)
    let c
    if(meta.gas){
      const s=y+.08*f
      c=giantPal[0].clone().lerp(giantPal[1],.5+.39*Math.sin(s*23)+.1*Math.cos(s*67)).lerp(giantPal[2],.24+.18*Math.sin(s*35+.3))
    }else if(['basalt','volcanic','ochre'].includes(meta.biome)){
      c=colors[5].clone().lerp(colors[6],clamp(.4+f*.9))
      if(meta.biome==='volcanic'&&f>.54)c=colors[1].clone()
    }else{
      c=f<.05?colors[0].clone().lerp(colors[2],smooth(-.51,.06,f)*.77):colors[4].clone().lerp(colors[5],clamp(f*1.84))
      c.lerp(colors[8],smooth(.72,.945,Math.abs(y)+f*.16))
      c.lerp(rgb(0xe4f1f4),smooth(.56,.81,n(x*5,y*12,z*5))*.83)
    }
    col.push(c.r,c.g,c.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(col,3))
  const mesh=new T.Mesh(g,pbr({vertexColors:true,roughness:.82}))
  if(meta.biome==='rings') {
    for(let i=0;i<9;i++){
      const rings=new T.Mesh(new T.RingGeometry(radius*(1.33+i*.101),radius*(1.414+i*.101),72),pbr({color:i%3===0?0xa17c53:0xe8d6ad,side:T.DoubleSide,transparent:true,opacity:.84-.15*(i%3)}))
      rings.rotation.x=Math.PI*.5
      mesh.add(rings)
    }
    mesh.rotation.z=-.31
  }
  return mesh
}
function orbitLine(parent,radius,color,alpha,offset=0) {
  const orbit=ellipse(radius,radius,0,color,alpha,240)
  orbit.position.z=offset
  parent.add(orbit)
  return orbit
}
function rockyBelt(g,k,a,b,n) {
  const random=rng(k)
  const batch=new Batch()
  const frame=new T.Matrix4()
  for(let j=0;j<n;j++) {
    const theta=random()*TAU,r=mix(a,b,random()),sz=(.004+random()**4*.033)*(a>12?2.35:1)
    const y=(random()-.5)*(b-a)*.21
    batch.add('ico',pick([0x7a7168,0xaa9886,0x817770,0x806963,0xb9b1a3],hash(j,78)),frame,r*Math.cos(theta),y,r*Math.sin(theta),sz,sz*(.4+random()),sz*1.25,theta)
  }
  return batch.finish(g,false)
}

export class SystemMap {
  constructor(stage,u,id) {
    this.view=stage
    this.id=id
    this.meta=starMeta(u.seed,id)
    this.group=new T.Group()
    stage.scene.add(this.group)
    this.nodes=[]
    this.sun=stellarBody(this.group,this.meta.color,.878)
    this.photons=new T.PointLight(0xffedce,3.3,0,0)
    this.group.add(this.photons)
    this.belts=[rockyBelt(this.group,id+29,7.04,8.51,2120),rockyBelt(this.group,id+22,27.3,33,3200)]
    const radius=[.141,.245,.274,.197,.697,.572,.445,.407,.179,.155,.143,.168]
    for(let i=0;i<this.meta.count;i++) {
      const meta=worldMeta(u.seed,id,i)
      const r=this.meta.sol?radius[i]:meta.gas?.479+rand(meta.k)*.247:.148+rand(meta.k,2)*.152
      const dist=[1.68,2.79,4.25,6.06,9.56,13.85,18.46,24.1,32.1,38.4,45,53,61.3,69,77.5][i]
      const phi=this.meta.sol?[2.8,.72,3.77,5.971,2.116,5.54,1.54,4.78,.48,3.1,5.37,3.89][i]:rand(meta.k,3)*TAU
      const omega=.061*Math.pow(1.68/dist,1.24)
      const mesh=spherelet(meta,r)
      const anchor=new T.Group()
      this.group.add(anchor);anchor.add(mesh)
      const orbit=orbitLine(this.group,dist,0x9bbcd8,.28)
      const node={meta,ix:i,mesh,anchor,r,dist,omega,phi,orbit,satellites:[]}
      this.nodes.push(node)
      const moons=this.meta.moons[i]
      for(const ix of moons) {
        const mm=worldMeta(u.seed,id,ix)
        const mr=Math.min(r*.22,mm.radius/34000+.018)
        const moon=spherelet(mm,mr)
        const d=r*(meta.biome==='rings'?2.45:1.58)+mm.moon.n*(r*.41+.083)+.123
        const path=orbitLine(anchor,d,0x9eacba,.17)
        anchor.add(moon)
        node.satellites.push({ix,meta:mm,mesh:moon,dist:d,omega:.18+rand(mm.k,4)*.25,r:mr,phi:rand(mm.k,5)*TAU,orbit:path})
      }
    }
    this.routes=new T.Group();this.group.add(this.routes)
    this.points=[]
    this.sync(u)
  }
  sync(u) {
    this.u=u
    const sys=u.systems[this.id]
    this.civ=u.visible(sys)?u.civs[sys.owner]:null
    this.home=this.meta.kind
    this.hold=!!(this.civ&&this.civ.home===this.id&&this.civ.space?.grounded)
    for(const n of this.nodes){
      for(const m of [n,...n.satellites]){
        const w=u.getWorld(this.id,m.ix)
        m.world=u.visible(w)?w:null
        m.hold=!!m.world&&orbitEffects(u,u.civs[w.owner],w,orbitalWeather(u,m.meta)).grounded
        if(u.remnants?.size&&u.lost(this.id,m.ix)&&!m.gone){
          const old=m.mesh
          m.mesh=fragments(m.meta.k,46,m.r)
          m.mesh.scale.setScalar(.95)
          old.parent.add(m.mesh)
          dispose(old)
          m.gone=true
        }
        m.orbit.material.color.set(m.world?CIVS[m.world.owner].color:0x9bbcd8)
      }
    }
    this.version=u.changed
  }
  overviewZoom(pitch=.698) {
    // Fit the long axis and the near edge of the tilted outer orbit, with room
    // for the calendar, labels and their perspective projection.
    const r=this.nodes.at(-1).dist+2.3
    const h=.69*Math.tan(19*Math.PI/180)
    const aspect=this.view.nav.aspect
    const vertical=Math.cos(pitch)+Math.sin(pitch)/h
    const horizontal=Math.hypot(Math.cos(pitch),1/(h*aspect))
    return 19.3*Math.max(1,1.23/aspect)/(r*Math.max(vertical,horizontal))
  }
  getNode(ix){
    if(this.nodes[ix])return this.nodes[ix]
    const m=this.meta.satellites[ix-this.meta.count]
    return this.nodes[m?.parent]?.satellites.find(s=>s.ix===ix)
  }
  update(time,nav,u) {
    if(this.version!==u.changed)this.sync(u)
    lightStar(this.sun,this.meta,u,time)
    this.belts.forEach((b,i)=>b.rotation.y=time*(i===0?.0032:.0005))
    this.points=[]
    const links=[]
    for(const n of this.nodes){
      const t=time*n.omega+n.phi
      n.anchor.position.set(n.dist*Math.cos(t),0,n.dist*Math.sin(t))
      n.mesh.rotation.y=time*.127
      n.orbit.material.opacity=n.world?.449:.244
      const loc=n.anchor.position.clone()
      this.points.push({pos:loc,n})
      if(n.world&&!this.hold&&!n.hold)links.push(loc)
      for(const m of n.satellites) {
        const a=time*m.omega+m.phi
        m.mesh.position.set(m.dist*Math.cos(a),.076*Math.sin(a),m.dist*Math.sin(a))
        m.orbit.visible=nav.zoom>.65
        const q=m.mesh.position.clone().add(n.anchor.position)
        this.points.push({pos:q,n:m})
        if(m.world&&!this.hold&&!m.hold)links.push(q)
      }
    }
    const target=this.getNode(nav.track)
    if(target)nav.center.copy(target.anchor?.position||this.points.find(p=>p.n===target).pos)
    const want=Math.min(12,links.length-1)
    while(this.routes.children.length<Math.max(0,want)) {
      const link=line(Array.from({length:33},()=>new T.Vector3()),0xfbd58d,.51)
      link.frustumCulled=false
      const batch=new Batch()
      shipModel(batch,new T.Matrix4(),this.routes.children.length,0,true)
      const mover=batch.finish(null,false)
      mover.scale.setScalar(.024);mover.add(halo(0xffca5a,9,.68))
      link.add(mover);this.routes.add(link)
    }
    for(let i=0;i<this.routes.children.length;i++){
      const l=this.routes.children[i]
      l.visible=i<want
      if(!l.visible)continue
      const a=links[0],b=links[i+1],mid=a.clone().lerp(b,.5)
      mid.y+=.15*a.distanceTo(b)+.31
      const q=new T.QuadraticBezierCurve3(a,mid,b)
      const attr=l.geometry.attributes.position
      for(let j=0;j<33;j++) {
        q.getPoint(j/32,pos)
        attr.setXYZ(j,pos.x,pos.y,pos.z)
      }
      attr.needsUpdate=true
      const phase=(i*.27+time*.066)%1
      l.children[0].position.copy(q.getPoint(phase))
      l.children[0].quaternion.setFromUnitVectors(new T.Vector3(0,0,1),q.getTangent(phase))
    }
  }
  placeCamera(cam,nav) {spaceCamera(this,cam,nav,19.3)}
  labels(nav) {
    const out=[]
    for(const {n,pos:p} of this.points) {
      const screen=this.view.project(p.clone().applyMatrix4(this.group.matrixWorld))
      if(!screen.visible)continue
      const px=this.view.pixelRadius(n.r,screen.depth)
      if(n.meta.moon&&px<4.5&&!n.world)continue
      out.push({...screen,i:n.ix,home:n.meta.origin===0,kind:'planet',name:n.meta.name+(n.gone?' · Debris':''),rad:px,major:!n.meta.moon||px>=8,active:!!n.world,pop:n.world?.pop||0,owner:n.world?.owner})
    }
    return out.sort((a,b)=>Number(b.home)-Number(a.home)||Number(b.active)-Number(a.active))
  }
  destroy(){dispose(this.group)}
}

function spaceCamera(view,cam,nav,distance) {
  const stage=view.view
  view.group.rotation.set(nav.pitch,nav.yaw,0,'XYZ')
  view.group.position.copy(nav.center).applyQuaternion(view.group.quaternion).negate()
  view.group.updateMatrixWorld(true)
  cam.position.set(0,0,distance/nav.zoom*Math.max(1,1.23/nav.aspect))
  cam.lookAt(0,0,0)
  cam.updateMatrixWorld(true)
  stage.key.intensity=1.45;stage.fill.intensity=1.45;stage.bounce.intensity=.19
  stage.key.target.position.set(0,0,0)
  stage.key.position.set(-2,4,3)
}
