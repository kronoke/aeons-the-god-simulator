import {clamp,mix,rng,hash,rand,unit,dot,smooth,TAU} from './core.js'

// Smooth lattice gradients in 3D. Sampling in direction space keeps coastlines
// continuous across the edges and at the poles of the cube sphere.
export function noise3(seed) {
  const p=new Uint16Array(512),random=rng(seed)
  for(let i=0;i<256;i++)p[i]=i
  for(let i=255;i>=0;i--){
    const j=Math.floor(random()*(i+1))
    const k=p[i];p[i]=p[j];p[j]=k
  }
  for(let i=0;i<256;i++)p[i+256]=p[i]
  function grad(h,x,y,z) {
    h=h&15
    const u=h<8?x:y,v=h<4?y:h===12||h===14?x:z
    return (h&1?-u:u)+(h&2?-v:v)
  }
  return function(x,y,z){
    let X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z)
    x-=X;y-=Y;z-=Z;X&=255;Y&=255;Z&=255
    const u=x*x*x*(x*(x*6-15)+10),v=y*y*y*(y*(y*6-15)+10),w=z*z*z*(z*(z*6-15)+10)
    const A=p[X]+Y,AA=p[A]+Z,AB=p[A+1]+Z,B=p[X+1]+Y,BA=p[B]+Z,BB=p[B+1]+Z
    return 1.16*mix(mix(mix(grad(p[AA],x,y,z),grad(p[BA],x-1,y,z),u),
      mix(grad(p[AB],x,y-1,z),grad(p[BB],x-1,y-1,z),u),v),
      mix(mix(grad(p[AA+1],x,y,z-1),grad(p[BA+1],x-1,y,z-1),u),
      mix(grad(p[AB+1],x,y-1,z-1),grad(p[BB+1],x-1,y-1,z-1),u),v),w)
  }
}
const continents=[
  [-.15,.17,1,.436],[-.52,.46,.8,.359],[-.147,-.197,.9,.287],[.126,-.405,.91,.183],
  [.29,.203,.92,.186],[-.06,.593,.81,.22],[.172,.727,.63,.18],
  [.887,-.068,.427,.388],[.642,-.426,.655,.27],[.81,-.626,.31,.218],
  [.754,.58,.38,.21],[-.855,-.38,.382,.279],[-.55,-.715,.48,.282],
  [-.05,-1,-.09,.253],[.07,.99,-.12,.32],
  [-.966,.16,-.35,.48],[-.5,-.22,-.82,.391],[-.31,-.5,-.884,.36],
  [.3,.28,-.948,.409],[.3,.622,-.73,.285],[.026,.65,-.8,.316],[.277,-.476,-.81,.192],
  [.883,-.055,-.57,.42],[.85,-.38,-.38,.226]
].map(([x,y,z,r])=>[...unit(x,y,z),r])
const mountains=[
  [-.521,.454,.75,.23],[-.333,.39,.817,.175],[-.22,.282,.89,.135],[-.124,.334,.93,.115],
  [-.062,-.254,.84,.124],[.01,-.37,.91,.115],[.825,-.069,.353,.25],
  [-.842,-.447,.441,.168],[.705,.548,.36,.17],[-.22,.76,.708,.146]
].map(([x,y,z,r])=>[...unit(x,y,z),r])
export const CAMP=unit(-.046,.022,1)
export const habitability={
  garden:'Temperate',autumn:'Amber woodlands',alpine:'Highland forests',glacial:'Glacial',amethyst:'Crystal forests',ochre:'Arid',rose:'Bloom forests',tidal:'Oceanic',
  basalt:'Rocky',volcanic:'Volcanic',storm:'Gas giant',icegas:'Ice giant',bluegas:'Ice giant',rings:'Ringed giant'
}
export class Geography {
  constructor(meta,findSites=true) {
    this.k=meta.k
    this.meta=meta
    this.earth=meta.origin===0
    this.noise=noise3(this.k)
    this.barren=['volcanic','basalt'].includes(meta.biome)
    this.biome=meta.biome
    this.sites=[]
    this.blobs=continents
    this.spin=meta.star.sol?0:rand(meta.k,975)*TAU
    this.camp=meta.star.sol?CAMP:unit((rand(meta.k,922)-.5)*.235,(rand(meta.k,762)-.5)*.181,1)
    const s=Math.sin(this.spin),c=Math.cos(this.spin)
    const spin=([x,y,z,r])=>[x*c-y*s,y*c+x*s,z,r]
    this.ranges=mountains.map(spin)
    if(this.earth){
      const r=rng(hash(meta.k,163))
      this.blobs=continents.map(spin).map(([x,y,z,radius],i)=>{
        if(meta.star.sol)return [x,y,z,radius]
        const h=i<4?.073:.167
        const v=unit(x+(r()-.5)*2*h,y+(r()-.5)*2*h,z+(r()-.5)*2*h)
        const extent=.83+.35*r()
        return [...v,radius*extent]
      })
    }
    if(!this.earth) {
      const r=rng(hash(this.k,17))
      this.blobs=[[-.04,.015,.999,.345]]
      for(let j=0;j<23;j++){
        const y=r()*2-1,a=r()*TAU,m=Math.sqrt(1-y*y)
        this.blobs.push([Math.cos(a)*m,y,Math.sin(a)*m,.165+.295*r()])
      }
    }
    if(!meta.gas&&findSites)this.findSites()
  }
  sample(x,y,z) {
    const n=this.noise
    const continental=n(x*2.6+4.1,y*2.6-2,z*2.6+.61), humid=n(x*4-7.3,y*4+8.2,z*4+7)
    const med=n(x*8+14.9,y*8+22,z*8+2)
    const fine=n(x*20+5.2,y*20,z*20+3.95)
    const grain=n(x*47+7.3,y*47+.45,z*47-.52)
    const a=x+.132*humid+.057*med,b=y+.129*continental+.048*fine,c=z+.1*med+.042*fine
    let f=-1
    const blobs=this.blobs
    for(let j=0;j<blobs.length;j++){
      const v=blobs[j],dx=a-v[0],dy=b-v[1],dz=c-v[2]
      const dst=dx*dx+dy*dy+dz*dz
      if(dst>.66)continue
      f=Math.max(f,v[3]-Math.sqrt(dst))
    }
    f+=.126*continental+.068*med+.059*fine+.024*grain
    f+=this.barren?.25:this.biome==='ochre'?.085:this.biome==='tidal'?-.051:this.biome==='alpine'?.033:0
    const cap=Math.abs(y)+med*.025+fine*.026+grain*.01
    f=Math.max(f,(cap-.932)*2.7)
    const camp=(x-this.camp[0])**2+(y-this.camp[1])**2+(z-this.camp[2])**2
    f=Math.max(f,.158-.79*Math.sqrt(camp))
    let ridges=0
    if(f>0) {
      if(this.earth&&z>0){
        for(let j=0;j<this.ranges.length;j++){
          const v=this.ranges[j],dx=a-v[0],dy=b-v[1],dz=c-v[2]
          const l=dx*dx+dy*dy+dz*dz
          if(l<v[3]*v[3])ridges=Math.max(ridges,1-Math.sqrt(l)/v[3])
        }
      }
      const hills=n(x*5+2.4,y*5+13.2,z*5-1.2)
      const mask=clamp(Math.max(ridges*1.7+.31*med,(hills-.135)*1.6+.37*med),0,1.08)
      const spine=1-Math.abs(n(x*11+22.3+fine*.58,y*11+.86,z*11-7.55+med*.6))
      ridges=mask*(.42+.59*spine+.34*fine+.24*grain)*smooth(.017,.095,f)
    }
    const land=smooth(0,.13,f)
    let h=f<=0?Math.max(-.065,f*.4):.001+smooth(0,.04,f)*.011+land*(.009+med*.009+fine*.006+grain*.005)+(this.biome==='alpine'?.105:.086)*ridges
    if(cap>.85)h=mix(h,Math.min(h,.025+fine*.013),smooth(.85,.953,cap))
    if(camp<.039)h=mix(.019,h,smooth(.004,.039,camp))
    return {f,h,humid,med,fine,grain,cap}
  }
  height(p){
    if(this.meta.gas)return 1
    return 1+Math.max(0,this.sample(...p).h)
  }
  findSites() {
    const n=13600
    const points=[]
    for(let i=0;i<n;i++){
      const y=(i+.5)*2/n-1
      if(Math.abs(y)>.875)continue
      const a=i*2.39996323,r=Math.sqrt(1-y*y)
      const p=[r*Math.cos(a),y,r*Math.sin(a)]
      const info=this.sample(...p)
      if(info.f<.047||info.h>.0345)continue
      const score=info.h*.8+Math.abs(info.f-.139)*.39+Math.abs(y)*.015+rand(this.k,i)*.09
      points.push({p,score})
    }
    const list=this.sites
    list.push(this.camp)
    while(list.length<216) {
      let winner=null,min=Infinity
      for(const c of points){
        const d=dot(c.p,list[list.length-1])
        c.near=c.near===undefined?d:Math.max(c.near,d)
        const limit=list.length<=5?.972:list.length<24?.98:list.length<58?.988:list.length<119?.993:.996
        if(c.near>limit)continue
        const quality=c.score+(list.length<5?(1-c.near)*.61+(1-dot(c.p,this.camp))*.42:(1-c.near)*.077)
        if(quality<min){min=quality;winner=c}
      }
      if(!winner)break
      list.push(winner.p)
    }
    if(list.length<216)for(const q of points){
      if(list.every(p=>dot(p,q.p)<.998))list.push(q.p)
      if(list.length>=216)break
    }
    // An extreme seed can have tiny islands. Always supply a location for each town.
    for(let i=0;list.length<216;i++){
      const angle=i*2.4,lat=.1+.014*i
      list.push(unit(this.camp[0]+Math.cos(angle)*lat,this.camp[1]+Math.sin(angle)*lat,1))
    }
  }
}
