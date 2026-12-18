import test from 'node:test'
import assert from 'node:assert/strict'
import {MODULE_LIMIT} from '../src/energy.js'
import {layout,route,walk,locate,passable,berth,METRES} from '../src/stationLayout.js'

test('Every growth stage has a route to command and preserves the previous stations and gangways',()=>{
  let last=[]
  for(let i=1;i<=MODULE_LIMIT;i++){
    const plan=layout(i)
    assert.equal(plan.rooms.length,i)
    assert.deepEqual(plan.corridors.slice(0,last.length).map(l=>[l.a.i,l.b.i]),last)
    last=plan.corridors.map(l=>[l.a.i,l.b.i])
    assert.equal(last.length,new Set(last.map(([a,b])=>[a,b].sort().join('/'))).size)
    for(const room of plan.rooms){
      assert.equal(room.x,berth(room.i).x*METRES)
      assert.equal(room.z,berth(room.i).z*METRES)
      const path=route(plan,room.i,0)
      assert.equal(path.at(-1),0)
      assert.equal(path.length,room.ring+1)
      assert.ok(room.doors.every(d=>d.to.doors.some(e=>e.to===room&&e.link===d.link)))
    }
    assert.deepEqual(route(plan,0,i),[])
  }
  assert.equal(last.length,120)
})

test('All 120 skybridges accept travel on foot in both directions with no missing seams',()=>{
  const plan=layout(61)
  for(const l of plan.corridors){
    assert.ok(l.end-l.start>6.5)
    for(const side of [-2.79,0,2.79]){
      const v={x:l.a.x+side*l.dz+l.dx*(l.start-4),z:l.a.z-side*l.dx+l.dz*(l.start-4)}
      const from={...v},d=l.end-l.start+8
      assert.equal(locate(plan,v.x,v.z).room,l.a)
      walk(plan,v,l.dx*d,l.dz*d)
      assert.equal(locate(plan,v.x,v.z)?.room,l.b)
      walk(plan,v,-l.dx*d,-l.dz*d)
      assert.ok(Math.hypot(v.x-from.x,v.z-from.z)<.00001)
    }
  }
})

test('Long steps stop at cargo and station walls while levitation or spirit form crosses furniture',()=>{
  const plan=layout(1)
  plan.rooms[0].blocks.push({x:0,z:0,r:2,height:2.5})
  const p={x:0,z:9}
  walk(plan,p,0,-18)
  assert.ok(p.z>2)
  assert.equal(passable(plan,0,0,false,2),false)
  assert.equal(passable(plan,0,0,false,2.6),true)
  walk(plan,p,0,-90,true)
  assert.ok(p.z< -19&&p.z> -20)
  assert.equal(passable(plan,0,-35,true,8),false)
})
