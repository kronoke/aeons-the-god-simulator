import {STARS,GALAXIES,TAU,hash,rand,nameOf,origins,galaxyMeta,starMeta,worldMeta,galaxyPos,systemPos,clamp} from './core.js'

// Free-flight coordinates use three independent offsets. Never add a
// moon-sized distance to a number measured in billions of light-years.
export const LY=9460730472580.8,AU=149597870.7,EDGE=46e9
export const rates=[1,50,2000,20000,299792.458,AU*.05,AU,100*AU,LY*.1,LY*3,LY*100,LY*4000,LY*1e5,LY*3e6,LY*1e8,LY*1e9,LY*10e9]
export const speedLabels=['1 km/s','50 km/s','2,000 km/s','20,000 km/s','Light speed','0.05 AU/s','1 AU/s','100 AU/s','0.1 ly/s','3 ly/s','100 ly/s','4,000 ly/s','100,000 ly/s','3 Mly/s','100 Mly/s','1 Gly/s','10 Gly/s']
const N=16384,P=8192
const GSTEP=2*EDGE/N,SSTEP=124000/P
const unpack=(n,width)=>[n%width,Math.floor(n/width)%width,Math.floor(n/width**2)]
const pack=(x,y,z,n)=>x+n*(y+n*z)
const spatial=(key,n,width,step)=>unpack(n,width).map((p,i)=>(p-width*.5+.13+.74*rand(key,n,Math.floor(n/4294967296),i))*step)
const delta=(a,b)=>a.map((x,i)=>x-b[i])
const zero=[0,0,0]
export const wide=(seed,x,k)=>hash(seed,x,Math.floor(x/4294967296),k)
export const active=(g,s)=>g<GALAXIES&&s<STARS
export function galactic(seed,g){
  if(g<GALAXIES)return galaxyPos(seed,g).map(x=>x*43.8e9)
  return spatial(hash(seed,2094),g-GALAXIES,N,GSTEP)
}
export const solar=(seed,g,s)=>active(g,s)?systemPos(seed,g*STARS+s).map(n=>n*48500):
  spatial(wide(seed,g,1803),s-STARS,P,SSTEP)
