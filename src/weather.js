import * as T from 'three'
import {TAU,hash,rng,smooth,clamp} from './core.js'
import {POWERS} from './sim.js'
import {halo,haloTexture,line,dispose} from './shape.js'
import {GroundWeather} from './groundWeather.js'
import {Firmament} from './firmament.js'

export class Weather {
  constructor(scene,k) {
    this.root=new T.Group()
    scene.add(this.root)
    this.k=k
    this.night=new T.Color(0x213457)
    this.gloom=new T.Color(0x4b4677)
    this.cloud=new T.Color(0x6e91b6)
    this.sunset=new T.Color(0xef9046)
    this.pulse=null
    this.clouds=this.rain()
    this.ground=new GroundWeather(this.root,k)
    this.snow=new T.Color(0xc9e1f2)
    this.sand=new T.Color(0xe4a76f)
    this.ash=new T.Color(0x72525c)
    this.firmament=new Firmament(this.root,k)
  }
  rain() {
    const r=rng(this.k)
    const g=new T.BufferGeometry(),seeds=[]
    const n=1680
    for(let i=0;i<n;i++)seeds.push([(r()-.5)*33,9*r(),(r()-.5)*32,.081+r()*.225])
    const p=new T.BufferAttribute(new Float32Array(6*n),3)
    p.setUsage(T.DynamicDrawUsage)
    g.setAttribute('position',p)
    const m=new T.LineBasicMaterial({color:0xaee9ff,transparent:true,opacity:.48,depthWrite:false})
    const layer=new T.LineSegments(g,m)
    layer.frustumCulled=false
    layer.visible=false
    this.root.add(layer)
    return {layer,p,seeds}
  }
  cast(power) {
    dispose(this.pulse?.g)
    const g=new T.Group()
    this.root.add(g)
    const color=POWERS.find(p=>p.id===power).color
    const ring=new T.Mesh(new T.RingGeometry(.96,1,82),new T.MeshBasicMaterial({color,opacity:.77,transparent:true,side:T.DoubleSide,depthWrite:false}))
    ring.rotation.x=-1.571;ring.position.y=.122
    g.add(ring)
    const r=rng(hash(this.k,19))
    const points=new T.BufferGeometry(),seeds=[]
    const attr=new T.BufferAttribute(new Float32Array(1134),3)
    attr.setUsage(T.DynamicDrawUsage);points.setAttribute('position',attr)
    for(let i=0;i<attr.count;i++)seeds.push([r()*TAU,.7+Math.sqrt(r())*11,r(),.55+.45*r()])
    const lights=new T.Points(points,new T.PointsMaterial({map:haloTexture(),color,size:.26,opacity:1,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
    lights.frustumCulled=false
    g.add(lights)
    const crown=halo(color,6.8,.44)
    crown.position.y=1.9
    g.add(crown)
    const bolts=[]
    if(power==='storm'){
      for(let j=0;j<3;j++){
        const v=[]
        let x=0,z=-.94
        for(let i=0;i<15;i++) {
          x+=(r()-.52)*.95
          z+=(r()-.5)*.82
          v.push(new T.Vector3(x,.23+i*.553,z))
        }
        const branch=line(v,0xfafaff,.9)
        bolts.push(branch)
        g.add(branch)
      }
    }
    const light=new T.PointLight(color,3.8,10,1.4)
    light.position.set(0,3,0);g.add(light)
    this.pulse={power,g,ring,lights,seeds,attr,light,crown,bolts,time:0}
  }
  update(v,time,dt,night) {
    const c=v.civ,t=v.u.t
    const rain=this.clouds,fx=this.pulse
    const active=fx?.power
    const seconds=fx?fx.time+=dt:0
    const intensity=fx?1-smooth(1.8,5.4,seconds):0
    const q=this.ground.weather(v),air=v.planet.weather.climate.vapour
    const eclipse=v.planet.weather.space?.kind==='eclipse'
    const weather=q.kind==='cyclone'||q.kind==='flood'||q.kind==='blizzard'||q.kind==='dust'?q.level:0
    const storm=Math.max(active==='storm'?intensity:0,weather*.84)
    const dark=c.dark>t?.48:0
    const blight=c.blighted>t?.32:0
    const blessing=c.blessed>t?.35*smooth(.61,.91,Math.sin(time*.234)):0
    const amount=Math.max(q.rain,air?Math.max(active==='storm'||active==='rain'?intensity:0,blessing):0)
    const outside=v.indoor===null&&!v.avatar?.room
    const visibility=v.avatar?1-smooth(11,47,v.avatar.lift):1-smooth(50,141,v.distance*v.fit)
    this.ground.update(v,time,amount,outside,visibility)
    rain.layer.visible=amount>.003&&outside&&visibility>.015
    if(rain.layer.visible) {
      const anchor=v.avatar?v.cam.position:v.center
      rain.layer.position.set(anchor.x,0,anchor.z)
      const p=rain.p,n=Math.round(rain.seeds.length*(.2+.8*amount))
      rain.layer.geometry.setDrawRange(0,n*2)
      const slope=.071+clamp(q.wind/180)*.56+storm*.19
      for(let i=0;i<n;i++){
        const [x,y,z,len]=rain.seeds[i]
        const h=9-(y+time*(7.75+len*3))%9
        const dx=x+slope*h
        p.setXYZ(2*i,dx,h,z)
        p.setXYZ(2*i+1,dx+len*slope,h+len,z)
      }
      p.needsUpdate=true
      rain.layer.material.opacity=(.23+.39*amount)*visibility
    }
    if(fx){
      const {ring,light,crown,attr,bolts,seeds,lights}=fx
      const down=active==='fall'||active==='rain'||active==='storm'
      const scale=.286+Math.sqrt(seconds)*5.32
      ring.scale.setScalar(scale)
      ring.material.opacity=intensity*.78
      const flash=storm?Math.exp(-(((seconds-.44)*4)**2)):0
      light.intensity=intensity*(5.5+flash*23)
      crown.material.opacity=(.39+.29*flash)*intensity
      bolts.forEach((b,i)=>b.material.opacity=.96*Math.exp(-(((seconds-.39-.17*i)*4.8)**2)))
      const rise=active==='wisdom'?1.66:1
      seeds.forEach(([a,d,u,s],i)=>{
        const phase=(u+s*seconds*.393)%1
        const y=down?(1-phase)*7.4:phase*4.38*rise
        attr.setXYZ(i,Math.sin(a+y*.12)*d,y,Math.cos(a+y*.12)*d)
      })
      lights.material.opacity=intensity
      attr.needsUpdate=true
      if(seconds>5.4){dispose(fx.g);this.pulse=null}
    }
    const gloom=Math.max(dark,active==='fall'?intensity*.94:0,q.smoke*.57)
    const dry=Math.max(blight,active==='drought'?intensity*.71:0,q.kind==='heat'||q.kind==='drought'||q.kind==='wildfire'?q.level*.69:0)
    v.sky.set(0xf8e4d2).lerp(this.night,night).lerp(this.cloud,amount*.83).lerp(this.gloom,gloom).lerp(this.sunset,dry)
    v.sky.lerp(this.snow,q.snow*.8).lerp(this.sand,q.dust*.89).lerp(this.ash,q.smoke*.81)
    if(eclipse)v.sky.lerp(this.night,.72)
    this.firmament.update(v,time,night,Math.max(amount,q.snow*.72,q.dust*.62),gloom)
    v.scene.fog.color.copy(v.sky)
    v.scene.fog.density=.024+night*.011+storm*.019+dry*.012+amount*.009+q.dust*.032+q.smoke*.038+q.snow*.023
    const fade=clamp(1-.37*storm-.43*gloom-(eclipse?.42:0),.29,1)
    v.ambient.intensity=(1.8-night)*fade
    v.sun.intensity=(2.48-night*2.09)*clamp(1-.59*gloom-.43*amount-.27*q.snow-.51*q.dust,.21,1)*(eclipse?.13:1)
    v.rim.intensity=1.05-.54*night
    v.sun.color.set(0xffe8bb).lerp(this.sunset,dry).lerp(this.snow,q.snow*.85)
    v.ambient.color.set(0xfff7e2).lerp(this.cloud,amount*.75).lerp(this.gloom,gloom*.65)
  }
  destroy(){dispose(this.root)}
}
