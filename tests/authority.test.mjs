import test from 'node:test'
import assert from 'node:assert/strict'
import {CIVS,AGES,FIRST_SEED} from '../src/core.js'
import {Multiverse} from '../src/multiverse.js'
import {Universe} from '../src/sim.js'
import {Clock} from '../src/chronology.js'
import {complete,canAppeal,listen,denied} from '../src/authority.js'
import programs from './programs.cjs'
import {compile,run} from '../src/runes.js'
import {taskIndex,grade,exercise} from '../src/contest.js'
import {loadData,unlocked,readData,readCandidates,newRun,saveData,isSealed,closeRun,dataOf} from '../src/storage.js'

function campaign(seed){
  const m=new Multiverse(seed)
  const u=m.root
  const clock=new Clock(m)
  while(!u.authority&&u.t<1750)clock.advance(clock.interval)
  assert.ok(u.authority)
  return {worlds:m,u,clock,run:newRun(),running:true}
}
function challenge(u,solved){
  const a=u.authority
  const answers=Array.from({length:solved},(_,i)=>programs[taskIndex(a,a.tier+i)])
  return u.intervene('verdict',{target:{programs:answers}})
}
test('A civilization must finish every discipline, prove awareness and reach maximum construction',()=>{
  const u=new Universe(7354)
  const c=u.observer
  const last=AGES.at(-1)
  const mature={...c,age:last.i,progress:1,tech:last.tech.length,belief:3,doubt:100,simulation:{seed:45},station:{count:61},settlements:{length:last.sites},grid:{peak:4},available:[]}
  assert.ok(complete(mature))
  for(const values of [{age:16},{progress:.9999},{tech:2},{belief:2},{doubt:99},{simulation:null},{station:{count:60}},{settlements:{length:207}},{grid:{peak:3}},{available:[1]},{extinct:true}])assert.equal(complete({...mature,...values}),false)
  assert.equal(u.intervene('verdict',{target:{path:'share'}}).ok,false)
  u.civs[0]=mature
  listen(u)
  assert.equal(u.authority,null)
})
test('A natural ending seals only this run, its autosave, snapshots and exports. Identical map codes can start again',()=>{
  const previous=globalThis.localStorage
  const entries=new Map()
  globalThis.localStorage={getItem:k=>entries.get(k)??null,setItem:(k,v)=>entries.set(k,v)}
  try{
    const game=campaign(FIRST_SEED)
    const {u,clock}=game
    const a=u.authority
    assert.ok(complete(u.civs[a.id]))
    assert.equal(a.intent,'seal')
    assert.ok(u.civs[a.id].grid.k>=4)
    assert.ok(clock.played/3600>61&&clock.played/3600<76)
    assert.equal(u.totalWorlds,69476)
    console.log('Sealing branch',u.t,CIVS[a.id].name,clock.played/3600,'hours')
    const previous=dataOf(game)
    previous.run=newRun()
    saveData(game,'previous',previous)
    const existing=entries.get('aeons.1.previous')
    saveData(game,'slot1')
    saveData(game)
    const exported=JSON.parse(JSON.stringify(dataOf(game)))
    assert.equal(closeRun(game),true)
    assert.equal(closeRun(game),false)
    assert.equal(unlocked(),true)
    assert.equal(game.running,false)
    assert.equal(game.clock.paused,true)
    assert.equal(isSealed(readData('slot1')),true)
    assert.equal(isSealed(exported),true)
    assert.equal(JSON.parse(entries.get('aeons.1.auto')).sealed,true)
    assert.deepEqual(readCandidates(),[])
    assert.throws(()=>loadData(exported,{}),/sealed/)
    assert.throws(()=>loadData(readData('slot1'),{}),/sealed/)
    assert.equal(entries.get('aeons.1.previous'),existing)
    assert.equal(isSealed(readData('previous')),false)
    const other=new Multiverse(FIRST_SEED)
    const fresh={...game,worlds:other,u:other.root,clock:new Clock(other),run:newRun()}
    assert.ok(saveData(fresh))
    assert.ok(!isSealed(readData()))
    assert.equal(loadData(readData(),{}).worlds.root.t,0)
    assert.ok(isSealed(readData('slot1')))
    assert.ok(entries.has('aeons.1.seal.'+game.run))
  }finally{
    if(previous===undefined)delete globalThis.localStorage
    else globalThis.localStorage=previous
  }
})
test('Autonomous challenge, loss, actual divine restrictions, truce, rematch, restoration and replay',()=>{
  const game=campaign(1)
  const {u,worlds}=game
  const a=u.authority
  assert.equal(a.intent,'challenge')
  assert.equal(closeRun(game),false)
  assert.ok(complete(u.civs[a.id]))
  console.log('Challenge branch',u.t,CIVS[a.id].name,game.clock.played/3600,'hours')
  assert.ok(!u.intervene('verdict',{target:{path:'contest',answers:[]}}).ok)
  assert.ok(!u.intervene('verdict',{target:{path:'contest',answers:[[0,0,0],[1,1,1,1],[9,1,1,1,1]]}}).ok)
  assert.equal(u.intervene('verdict',{target:{programs:['return 42']}}).ok,false)
  assert.equal(challenge(u,0).mode,'observer')
  assert.ok(!canAppeal(u))
  assert.ok(!u.intervene('unmake').ok)
  assert.ok(!u.intervene('rain').ok)
  assert.ok(!u.intervene('guide').ok)
  assert.ok(!u.intervene('ward').ok)
  assert.ok(!u.intervene('paint',{target:{brush:'orchard'}}).ok)
  assert.ok(!u.intervene('verdict',{target:{path:'share'}}).ok)
  u.step(12)
  assert.ok(canAppeal(u))
  assert.equal(challenge(u,1).mode,'shared')
  assert.ok(u.intervene('rain').ok)
  assert.equal(denied(u,'paint',{brush:'spring'}),'')
  assert.ok(denied(u,'paint',{brush:'wildfire'}))
  assert.ok(!u.intervene('vanish',{target:{ordinal:0}}).ok)
  assert.ok(!u.intervene('division').ok)
  assert.ok(!u.intervene('unmake').ok)
  u.step(12)
  assert.equal(challenge(u,1).mode,'free')
  assert.ok(canAppeal(u))
  assert.equal(denied(u,'fall'),'')
  assert.equal(challenge(u,1).mode,'legendary')
  assert.ok(!canAppeal(u))
  assert.equal(u.intervene('fall').ok,true)
  const copy=Multiverse.load(worlds.save()).active
  assert.deepEqual(copy.authority,a)
  assert.deepEqual(copy.actions,u.actions)
  assert.equal(copy.observer.age,u.observer.age)
  assert.equal(copy.observer.pop,u.observer.pop)
})