export const galaxyName=(seed,g)=>g<GALAXIES?galaxyMeta(seed,g).name:nameOf(wide(seed,g,736))+' '+(g%1000+1)
export const knownAddress=(id,ix)=>({g:Math.floor(id/STARS),s:id%STARS,ix})
export const labelDistance=n=>{
  const d=Math.abs(n),ly=d/LY
  const fmt=x=>x.toLocaleString('en-US',{maximumFractionDigits:x>=100?0:x>=1?2:3})
  return ly>=1e9?fmt(ly/1e9)+' Gly':ly>=1e6?fmt(ly/1e6)+' Mly':ly>=.05?fmt(ly)+' ly':
    d>.01*AU?fmt(d/AU)+' AU':fmt(d)+' km'
}
export const keyOf=p=>p.g+'/'+p.s+'/'+p.ix
export function primary(seed,g,s) {
  let sysSeed=seed,id=g*STARS+s
  if(!active(g,s)){
    sysSeed=wide(wide(seed,g,11),s,3)
    id=hash(sysSeed,77)%(STARS*GALAXIES)
    while(origins(sysSeed).some(x=>x.home===id))id=(id+1)%(STARS*GALAXIES)
  }
  const star=starMeta(sysSeed,id)
  const radius=star.sol?696340:Math.round(210000+rand(sysSeed,id,354)**1.4*1380000)
  return {sysSeed,id,star,radius}
}
export function orbitalKm(seed,id,ix){
  if(ix<0)return zero
  const m=worldMeta(seed,id,ix)
  // A chart epoch is shared by all free-flight observers. Overlay map
  // orbits are animated on a compressed time and distance scale.
  const angle=rand(seed,id,ix,391)*TAU
  const tilt=(rand(m.k,114)-.5)*(m.moon?.36:.15)
  const r=m.moon?(m.star.sol&&ix===12?384400:worldMeta(seed,id,m.moon.parent).radius*(12+12*m.moon.n+6*rand(m.k,14))):m.au*AU
  const parent=m.moon?orbitalKm(seed,id,m.moon.parent):zero
  return [parent[0]+Math.sin(angle)*r,parent[1]+Math.cos(angle)*Math.sin(tilt)*r,parent[2]+Math.cos(angle)*Math.cos(tilt)*r]
}
export function address(seed,g,s=-1,ix=-1){
  const galaxy=galaxyName(seed,g)
  if(s<0)return {g,s:-1,ix:-1,name:galaxy,galaxy,kind:'galaxy',radius:53000*LY,km:zero,color:'#ffd3a0',mapped:g<GALAXIES}
  const {sysSeed,id,star,radius}=primary(seed,g,s)
  const m=ix>=0?worldMeta(sysSeed,id,ix):null
  return {g,s,ix,id,sysSeed,m,star,galaxy,mapped:active(g,s),name:m?m.name:star.sun,kind:m?m.moon?'moon':m.gas?'giant':'planet':'star',
    radius:m?.radius||radius,km:orbitalKm(sysSeed,id,ix),color:m?m.gas?'#fbae72':'#87e8ff':star.color}
}
export function validAddress(seed,p){
  if(!p||![p.g,p.s,p.ix].every(Number.isSafeInteger)||p.g<0||p.g>=N**3+GALAXIES||p.s< -1||p.s>=P**3+STARS||p.ix< -1||p.ix>112)return false
  if(p.g>=GALAXIES&&p.s>=0&&p.s<STARS)return false
  if(Math.hypot(...galactic(seed,p.g))>EDGE)return false
  return p.s<0?p.ix===-1:p.ix<primary(seed,p.g,p.s).star.total
}
export const compact=p=>({g:p.g,s:p.s,ix:p.ix})
export function offset(seed,from,to){
  const a=from.g===to.g?zero:delta(galactic(seed,to.g),galactic(seed,from.g))
  const b=from.g===to.g&&from.s===to.s?zero:delta(to.s<0?zero:solar(seed,to.g,to.s),from.s<0?zero:solar(seed,from.g,from.s))
  return a.map((v,i)=>(v+b[i])*LY+(to.km?.[i]||0)-(from.km?.[i]||0))
}
// Sparse spatial cells are streamed at the camera, even far beyond the
// populated chart. The cell address, rather than arrival order, sets the seed.
export function sector(seed,g,position,span=2){
  const cosmic=g===null
  const width=cosmic?N:P,step=cosmic?GSTEP:SSTEP
  if(position.some(x=>Math.abs(x)>step*width*.51))return []
  const [x,y,z]=position.map(x=>clamp(Math.floor(x/step+width*.5),0,width-1))
  const out=[]
  for(let i=Math.max(0,x-span);i<=Math.min(width-1,x+span);i++)
  for(let j=Math.max(0,y-span);j<=Math.min(width-1,y+span);j++)
  for(let k=Math.max(0,z-span);k<=Math.min(width-1,z+span);k++){
    const n=pack(i,j,k,width)
    const index=n+(cosmic?GALAXIES:STARS)
    const xyz=cosmic?galactic(seed,index):solar(seed,g,index)
    const r=Math.hypot(...xyz)
    if(cosmic?r>EDGE:r>59500||Math.abs(xyz[1])>Math.max(3400,12000-.36*r))continue
    out.push({index,xyz,distance:Math.hypot(...delta(xyz,position))})
  }
  return out.sort((a,b)=>a.distance-b.distance)
}
// Brighter field stars and galaxies sampled at coarser intervals are also
// addresses. A player can jump to any of them, save, then fly in by hand.
export function galaxyShape(seed,g){
  const key=wide(seed,g,8597)
  const style=g===0?0:g===1?1:hash(key,479)%8
  const type=['Spiral','Barred spiral','Ring','Elliptical','Twin spiral','Island cluster','Lenticular','Flocculent spiral'][style]
  const arms=style===0?4:style===7?6:style===1||style===4?2:3
  const handedness=rand(key,30)<.5?-1:1
  return {key,style,type,arms,winding:(6+rand(key,5)*10)*handedness,angle:rand(key,76)*TAU}
}
export function field(seed,g,count){
  const cosmic=g===null,width=cosmic?N:P
  const key=cosmic?seed:wide(seed,g,6371),out=[]
  const form=cosmic?null:galaxyShape(seed,g)
  for(let i=0;i<count;i++){
    let x,y,z
    if(cosmic){
      x=rand(key,i,3)-.5;y=rand(key,i,4)-.5;z=rand(key,i,5)-.5
      if(x*x+y*y+z*z>.2497)continue
    }else{
      const {angle,arms,style,winding}=form
      const jitter=rand(key,i,3),r=rand(key,i,5),k=rand(key,i,15)
      const core=i%7===0
      const radius=core?.091*r**.84:style===2?.237+.150*r:style===3?.386*r**.75:.435*Math.sqrt(r)
      const spread=style===7?1.1:style===4?.35:.61
      const polar=i%arms*TAU/arms+radius*winding+(jitter+k-1)*spread
      const a=core||i%9===0||[2,3,6].includes(style)?TAU*jitter:polar
      let xx=radius*Math.cos(a),zz=radius*Math.sin(a)
      if(!core&&style===1&&r<.15){xx=.39*(r/.15-.5);zz*=.12}
      if(!core&&style===5){
        const cluster=(i%5)*TAU/5
        xx=.219*Math.sin(cluster)+xx*.36;zz=.22*Math.cos(cluster)+zz*.3
      }
      if(style===6||style===3)zz*=style===6?.44:.82
      const height=style===3?.123:.024+(1-radius*2)*.049
      x=xx*Math.cos(angle)-zz*Math.sin(angle)
      y=(rand(key,i,21)-.5)*height
      z=zz*Math.cos(angle)+xx*Math.sin(angle)
    }
    const n=pack(...[x,y,z].map(v=>Math.floor((v+.5)*width)),width)
    const index=n+(cosmic?GALAXIES:STARS)
    const xyz=cosmic?galactic(seed,index):solar(seed,g,index)
    if(!cosmic||Math.hypot(...xyz)<=EDGE)out.push({index,xyz})
  }
  return out
}


