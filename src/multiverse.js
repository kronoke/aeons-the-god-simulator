import { Universe } from './sim.js'
import { CIVS } from './core.js'

// Parent and child clocks share a rate. An unopened model can be reconstructed
// exactly from its creation time, seed, and any interventions made on a visit.
// Only the current ancestry needs to be resident and ticking every frame.
export class Multiverse {
  constructor(seed,strife='normal',risk='normal',allowOverride=true) {
    this.chain=[new Universe(seed,0,strife,undefined,risk,0,allowOverride)]
    this.path=[]
    this.records=new Map()
  }
  get active(){return this.chain.at(-1)}
  get root(){return this.chain[0]}
  get key(){return this.path.join('/')}
  get depth(){return this.path.length}
  // A transmission in a parent can interrupt a visit to its simulation.
  // The outermost sender takes precedence if two worlds call on one turn.
  get signalDepth(){return this.chain.findIndex(u=>!u.ended&&u.authority?.mode==='signal')}
  get name(){
    if(!this.depth)return 'Prime universe'
    return this.chain.at(-2).civs[this.path.at(-1)].simulation.name
  }
  get creator(){return this.depth?CIVS[this.path.at(-1)].name:null}
  tick(){for(const u of this.chain)u.tick()}
  step(n){for(let i=0;i<n;i++)this.tick()}
  enter(id) {
    const it=this.enterSteps(id)
    let step=it.next()
    while(!step.done)step=it.next()
    return step.value
  }
  *enterSteps(id,cache=null) {
    const parent=this.active
    if(!parent.canSee(id))return false
    const model=parent.civs[id]?.simulation
    if(!model)return false
    const key=[...this.path,id].join('/')
    const universe=yield* Universe.replay(model.seed,parent.t-model.t,this.records.get(key)||[],Math.max(0,parent.since-model.t),parent.strife,parent.civs.length,cache,parent.risk,Math.max(0,parent.weatherSince-model.t),parent.allowOverride)
    this.path.push(id)
    this.chain.push(universe)
    return true
  }
  exit(depth=this.depth-1) {
    if(!this.depth)return false
    while(this.depth>Math.max(0,depth)){
      this.records.set(this.key,this.active.actions)
      this.path.pop()
      this.chain.pop()
    }
    return true
  }
  save(){
    for(let i=1;i<this.chain.length;i++)this.records.set(this.path.slice(0,i).join('/'),this.chain[i].actions)
    return {version:1,...this.root.snapshot(),path:this.path.slice(),branches:Array.from(this.records.entries()).filter(e=>e[1].length).map(([k,v])=>[k,v.slice()])}
  }
  static load(data) {
    const it=this.loadSteps(data)
    let step=it.next()
    while(!step.done)step=it.next()
    return step.value
  }
  static *loadSteps(data,cache=null) {
    if(data.version!==1||!Array.isArray(data.path)||!Array.isArray(data.branches))throw new Error('Invalid save')
    if(!data.path.every(id=>Number.isInteger(id)&&id>=0&&id<CIVS.length))throw new Error('Invalid universe path')
    for(const row of data.branches){
      if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||!row[0].split('/').every(s=>/^(?:[0-9]|1[01])$/.test(s))||!Array.isArray(row[1]))throw new Error('Invalid simulation')
      Universe.validateActions(row[1],data.t)
    }
    const m=new Multiverse(data.seed)
    m.chain[0]=yield* Universe.replay(data.seed,data.t,data.actions,data.since??data.t,data.strife,data.species??9,cache,data.risk,data.weatherSince??data.t,data.allowOverride??true)
    m.records=new Map(data.branches)
    for(const id of data.path)if(!(yield* m.enterSteps(id)))throw new Error('Unreachable universe')
    return m
  }
}
export function beliefName(c){
  return c.belief===0?'Unaware':c.belief===1?'Wonder':c.belief===2?'Suspicion':
    c.wrath>c.grace?'Fear':c.grace>c.wrath?'Devotion':'Conviction'
}
