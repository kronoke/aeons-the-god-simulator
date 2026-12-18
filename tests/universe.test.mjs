import test from 'node:test'
import assert from 'node:assert/strict'
import {AGES, CIVS, FIRST_SEED, GALAXIES, STARS, UNLOCK, hash, origins, starMeta, worldMeta, galaxyMeta} from '../src/core.js'
import {Geography} from '../src/geography.js'
import {Universe, colonyTowns} from '../src/sim.js'
import {Multiverse, beliefName} from '../src/multiverse.js'
import {census, Clock} from '../src/chronology.js'
import {loadData} from '../src/storage.js'
import {residentCount} from '../src/residents.js'

const sum=(xs,f)=>xs.reduce((n,x)=>n+f(x),0)
const snapshot=x=>JSON.parse(JSON.stringify(x))
const humanTarget=u=>({id:u.observer.home,ix:u.observer.homeIx})
const check=actual=>assert.ok(actual.ok,actual.reason)
const checkCounts=u=>{
  for(const c of u.civs) {
    const w=c.worlds[0]
    assert.equal(c.pop,sum(c.worlds,p=>p.pop))
    assert.equal(c.colonyPop,c.pop-w.pop)
    assert.equal(c.settlements.length,new Set(c.settlements.map(s=>s.i)).size)
    assert.equal(sum(c.settlements,s=>s.people),w.pop)
    assert.equal(w.pop,Math.floor(c.basePop))
    assert.equal(c.worlds.length,new Set(c.worlds.map(w=>w.id*100+w.ix)).size)
    assert.ok(c.settlements.every(s=>s.people>=1&&Number.isInteger(s.people)&&s.built>=0&&s.built<=18))
    for(const f of [0,.013,.511,.997]){
      assert.equal(sum(c.settlements,s=>residentCount(u,w,s,f)),census(c,u.t,f,w))
    }
  }
}

test('Fresh starts span the playable universe, keeping two founders and hidden peers',()=>{
  const galaxies=new Set(),stars=new Set(),orbits=new Set(),planets=new Set()
  for(let i=0;i<1024;i++){
    const seed=hash(i,329)
    const list=origins(seed),origin=list[0]
    assert.equal(new Set(list.map(p=>p.home)).size,CIVS.length)
    assert.equal(new Set(list.map(p=>p.g)).size,CIVS.length-3)
    assert.equal(origin.home,origin.g*STARS+origin.s)
    assert.equal(galaxyMeta(seed,origin.g).name,origin.galaxy)
    for(const p of list) {
      const meta=worldMeta(seed,p.home,p.ix)
      assert.equal(meta.origin,p.id)
      assert.equal(meta.name,p.world)
      assert.equal(meta.star.sun,p.star)
      assert.ok(meta.star.solid.includes(p.ix))
      assert.ok(meta.star.count>=9&&meta.star.count<=15)
      assert.ok(!meta.gas&&!meta.moon&&meta.star.moons[p.ix].length)
    }
    planets.add(origin.world);stars.add(origin.home);galaxies.add(origin.g);orbits.add(origin.ix)
    if(i<24){
      const u=new Universe(seed)
      assert.equal(u.total,2)
      assert.deepEqual([...u.known],[0])
      assert.equal(u.scope,0)
      for(const c of u.civs){
        assert.equal(c.worlds[0].pop,2)
        assert.equal(c.age,0)
        assert.equal(c.log.at(-1).t,0)
        assert.equal(u.visible(u.systems[c.home]),c.id===0)
      }
      const g=new Geography(worldMeta(seed,origin.home,origin.ix))
      assert.equal(g.sites.length,216)
      assert.ok(g.sample(...g.sites[0]).f>.1)
      for(const p of g.sites.slice(0,208))assert.ok(g.sample(...p).f>0)
      u.step(40)
      assert.ok(u.civs.every(c=>c.pop>2&&c.progress>0))
      assert.ok(new Set(u.civs.map(c=>c.progress)).size>5)
      assert.equal(u.known.size,1)
      const other=u.civs[1]
      assert.ok(!u.intervene('storm',{id:other.home,ix:other.homeIx}).ok)
    }
  }
  assert.equal(galaxies.size,GALAXIES)
  assert.ok(stars.size>700)
  assert.equal(orbits.size,3)
  assert.ok(planets.size>=45)
})

test('Continuous clocks, 8×, pausing, births and time away agree',()=>{
  const m=new Multiverse(24),clock=new Clock(m)
  const mirrored=new Multiverse(24),fast=new Clock(mirrored,{speed:8})
  clock.advance(19.8)
  assert.equal(m.root.total,2)
  clock.advance(.2)
  assert.equal(m.root.total,3)
  clock.paused=true;clock.advance(1000)
  assert.equal(m.root.t,10)
  clock.paused=false
  for(let i=0;i<5000;i++)clock.advance(.619)
  fast.advance((20+5000*.619)/8)
  assert.equal(fast.year,clock.year)
  assert.equal(m.root.t,mirrored.root.t)
  assert.ok(Math.abs(clock.fraction-fast.fraction)<1e-8)
  assert.equal(m.root.total,mirrored.root.total)
  const data={save:m.save(),clock:clock.snapshot(),when:Date.now()-360000}
  const normal=loadData(data,{away:false},true)
  assert.equal(normal.worlds.root.t,m.root.t)
  const away=loadData(data,{away:true},true)
  assert.ok(away.worlds.root.t>m.root.t)
  assert.equal(loadData({...data,view:{visit:{hold:true}}},{away:true},true).elapsed,0)
  assert.equal(loadData({...data,clock:{paused:true}},{away:true},true).elapsed,0)
})