export function fieldStar(seed,g,i){
  // Convert a projected chart point into a permanent star address.
  const k=wide(seed,g,i),a=TAU*rand(k,233),r=47000*Math.sqrt(rand(k,55))
  return cellStar(g,[r*Math.cos(a),2900*(rand(k,67)-.5),r*Math.sin(a)])
}
export function cellStar(g,xyz){
  const coord=xyz.map(x=>clamp(Math.floor(x/SSTEP+P*.5),0,P-1))
  return {g,s:STARS+pack(...coord,P),ix:-1}
}


// Coarse map samples are real fine-grid addresses. A picked light keeps
// its location as finer cells arrive and as the player crosses into flight.
export function mapLevel(g,zoom){
  return clamp(Math.floor(Math.log2(Math.max(1,zoom)*.89)),0,g===null?10:9)
}
export function mapRegion(seed,g,position,level,span=8){
  const cosmic=g===null,width=cosmic?N:P,step=cosmic?GSTEP:SSTEP
  const stride=Math.max(1,(width/16)>>level),cells=width/stride
  const [x,y,z]=position.map(x=>clamp(Math.floor(x/(step*stride)+cells/2),0,cells-1))
  const key=cosmic?hash(seed,34,level):wide(seed,g,473+level)
  const list=[]
  for(let i=Math.max(0,x-span);i<=Math.min(cells-1,x+span);i++)
  for(let j=Math.max(0,y-span);j<=Math.min(cells-1,y+span);j++)
  for(let k=Math.max(0,z-span);k<=Math.min(cells-1,z+span);k++){
    const h=hash(key,i,j,k)
    const n=pack(i*stride+h%stride,j*stride+(h>>>10)%stride,k*stride+(h>>>20)%stride,width)
    const index=n+(cosmic?GALAXIES:STARS)
    const xyz=cosmic?galactic(seed,index):solar(seed,g,index)
    const r=Math.hypot(...xyz)
    if(cosmic?r>EDGE:r>59500||Math.abs(xyz[1])>Math.max(3400,12000-.36*r))continue
    list.push({index,xyz})
  }
  return {list,key:[x,y,z],stride,size:step*stride}
}
export const mapScale=g=>g===null?EDGE:59500
export function mapClamp(g,v){
  if(g!==null)v[1]=clamp(v[1],-Math.max(.054,.196-.36*Math.hypot(v[0],v[2])),Math.max(.054,.196-.36*Math.hypot(v[0],v[2])))
  const norm=Math.hypot(...v)
  return norm>1?v.map(k=>k/norm):v
}
export function coordinates(p){
  return [p.g,...(p.s>=0?[p.s]:[]),...(p.ix>=0?[p.ix]:[])].map(n=>n.toString(36).toUpperCase()).join(' · ')
}
export function parseCoordinates(seed,text){
  if(typeof text!=='string'||text.length>48)return null
  const parts=text.trim().toLowerCase().split(/\s*(?:[.·/\-]|\s)\s*/)
  if(!parts.length||parts.length>3||!parts.every(s=>/^[a-z0-9]{1,9}$/.test(s)))return null
  const [g,s=-1,ix=-1]=parts.map(k=>parseInt(k,36)),p={g,s,ix}
  return validAddress(seed,p)?p:null
}
