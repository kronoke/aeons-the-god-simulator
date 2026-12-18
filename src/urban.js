import {clamp,hash,rand,pick,TAU} from './core.js'

export const CORE=18,FRINGE=72
export const wardNames=['Northbank','Westgate','Southfield','Eastvale']
export const zones={
  homes:{title:'Residential',color:0x85c48b,info:'Housing fills faster near shops, parks and working public services.'},
  shops:{title:'Commerce',color:0x68b9ed,info:'Markets serve nearby households and need access to trade roads.'},
  work:{title:'Production',color:0xffbc62,info:'Farms and workshops supply food and materials. Large factories make nearby housing less attractive.'},
  civic:{title:'Services',color:0xd7a2ff,info:'Schools, clinics, parks and utilities raise local living standards.'}
}
export function frontage(index){
  const n=index-CORE
  const ward=n%4,row=Math.floor(n/24),slot=Math.floor(n%24/4)
  const street=(slot%2?1:-1)*(.5+Math.floor(slot/2))
  const u=10.68*street,v=-(40.1+row*10.63)
  const a=ward*TAU/4
  const x=u*Math.cos(a)+v*Math.sin(a),z=v*Math.cos(a)-u*Math.sin(a)
  return {ward,row,slot,u,v,x,z,a,radius:Math.hypot(x,z)}
}
const map=Array.from({length:FRINGE},(_,i)=>frontage(CORE+i))
const keyAt=(ward,row,col)=>CORE+ward+24*row+4*col
export const parcel=i=>map[i-CORE]
const blank=()=>({homes:0,work:0,shops:0,civic:0,lost:0,total:0,flow:1,comfort:1,freight:0,streets:[0,0,0],pollution:0})
const base={wards:[],lots:[],access:1,supply:1,appeal:1,employment:1,care:1}
// A district's layout depends on the entrance and existing zones. Pool
// identical choices so a long campaign does not allocate a fresh plan for
// each block at every census. Damage remains specific to one settlement.
const layouts=[],layoutBySeed=[]
const neighbors=map.map(p=>map.reduce((out,q,j)=>{
  if(q!==p&&q.ward===p.ward&&(p.u-q.u)**2+(p.v-q.v)**2<=244)out.push(j)
  return out
},[]))
const cache=[],damagedCache=new WeakMap()
function choose(d,p,seed,role){
  // The planning order always comes from the street entrance. Decisions
  // only consult older occupied lots, so extending a road never shuffles it.
  if(d.total===0)return p.ward===role%4?'shops':'homes'
  if(p.slot===1&&p.row===0)return p.ward===(role+1)%4?'work':'homes'
  if(d.total===2&&d.homes>1)return 'shops'
  if(!d.civic&&d.homes>=2)return 'civic'
  if(p.slot>3&&d.work<Math.ceil((d.homes+1)*.37))return 'work'
  if(d.shops*3<d.homes&&p.slot<3)return 'shops'
  if(d.civic*3.3<d.homes&&p.slot<4)return 'civic'
  if(p.slot>3&&p.ward===(role+1)%4&&rand(seed,p.row,p.slot)<.78)return 'work'
  return 'homes'
}
const kinds=(zone,p,age,k,role)=>{
  if(zone==='homes')return age<=2?'round':age>=12?'habitat':age>=9&&p.slot<3?'highrise':'home'
  if(zone==='work')return age<8||p.slot===5&&role===0?'field':age>=12?'reactor':'mill'
  if(zone==='shops')return age>=9?'exchange':'market'
  const service=(p.ward+p.row+role)%4
  return service===0?'park':service===1?'school':service===2?'clinic':age>=8?'utility':'park'
}
export function districts(s,age,total=s.built+(s.outskirts||0)){
  if(total<=CORE)return base
  const role=s.role||0,serial=s.serial??s.i,n=Math.min(CORE+FRINGE,total)
  const k=role*7+serial%7
  let layout=layoutBySeed[k]
  if(!layout){
    const d=[blank(),blank(),blank(),blank()],seed=hash(serial%7,role)
    const plan=map.map(p=>{
      const ward=d[p.ward],zone=choose(ward,p,seed,role)
      ward.total++;ward[zone]++
      return zone
    })
    const id=role+plan.join('.')
    layout=layouts.find(l=>l.id===id)
    if(!layout){layout={id,plan,index:layouts.length};layouts.push(layout)}
    layoutBySeed[k]=layout
  }
  const era=age<3?0:age<8?1:age===8?2:age<12?3:4
  const index=(layout.index*5+era)*FRINGE+(n-CORE-1)
  let damaged=null,key=index
  if(s.scars?.length){
    for(const d of s.scars)if(d.i>=CORE){
      if(!damaged){damaged=new Set();key=index+':'}
      damaged.add(d.i);key+=d.i+'.'
    }
    if(damaged&&damagedCache.get(s)?.key===key)return damagedCache.get(s)
  }
  if(!damaged&&cache[index])return cache[index]
  const wards=[blank(),blank(),blank(),blank()],lots=[]
  for(let i=CORE;i<n;i++){
    const p=parcel(i),d=wards[p.ward]
    const zone=layout.plan[i-CORE]
    const kind=kinds(zone,p,age,k,role)
    d.total++;d[zone]++
    d.streets[p.row]=p.slot+1
    if(damaged?.has(i))d.lost++
    lots[i-CORE]={zone,kind}
  }
  for(const [j,d] of wards.entries()){
    if(!d.total)continue
    // Busy arterial streets carry freight, commerce and service traffic.
    // Emergency access to adjoining blocks suffers when a frontage fails.
    const blocked=(damaged?.has(keyAt(j,0,0))||damaged?.has(keyAt(j,0,1)))?.28:0
    const loads=d.work*1.84+d.shops*1.33+d.homes*.57
    const capacity=(age>=12?22:age>=8?16:age>=3?10:7)+d.streets.filter(n=>n>0).length*1.14
    d.freight=Math.round(loads*12)
    d.flow=clamp(Math.min(1,capacity/Math.max(1,loads))-blocked-d.lost*1.29/d.total,.12,1)
    d.pollution=age>=8&&age<12?clamp(.087*d.work):.014*d.work
    d.comfort=clamp(.54+d.flow*.26+d.civic*.13+d.shops*.048-d.pollution*.65-d.lost/d.total*.4,.13,1)
  }
  for(let i=CORE;i<n;i++){
    const p=parcel(i),lot=lots[i-CORE],ward=wards[p.ward]
    let v=.32+.28*ward.flow+.22*ward.comfort,nearby=0
    for(const off of neighbors[i-CORE]){
      const j=off+CORE
      if(j>=n)break
      nearby++
      const other=lots[j-CORE]
      if(damaged?.has(j))v-=.14
      else if(other.zone==='civic')v+=.124
      else if(other.zone==='shops'&&lot.zone==='homes')v+=.075
      else if(other.zone==='homes'&&lot.zone==='shops')v+=.087
      else if(other.kind==='mill'&&lot.zone==='homes')v-=.13
      else v+=.018
    }
    lot.value=clamp(v,.1,.99);lot.nearby=nearby
    lot.connected=ward.flow>.38
  }
  const avg=field=>wards.reduce((x,d)=>x+d[field],0)/4
  const access=avg('flow'),care=avg('comfort')
  const supply=clamp(.94+avg('work')*.046+access*.055,.73,1.16)
  const appeal=clamp(.84+care*.14+access*.072,.72,1.09)
  const employment=clamp(.56+(avg('shops')+avg('work')+avg('civic'))*1.09/(avg('homes')+1),.55,1)
  const result={wards,lots,access,supply,appeal,care,employment,key}
  if(damaged)damagedCache.set(s,result)
  else cache[index]=result
  return result
}