test('Each age, first contact, galaxy connections and every solid world are reachable unaided',()=>{
  for(const seed of [FIRST_SEED,1,1807893554,88364444]){
    const m=new Multiverse(seed),u=m.root,c=u.observer,clock=new Clock(m,{speed:8,length:80})
    let firstContact=0,arrival=0,model=0,full=0
    const unlocked=[]
    u.onUnlock=n=>unlocked.push(n)
    while(u.t<2000){
      clock.advance(clock.interval/8)
      if(u.t%210===0)checkCounts(u)
      if(!model&&c.simulation)model=c.age
      if(!firstContact&&u.known.size>1)firstContact=c.age
      if(u.scope<2)assert.equal(u.known.size,1)
      if(u.scope<3)assert.ok([...u.known].every(id=>u.civs[id].origin.g===c.origin.g))
      if(u.finalTime&&!arrival)arrival=clock.played/3600
      if(!full&&u.systems.every(s=>s.planets.length===s.max)&&u.systems.filter(Boolean).length===GALAXIES*STARS)full=clock.played/3600
    }
    assert.equal(model,11)
    assert.equal(firstContact,14)
    assert.deepEqual(unlocked,[1,2,3])
    assert.equal(c.age,AGES.length-1)
    assert.equal(c.entered.length,AGES.length)
    assert.ok(UNLOCK.every(a=>Number.isFinite(c.entered[a])))
    assert.equal(u.known.size,CIVS.length)
    assert.ok(arrival>=64&&arrival/8<=12)
    assert.ok(full>=64&&full/8<=12)
    assert.ok(c.systems.length>1&&c.galaxies.length>1)
    assert.equal(u.filled,GALAXIES)
    assert.equal(u.totalWorlds,sum(u.systems,s=>s.max))
    assert.ok(u.totalWorlds>60000&&u.total>1e14)
    assert.ok(u.civs.every(v=>v.age===17&&v.simulation&&v.belief===3))
    assert.equal(c.log.filter(e=>e.type==='age').length,17)
    for(const sys of u.systems) {
      const star=starMeta(seed,sys.id)
      assert.equal(sys.planets.length,star.solid.length)
      assert.ok(sys.planets.every(p=>star.solid.includes(p.ix)))
    }
    checkCounts(u)
    console.log('seed',seed,'connected at',arrival.toFixed(2),'hours • all',u.totalWorlds,'solid worlds settled at',(full/8).toFixed(2),'hours at 8×')
  }
})


test('A blessing increases growth, a blight slows it, a tempest damages a town and survivors rebuild',()=>{
  const [blessed,plain,dry]=[0,1,2].map(()=>new Universe(1359))
  check(blessed.intervene('rain'));check(dry.intervene('drought'))
  for(const u of [blessed,plain,dry])u.step(48)
  assert.ok(blessed.total>plain.total&&plain.total>dry.total)
  assert.ok(blessed.observer.progress>plain.observer.progress&&plain.observer.progress>dry.observer.progress)
  const u=plain,c=u.observer,town=c.settlements[0]
  const pop=u.total
  assert.ok(town.built>0)
  check(u.intervene('storm'))
  assert.equal(town.built,0)
  assert.ok(u.total<pop&&u.total>=2)
  checkCounts(u)
  u.step(35)
  assert.ok(town.built>0)
  u.step(80)
  const age=c.age
  check(u.intervene('fall'))
  assert.equal(c.age,age-1)
  u.step(21)
  assert.equal(c.progress,0)
  assert.equal(c.belief,2)
  check(u.intervene('wisdom'))
  assert.equal(c.dark,0);assert.ok(c.progress>=.399)
  check(u.intervene('drought'))
  assert.equal(beliefName(c),'Fear')
  u.step(200)
  assert.ok(c.age>=age)
  checkCounts(u)
  check(blessed.intervene('rain'))
  check(blessed.intervene('wisdom'))
  check(blessed.intervene('rain'))
  assert.equal(beliefName(blessed.observer),'Devotion')
})

