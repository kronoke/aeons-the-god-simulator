import test from 'node:test'
import assert from 'node:assert/strict'
import {Universe} from '../src/sim.js'
import {BLOCK,HOUSES,HOUSE_SIZE,resident,rosterYear,schedule,motion,neighborhoodMotion} from '../src/residents.js'

test('The founders, first child, neighborhood, house and address persist across visits',()=>{
  const u=new Universe(329),c=u.observer
  const make=(i,year)=>resident(c,c.worlds[0],c.settlements[0],i,year)
  assert.equal(make(0,1).name,'Mira')
  assert.equal(make(1,1).name,'Oren')
  assert.equal(make(0,2).family,make(1,2).family)
  u.step(10)
  const first=make(2,u.year)
  assert.equal(first.child,true)
  assert.equal(first.years,0)
  assert.ok(schedule(first,1,0).tasks.every(t=>t.indoor))
  assert.equal(make(2,u.year+15).child,false)
  assert.notEqual(make(0,1).k,make(0,95).k)
  u.step(964)
  const year=rosterYear(u,{year:u.year+400})
  assert.equal(year,u.year)
  const end=c.settlements[0].people-1
  for(const n of [0,1,3,4,5,19,20,21,1033,end]){
    const r=make(n,year)
    assert.equal(r.house,Math.floor(n/HOUSE_SIZE)%HOUSES.length)
    assert.equal(r.home,Math.floor(n/HOUSE_SIZE))
    assert.equal(r.index,n%BLOCK)
    assert.deepEqual(r,make(n,year))
    assert.ok(r.name&&r.family&&r.role)
    const plan=schedule(r,HOUSES.length,c.age)
    assert.ok(plan.tasks.some(t=>t.pose==='sleep'))
    assert.ok(plan.tasks.every(t=>t.duration>0))
    if(r.years>=3)assert.ok(plan.tasks.some(t=>!t.indoor&&t.pose==='walk'))
    const p=motion(plan,34)
    assert.ok(Math.abs(p.x-motion(plan,plan.duration+34).x)<1e-6)
  }
})

test('Path separation reduces collisions at full occupancy while retaining activities',()=>{
  const u=new Universe(329),c=u.observer
  u.step(490)
  const rigs=Array.from({length:BLOCK},(_,i)=>{
    const citizen=resident(c,c.worlds[0],c.settlements[0],i,u.year)
    return {citizen,plan:schedule(citizen,HOUSES.length,c.age),size:citizen.child?1.08:1.76}
  })
  const collisions=[0,0]
  for(let i=0;i<2400;i++){
    const t=i/20
    const original=rigs.map(r=>motion(r.plan,t)),separated=neighborhoodMotion(rigs,t,HOUSES.length)
    for(let a=0;a<BLOCK;a++){
      assert.equal(original[a].label,separated[a].label)
      for(let b=a+1;b<BLOCK;b++)for(let n=0;n<2;n++){
        const states=n===0?original:separated
        const x=states[a],y=states[b]
        if(x.pose==='sleep'||y.pose==='sleep')continue
        if(Math.hypot(x.x-y.x,x.z-y.z)<.36)collisions[n]++
      }
    }
  }
  assert.ok(collisions[1]<collisions[0]*.04)
})
