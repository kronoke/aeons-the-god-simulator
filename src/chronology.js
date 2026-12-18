import {AGES,clamp,yearAt,mix,hash,pick,rand,DEFAULT_HOURS,validPace,SPEEDS} from './core.js'

// The pace is front-loaded with visible milestones. A normal run reaches
// intergalactic expansion after several days. A tick is a simulation update,
// never a browser frame. The short opening only applies to the first camp.
const budget=[1,1.45,1.9,2.05,2.3,2.85,3.1,3.4,4,4.15,4.45,4.8,5.2,6.15,8.15,11.5,13.35,2.6]
export function secondsPerStep(u,length=DEFAULT_HOURS) {
  // A surviving species sets the cadence if the founding species is gone.
  // A body left empty by the player cannot lock everyone to its last age.
  const a=u.observer.extinct?u.civs.reduce((age,c)=>c.extinct?age:Math.max(age,c.age),0):u.observer.age,t=u.t
  let seconds=3600*budget[a]/AGES[a].duration
  // Give the founders a few moments on screen, then let a second
  // generation and its first building projects arrive sooner.
  if(a===0&&t<10)return 2*Math.min(1,length/DEFAULT_HOURS)
  if(a===0&&t<110)seconds=t<25?3.5:t<50?9:t<75?24:42
  return seconds*(length/80)
}
export class Clock {
  constructor(worlds,opt={}) {
    this.worlds=worlds
    this.fraction=clamp(Number(opt.fraction)||0,0,.9999999)
    this.played=Number.isFinite(opt.played)?Math.max(0,opt.played):0
    this.pending=Number.isFinite(opt.pending)?Math.max(0,opt.pending):0
    Object.defineProperty(this,'length',{value:validPace(opt.length)?opt.length:DEFAULT_HOURS,enumerable:true})
    this.speed=SPEEDS.includes(opt.speed)?opt.speed:1
    this.paused=!!opt.paused
  }
  get interval(){return secondsPerStep(this.worlds.root,this.length)}
  get year(){return Math.floor(mix(yearAt(this.worlds.active.t),yearAt(this.worlds.active.t+1),this.fraction))}
  advance(dt,limit=Infinity,stopAtSignal=false) {
    // Batch simulation and replay can run unattended. In live play preserve
    // the exact turn on which a civilization interrupts, including catch-up.
    if(stopAtSignal&&this.worlds.signalDepth>=0)return 0
    if(this.paused||this.worlds.root.ended||!Number.isFinite(dt)||dt<0)return 0
    // Charge speed once, at the time the elapsed seconds were earned.
    // Reopening or changing speed while catching up never scales them again.
    const available=this.pending+dt*this.speed
    if(!Number.isFinite(available))return 0
    let budget=available,changes=0
    while(budget>0&&changes<limit) {
      const cost=this.interval
      const needed=cost*(1-this.fraction)
      if(budget+1e-7<needed) {
        this.fraction+=budget/cost
        budget=0
        break
      }
      budget-=needed
      this.fraction=0
      this.worlds.tick()
      changes++
      if(stopAtSignal&&this.worlds.signalDepth>=0)break
    }
    this.pending=Math.max(0,budget)
    this.played+=available-this.pending
    return changes
  }
  snapshot(){
    const {fraction,played,length,speed,paused}=this
    return {fraction,played,length,speed,paused,...(this.pending?{pending:this.pending}:{})}
  }
}
export const timeLabel=seconds=> {
  const value=Math.round(Math.max(0,seconds))
  const hrs=Math.floor(value/3600),min=Math.floor(value/60%60)
  return (hrs?hrs+'h ':'')+(min||hrs?min+'m ':'')+(!hrs?value%60+'s':'')
}
// Smooth population and research readouts in the long later ages while
// keeping all authoritative decisions at fixed, replayable step boundaries.
export function census(c,t,fraction,world) {
  if(!c||c.extinct)return 0
  if(world&&!world.home) {
    if(world.mature||world.recover>t||world.pioneers!==undefined)return world.pop
    const speed=c.age===13?.124:c.age<16?.2:.36
    const estimate=world.max/(1+(world.max/world.crew-1)*Math.exp(-speed*(t+fraction-(world.traffic??world.t))))
    return Math.floor(Math.max(world.pop,estimate))
  }
  if(!c.birth||!fraction)return Math.floor(c.basePop)
  const age=c.age,a=AGES[age],target=age>=12?14e9:a.cap
  const old=age>0?AGES[age-1].cap*.7:3
  const r=age===0?.058:age>12?.025:Math.log(Math.max(2,(target/old-1)*3.4))/a.duration
  const change=c.blessed>t+1?2.05:c.blighted>t+1?.12:1
  const rate=c.basePop<target?Math.expm1(r*c.pace*(.91+c.food*.17)*c.gov.welfare*c.grid.population*change)*(1-c.basePop/target):-.005
  return Math.floor(clamp(c.basePop*(1+rate*fraction),Math.max(2,c.settlements.length),Math.max(c.basePop,target)))
}
export function ageFraction(c,t,frac) {
  const response=c.belief<2?1:c.grace>c.wrath?1.065:c.wrath>c.grace?.957:1.025
  const research=(c.dark>t+1?0:c.blighted>t+1?.36:c.blessed>t+1?1.25:1)*response
  return clamp(c.progress+frac*c.pace*research*c.gov.research*c.grid.research/AGES[c.age].duration)
}
export const activities=[
  ['Gathering wild fruit','Tracing animal tracks','Watching the clouds','Weaving reeds','Striking flint','Gathering wood','Tending the fire','Telling stories','Shaping clay'],
  ['Sowing grain','Herding goats','Stacking hay','Drying fruit','Tending herbs','Digging channels','Sorting seeds'],
  ['Firing pottery','Carving ornaments','Tallying trade','Mixing metals','Painting a mural','Spinning thread'],
  ['Building a road','Forging tools','Trading salt','Cutting stone','Mending carts','Writing ledgers'],
  ['Teaching geometry','Carving columns','Performing a play','Charting the sky','Debating philosophy','Raising aqueducts'],
  ['Turning a mill','Copying manuscripts','Singing in the square','Spinning wool','Laying stone','Tending beehives'],
  ['Grinding pigments','Printing an atlas','Studying optics','Designing a bridge','Playing a lute','Painting a fresco'],
  ['Mapping new coasts','Stitching sails','Navigating by stars','Keeping a ship’s log','Studying distant flora','Trading spices'],
  ['Laying tracks','Testing a steam pump','Printing newspapers','Stoking a furnace','Surveying a tunnel','Spinning cotton'],
  ['Stringing power lines','Tuning a radio','Studying flight','Lighting the streets','Recording music','Riding a tram'],
  ['Charting radiation','Building a computer','Testing a capsule','Watching a broadcast','Modeling molecules','Designing a satellite'],
  ['Writing software','Training an AI','Mapping the genome','Modeling climate','Designing a model world','Debating reality'],
  ['Tending orbital gardens','Repairing a satellite','Studying the moons','Preparing for launch','Measuring solar wind','Traveling to orbit'],
  ['Shipping ice','Planting a dome garden','Growing air filters','Building a starport','Terraforming rock','Watching two sunsets'],
  ['Folding a light sail','Navigating deep space','Translating signals','Surveying new suns','Designing a relay','Recording starlight'],
  ['Curating alien art','Harvesting starlight','Charting a nebula','Mapping the galactic core','Rebuilding a ring habitat','Studying dark matter'],
  ['Exploring a wormhole','Sailing the void','Mapping a galaxy','Comparing distant myths','Navigating gravity waves','Creating a new language'],
  ['Weaving spacetime','Creating new stars','Modeling an infinite sky','Writing a cosmic history','Exploring simulated life','Restoring ancient worlds']
]
export function localLife(c,city,time,index) {
  const seed=hash(c.k,city.i,index),step=Math.floor(time/(18+seed%26))
  return pick(activities[c.age],hash(seed,step))
}