test('Late game opt-out survives nested history and cannot be changed after creation',()=>{
  const m=new Multiverse(FIRST_SEED,'normal','normal',false)
  assert.throws(()=>{m.root.allowOverride=true},TypeError)
  m.step(1392)
  assert.ok(m.root.finalTime&&m.root.civs.some(complete))
  assert.equal(m.root.authority,null)
  assert.ok(m.enter(0))
  assert.equal(m.active.allowOverride,false)
  const copy=Multiverse.load(m.save())
  assert.ok(copy.chain.every(w=>w.allowOverride===false&&!w.authority))
})
test('Bounded interpreter handles logic, loops, integer limits, comments, memory and invalid source',()=>{
  const calc=(text,ops=300)=>run(compile(text),{data:[25,4,9]},ops).value
  assert.equal(calc('return 13-2*3'),7)
  assert.equal(calc('return (1 << 7) | (8 ^ 3)'),139)
  assert.equal(calc('return 2147483647 + 1'),-2147483648)
  assert.equal(calc('return (0 and data[-1]) or 1'),1)
  assert.equal(calc('return -4 / 3'),-1)
  assert.equal(calc('mem[0] = abs(-2)\nreturn data[mem[0]]'),9)
  assert.equal(calc('i = 0\nwhile 1\ni = i + 1\nif i < 4\ncontinue\nelse\nbreak\nend\nend\nreturn i  # yes'),4)
  for(const invalid of ['n = 5','return data[500]','return 6/0','return missing','return Math.random()','mem[-1] = 3\nreturn 0','if 0\nx = 3\nend\nreturn x','while 1\nend\nreturn 4','if 1\nreturn 0','return '+'('.repeat(500)+'1'+')'.repeat(500),'return 0\nend','return n = 3'])assert.throws(()=>calc(invalid),Error)
})
test('The first puzzle has a genuine broken starter. Both legendary variants require an efficient working program',()=>{
  const used=new Set()
  for(let attempt=0;attempt<10;attempt++){
    const a={evidence:1925,attempt}
    for(let tier=0;tier<3;tier++){
      const index=taskIndex(a,tier)
      if(used.has(index))continue
      used.add(index)
      const task=exercise(a,tier)
      assert.equal(grade(a,tier,task.start.join('\n'),false).ok,false)
      const r=grade(a,tier,programs[index],true)
      assert.ok(r.ok,index+' '+r.message)
      assert.ok(r.checked>=35&&r.peak<=1)
      assert.equal(grade(a,tier,'return 0',true).ok,false)
    }
  }
  assert.equal(used.size,4)
  const hardcoded='if n == 4\nreturn 8\nend\nif n == 2\nreturn 14\nend\nreturn 0'
  assert.ok(grade({evidence:1,attempt:0},0,hardcoded).ok)
  const fail=grade({evidence:1,attempt:0},0,hardcoded,true)
  assert.ok(!fail.ok&&fail.hidden)
})


test('Live catch-up halts at a parent signal with its unspent time and child history intact',()=>{
  const worlds=new Multiverse(1)
  const u=worlds.root
  u.step(1262)
  assert.equal(worlds.signalDepth,-1)
  assert.ok(worlds.enter(0))
  const child=worlds.active
  assert.ok(child.intervene('rain').ok)
  const prior=child.t
  const clock=new Clock(worlds,{speed:8})
  const interval=clock.interval
  assert.equal(clock.advance(interval*2,100,true),1)
  assert.equal(worlds.signalDepth,0)
  assert.equal(u.t,u.authority.at)
  assert.equal(child.t,prior+1)
  assert.equal(clock.pending,interval*15)
  const pending=clock.pending
  assert.equal(clock.advance(8000,40,true),0)
  assert.equal(clock.pending,pending)
  worlds.exit(worlds.signalDepth)
  assert.equal(worlds.records.get('0')[0].power,'rain')
  assert.equal(challenge(u,2).mode,'free')
  assert.equal(worlds.signalDepth,-1)
  assert.ok(clock.advance(0,2,true)>0)
  assert.ok(clock.pending<pending)
})
