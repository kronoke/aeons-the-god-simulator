import {TAU,clamp} from './core.js'
import {moduleInfo,MODULE_LIMIT} from './energy.js'

// Outside and inside share the same berth numbers, ring entrances and
// radial trusses. The inside camera measures distances in metres.
export const METRES=4.5
export const HALF_SPAN=3.3
export const SPACE=0.34
export const dockName=i=>'Bay '+String(i+1).padStart(2,'0')
export const deckName=i=>moduleInfo(i).key==='dock'?dockName(i):moduleInfo(i).name
export function berth(i){
  if(!i)return {i,x:0,z:0,a:0,r:0,ring:0}
  const ring=i<=6?1:i<=18?2:i<=36?3:4
  const first=1+3*ring*(ring-1),index=i-first,r=ring*11+2
  const a=TAU*(index/(6*ring))-.18
  return {i,x:Math.sin(a)*r,z:Math.cos(a)*r,a,r,ring,first,index}
}
export function anchors(p){
  if(!p.ring)return []
  const n=p.ring-1
  const links=[n?p.first-6*n+Math.round(p.index*n/p.ring)%(6*n):0]
  if(p.index>0)links.push(p.i-1)
  if(p.index===p.ring*6-1)links.push(p.first)
  return links
}
export const doorDepth=room=>Math.sqrt(room.radius**2-HALF_SPAN**2)
export function layout(count){
  const rooms=Array.from({length:clamp(count,1,MODULE_LIMIT)},(_,i)=>{
    const p=berth(i),spec=moduleInfo(i)
    const radius=i===0?20.3:spec.key==='dock'||spec.key==='yard'?18:15.8
    return {...p,spec,radius,x:p.x*METRES,z:p.z*METRES,doors:[],blocks:[],name:deckName(i)}
  })
  const corridors=[]
  for(const a of rooms)for(const to of anchors(a)){
    const b=rooms[to],dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),angle=Math.atan2(dx,dz)
    const link={a,b,angle,dx:dx/d,dz:dz/d,d,start:doorDepth(a),end:d-doorDepth(b)}
    corridors.push(link)
    a.doors.push({angle:(angle+TAU)%TAU,to:b,link})
    b.doors.push({angle:(angle+Math.PI)%TAU,to:a,link})
  }
  for(const room of rooms)room.doors.sort((a,b)=>a.angle-b.angle)
  return {rooms,corridors}
}
export function locate(plan,x,z){
  for(const room of plan.rooms)if((x-room.x)**2+(z-room.z)**2<=(room.radius-SPACE)**2)return {room}
  for(const link of plan.corridors){
    const dx=x-link.a.x,dz=z-link.a.z
    const t=dx*link.dx+dz*link.dz
    if(t<link.start-1||t>link.end+1||Math.abs(dx*link.dz-dz*link.dx)>HALF_SPAN-SPACE)continue
    return {room:t<link.d*.5?link.a:link.b,link,t}
  }
  return null
}
export function passable(plan,x,z,spirit=false,lift=0){
  const place=locate(plan,x,z)
  if(!place)return false
  if(spirit||place.link)return true
  return !place.room.blocks.some(b=>lift<b.height&&(x-b.x)**2+(z-b.z)**2<(b.r+SPACE)**2)
}
export function walk(plan,eye,dx,dz,phase=false,lift=0){
  const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.18))
  for(let i=0;i<steps;i++){
    const nextX=eye.x+dx/steps,nextZ=eye.z+dz/steps
    if(passable(plan,nextX,nextZ,phase,lift)){
      eye.x=nextX;eye.z=nextZ
    }else if(passable(plan,nextX,eye.z,phase,lift))eye.x=nextX
    else if(passable(plan,eye.x,nextZ,phase,lift))eye.z=nextZ
  }
}
// Breadth first search makes signposts correct even as a partial outer
// ring is closed and provides shorter paths.
export function route(plan,from,to){
  if(!plan.rooms[from]||!plan.rooms[to])return []
  const seen=new Set([from]),queue=[[from]]
  for(const path of queue){
    const i=path.at(-1)
    if(i===to)return path
    for(const door of plan.rooms[i].doors)if(!seen.has(door.to.i)){
      seen.add(door.to.i)
      queue.push([...path,door.to.i])
    }
  }
  return []
}