test('Guidance respects geography and shifts from moving a camp to founding a new settlement',()=>{
  const u=new Universe(0),c=u.observer
  const g=new Geography(worldMeta(u.seed,c.home,c.homeIx))
  assert.equal(u.intervene('guide',{point:[0,1,0]}).ok,false)
  assert.equal(u.actions.length,0)
  const point=g.sites[15]
  check(u.intervene('guide',{point}))
  assert.equal(c.settlements.length,1)
  assert.ok(c.sites[0].every((p,i)=>Math.abs(p-point[i])<.00001))
  u.step(42)
  const count=c.settlements.length
  assert.equal(u.intervene('guide',{point}).ok,false)
  check(u.intervene('guide',{point:g.sites[52]}))
  assert.equal(c.settlements.length,count+1)
  checkCounts(u)
  const copy=Universe.restore(u.seed,u.t,snapshot(u.actions))
  assert.deepEqual(copy.observer.sites,c.sites)
  assert.deepEqual(copy.observer.settlements,c.settlements)
  assert.deepEqual(copy.observer.log,c.log)
})

test('Guided arks, colony homes, recovery, and maps after a dark age',()=>{
  const u=new Universe(FIRST_SEED),c=u.observer
  const moon={id:c.home,ix:12}
  assert.equal(u.intervene('guide',moon).ok,false)
  while(u.scope===0)u.tick()
  assert.equal(u.intervene('guide',{id:c.home,ix:5}).ok,false)
  const before=c.pop
  check(u.intervene('guide',moon))
  assert.equal(c.pop,before)
  checkCounts(u)
  check(u.intervene('fall'))
  assert.equal(u.scope,1)
  u.step(120)
  const w=u.getWorld(moon.id,moon.ix)
  assert.ok(w.pop>2)
  const actual=w.pop
  check(u.intervene('storm',moon))
  assert.ok(w.pop<actual)
  checkCounts(u)
  u.step(100)
  assert.ok(w.pop>=actual)
  check(u.intervene('storm',moon));check(u.intervene('storm',moon))
  assert.equal(c.frontier.filter(p=>p===w).length,1)
  const towns=colonyTowns(u.seed,w,u.t)
  assert.equal(sum(towns,s=>s.people),w.pop)
  assert.ok(towns.every(s=>s.people>0))
  assert.equal(sum(towns,s=>residentCount(u,w,s,.5)),census(c,u.t,.5,w))
  u.step(90)
  assert.equal(w.pop,w.max)
  assert.ok(!c.frontier.includes(w))
  checkCounts(u)
})

test('Models grow while unattended. Parent, child and grandchild actions survive saves',()=>{
  const tree=new Multiverse(73530002)
  const root=tree.root
  check(root.intervene('rain'))
  root.step(731)
  assert.ok(root.observer.simulation)
  assert.ok(!tree.enter(1))
  assert.ok(tree.enter(0))
  const child=tree.active
  assert.equal(child.t,root.t-root.observer.simulation.t)
  assert.notEqual(child.seed,root.seed)
  check(child.intervene('fall'))
  const ct=child.t
  tree.exit()
  tree.step(27)
  assert.ok(tree.enter(0))
  assert.equal(tree.active.t,ct+27)
  assert.equal(tree.active.observer.wrath,1)
  while(!tree.active.observer.simulation)tree.tick()
  assert.ok(tree.enter(0))
  const grandchild=tree.active
  assert.equal(grandchild.total,2)
  check(grandchild.intervene('wisdom'))
  tree.step(18)
  assert.equal(root.observer.wrath,0)
  const data=snapshot(tree.save())
  const restored=Multiverse.load(data)
  assert.deepEqual(restored.path,[0,0])
  assert.equal(restored.root.total,root.total)
  assert.equal(restored.root.t,root.t)
  assert.deepEqual(restored.active.observer,grandchild.observer)
  assert.equal(restored.chain[1].observer.wrath,1)
  restored.exit(0)
  assert.equal(restored.depth,0)
  assert.ok(restored.enter(0)&&restored.enter(0))
  assert.equal(restored.active.observer.grace,1)
})

test('Distant-future saves preserve the actual census, history and interventions',()=>{
  const u=new Universe(93431)
  u.step(3205)
  const other=u.civs[3]
  assert.ok(u.known.has(other.id))
  check(u.intervene('storm',{id:other.home,ix:other.homeIx,city:6}))
  check(u.intervene('drought',humanTarget(u)))
  u.step(202)
  const data=snapshot(u.snapshot())
  const copy=Universe.restore(data.seed,data.t,data.actions)
  assert.equal(copy.total,u.total)
  assert.deepEqual(copy.observer.log,u.observer.log)
  assert.deepEqual(copy.observer.settlements,u.observer.settlements)
  assert.deepEqual(copy.civs[3].log,u.civs[3].log)
  checkCounts(copy)
})

test('Corrupt histories and inaccessible branches are rejected',()=>{
  for(const h of [
    {seed:-1,t:0,actions:[]},{seed:1,t:4,actions:[{t:5,power:'rain'}]},
    {seed:2,t:1,actions:[{t:0,power:'invent'}]},
    {seed:1,t:1,actions:[{t:1,power:'fall'},{t:0,power:'rain'}]},
    {seed:3,t:2,actions:[],path:[1]},
    {seed:3,t:1,actions:[{t:1,power:'guide',point:[0,1,'a']}]}
  ])assert.throws(()=>Multiverse.load({version:1,branches:[],path:[],...h}))
})
