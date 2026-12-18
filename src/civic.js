import {CIVS,clamp,format,quantity,hash,mix,nameOf,pick,rand,short} from './core.js'
import {damageTown} from './damage.js'
import {disruptOrbit} from './energy.js'

export const ORDERS=[
  {id:'assemble',name:'Call an assembly',icon:'columns',good:true},
  {id:'peace',name:'Broker peace',icon:'feather',good:true},
  {id:'division',name:'Sow division',icon:'eclipse',good:false},
  {id:'balanced',name:'Restore local control',icon:'people',good:true},
  {id:'shelter',name:'Favor public works',icon:'town',good:true},
  {id:'discovery',name:'Favor discovery',icon:'spark',good:true},
  {id:'transit',name:'Favor spaceflight',icon:'rocket',good:true}
]
export const PARTIES=[
  {name:'Hearth',color:'#a5dfb3',pledge:'Food security and public care',policy:'Commons'},
  {name:'Guild',color:'#ffc07d',pledge:'Trade and public construction',policy:'Public works'},
  {name:'Archive',color:'#98cbff',pledge:'Schools, science and exploration',policy:'Open research'},
  {name:'Crown',color:'#deaeff',pledge:'Central authority and expansion',policy:'Central rule'}
]
const names='Ada Amara Arin Avra Cael Cassia Dain Eira Eren Fen Galen Hadi Hana Ilya Imani Jin Juno Kavi Lin Lio Lira Luan Mali Nara Oryn Pax Pema Ria Noor Rowan Sel Tan Thea Vela Wren Yael Yori Zev'.split(' ')
const surnames='Vale Rowan Brine Aster Ward Moon Moss Snow Halden Lee Bell May Ash Gray Ohara Rose Alba Lark Rael Wilder Ali Sato Alba Serra Rai Khan Ozora Gale Dawn Harrow'.split(' ')
const councils=['Family hearth','Elders’ council','Confederation','Civic assembly','Parliament','Planetary union','Stellar congress','Galactic concord']
const types=['Local dispute','Regional war','Continental war','World war','Interplanetary war','Interstellar war','Galactic war','Intergalactic war']
const issues=['a poor harvest','control of a trade route','a disputed succession','unequal taxation','a failed treaty','access to orbital resources','competing claims on star systems']
const quality=leader=>leader.skill*.42+leader.honesty*.38+leader.care*.2
export const reputation=leader=>quality(leader)>.74?'Exemplary':quality(leader)>.56?'Capable':quality(leader)>.39?'Divisive':quality(leader)>.26?'Corrupt':'Predatory'
export const government=c=>c.basePop<24?councils[0]:c.gov.autocracy?'Personal rule':councils[c.age>=15?7:c.age>=13?6:c.age>=11?5:c.age>=8?4:c.age>=4?3:c.age>0?2:1]
export function makeGovernment(c){
  return {leader:null,terms:0,until:0,party:0,support:[.4,.26,.19,.15],autocracy:false,trust:.69,unrest:.085,
    treasury:.46,levy:.16,clean:.69,trade:1,welfare:1,industry:1,research:1,priority:'balanced',
    mandates:[],conflicts:[],clashes:0,losses:0,displaced:0,relief:0,peaceUntil:0,fracture:0,
    nextConflict:120+hash(c.k,778)%25,war:null,previous:[],treaties:0}
}
export function incumbent(c,k,party,t) {
  const given=c.id?nameOf(k):pick(names,k)+' '+pick(surnames,k>>>9)
  const disposition=rand(k,22)
  const trait=n=>clamp(.58*disposition+.58*rand(k,n)-.08,.047,.987)
  const skill=trait(7),honesty=trait(82),care=trait(66)
  const ambition=clamp(.57*(1-disposition)+.54*rand(k,15)+(party===3?.09:-.065))
  const style=honesty<.27?'Kleptocrat':skill>.72&&honesty>.67?'Visionary':ambition>.73?'Expansionist':care>.7?'Reformer':skill<.29?'Ineffective':party===1?'Builder':party===2?'Scholar':'Pragmatist'
  return {given,k,skill,honesty,care,ambition,style,party,since:t}
}
function vote(c,t) {
  const g=c.gov,combined=g.war?1:0
  const counts=[.32+1.6*(1-clamp(c.food))+.75*combined+.28*g.unrest,
    .75+.55*(1-g.treasury)+.27*(g.trade>.97),
    .67+.34*g.trust+.41*(c.age>=8),
    .38+g.unrest*.65+(g.autocracy?.9:0)+.23*combined]
  const votes=counts.map((v,i)=>Math.max(.052,v+rand(c.k,i,t>>3)*1.23+(i===g.party?(g.trust-.5)*1.42:0)))
  const sum=votes.reduce((x,y)=>x+y,0)
  g.support=votes.map(n=>n/sum)
  return votes.indexOf(Math.max(...votes))
}
export function succession(u,c,source) {
  const g=c.gov,t=u.t,old=g.leader
  const party=vote(c,t)
  if(old){
    g.previous.unshift({...old,until:t,trust:g.trust,source})
    g.previous.length=Math.min(8,g.previous.length)
  }
  if(c.extinct||c.basePop<24){
    g.leader=null;g.autocracy=false;g.until=0
    return
  }
  const k=hash(c.k,1280,++g.terms),forced=source==='assembly'
  const leader=g.leader=incumbent(c,k,party,t)
  if(forced){
    const candidates=[leader,incumbent(c,hash(k,194),party,t),incumbent(c,hash(k,518),party,t)]
    g.leader=candidates.sort((a,b)=>quality(b)-quality(a))[0]
    g.trust=clamp(g.trust+.13);g.unrest*=.65
  }
  g.party=party
  g.autocracy=!forced&&g.leader.ambition>.68&&g.leader.honesty<.48&&(party===3||g.trust<.41)
  g.until=t+(g.autocracy?31:16)+k%14
  g.levy=clamp(.087+.079*g.leader.ambition+.119*(1-g.leader.honesty)+(g.autocracy?.052:0),.075,.345)
  const reason=source==='scandal'?'After a public outcry, ':source==='assembly'?'Your assembly elects ':g.autocracy?'Power passes to ':''
  const entry=reason+g.leader.given+(!reason?' takes office':source==='scandal'?' takes office':'')+' for the '+PARTIES[party].name+' faction.'
  u.record(c,12,entry,{society:true,leader:g.leader.given})
}

export function politics(u,c,active){
  const g=c.gov,t=u.t
  if(c.basePop<24){g.welfare=g.industry=g.trade=g.research=1;return}
  const collapse=g.leader&&g.trust<.215&&t-g.leader.since>=8
  if(!g.leader||t>=g.until||collapse)succession(u,c,collapse?'scandal':'term')
  if(t%4===0)vote(c,t)
  const a=g.leader,war=!!g.war,badHarvest=1-clamp(c.food)
  const corruption=(1-a.honesty)*(.85+(g.autocracy?.15:0))
  const expense=.029+(war?.031:0)+(g.party===0?.008:0)
  const income=g.levy*(.18+.141*a.skill)*(1-corruption*.65)*clamp(c.food+.14)
  g.treasury=clamp(g.treasury+income-expense)
  g.clean=1-corruption
  const target=clamp(.245+quality(a)*.7+.116*g.treasury+.079*(g.party===0)-g.levy*.49-badHarvest*.3-(war?.092:0)+(c.blessed>t?.13:0)-(c.blighted>t?.17:0))
  g.trust=mix(g.trust,target,.157)
  const pressure=clamp(.58*(1-g.trust)+.4*badHarvest+(war?.18:0)+(g.fracture>t?.55:0)+(g.autocracy?.082:0)-.14*g.treasury-(g.peaceUntil>t?.16:0))
  g.unrest=mix(g.unrest,pressure,.19)
  const health=quality(a)-.5
  g.trade=active?clamp(1+.13*health-(war?.39:0)-g.unrest*.092,.45,1.12):1
  g.welfare=active?clamp(1+.128*health+(g.party===0?.029:0)-(war?.072:0),.79,1.1):1
  g.industry=active?clamp(1+.32*health+(g.party===1?.135:0)+(g.treasury>.7?.056:0)-(war?.27:0),.53,1.39):1
  g.research=active?clamp(1+health*.104+(g.party===2?.024:0)-(war?.061:0),.86,1.081):1
  if(t%8===0&&a.honesty<.24&&g.treasury>.1){
    const stolen=Math.min(g.treasury,.12)
    g.treasury-=stolen;g.trust*=.84
    u.record(c,12,a.given+' diverts public reserves to a private estate.',{society:true})
  }
  if(t%11===0&&a.care>.69&&g.treasury>.17&&active){
    const poor=c.settlements.reduce((s,q)=>q.stores<s.stores?q:s)
    poor.stores=clamp(poor.stores+.27,0,1.16);poor.shock=Math.max(0,poor.shock-8)
    g.treasury-=.045;g.relief++
    if(poor.stores<.73)u.record(c,12,a.given+' opens the public granaries in '+poor.name+'.',{city:poor.i})
  }
}


// Wars are societal events. Their scale follows settlement networks and
// first contact. Both sides share one timeline and one negotiated outcome.
function scaleOf(c,peer) {
  if(peer)return Math.min(c.age,peer.age)>=16&&c.galaxies.length>1?7:c.age>=15&&peer.age>=15?6:5
  return c.age>=13&&c.worlds.length>1?4:c.age>=8?3:c.age>=5?2:c.age>=2?1:0
}
const free=(c,t)=>!c.gov.war&&t>c.gov.peaceUntil&&c.settlements.length>1&&c.basePop>=55
function startWar(u,c) {
  const g=c.gov,t=u.t,k=hash(c.k,842,t)
  const choices=u.civs.filter(p=>p!==c&&p.age>=14&&u.known.has(c.id)&&u.known.has(p.id)&&free(p,t)&&
    (p.origin.g===c.origin.g||Math.min(p.age,c.age)>=16))
  const peer=c.age>=14&&choices.length&&((g.clashes%2===1)||rand(k,47)>.31)?pick(choices,k):null
  const level=scaleOf(c,peer)
  const sides=peer?[c,peer]:[c]
  const fronts=sides.map((side,i)=>{
    const towns=side.settlements
    const n=Math.min(towns.length,level===0?2:[2,3,6,12,17,22,33,44][level])
    const start=hash(k,i)%towns.length
    const cities=Array.from({length:n},(_,j)=>(start+j)%towns.length)
    // A capital can be affected by unrest without always being the flashpoint.
    if(level>=2&&!cities.includes(0))cities[n-1]=0
    const world=level>=4&&side.worlds.length>1?side.worlds[1+hash(k,i,73)%(side.worlds.length-1)]:null
    return {civ:side.id,cities,world:world?[world.id,world.ix]:null,lost:0,displaced:0}
  })
  const a=c.settlements[fronts[0].cities[0]].name,b=c.settlements[fronts[0].cities[1]].name
  const names=peer?[CIVS[c.id].name,CIVS[peer.id].name]:level===4?[c.origin.world,'Outer colonies']:[a,b]
  const issue=c.food<.48?issues[0]:g.fracture>t?issues[2]:level>=5?issues[6]:level>=4?issues[5]:pick(issues.slice(0,5),k)
  const war={k,level,issue,names,fronts,scale:types[level],since:t,until:t+5+level+(k%9),severity:.22+.44*rand(k,12)+.23*g.unrest,phase:'Mobilization',losses:0,displaced:0,damage:0,modules:0,ships:0,exhaustion:0}
  for(const side of sides){
    side.gov.war=war;side.gov.clashes++;side.gov.fracture=0
    u.record(side,13,war.scale+' breaks out over '+issue+'. '+names.join(' and ')+' suspend trade.',{society:true,conflict:k})
  }
  u.changed++
}
export function settle(u,war,mediated=false) {
  if(!war)return
  const t=u.t
  const outcome=mediated?'Divine mediation':war.exhaustion>.92?'Armistice':war.level>3?'Transit treaty':war.level===0?'Shared granaries':'Power-sharing accord'
  const report={...war,ended:t,outcome}
  for(const front of war.fronts){
    const c=u.civs[front.civ],g=c.gov
    g.war=null
    g.peaceUntil=t+(mediated?52:u.strife==='turbulent'?12:26)
    g.nextConflict=g.peaceUntil+8+hash(c.k,t,15)%31
    g.treaties++
    g.trust=clamp(g.trust+(mediated?.14:.044))
    g.unrest*=mediated?.34:.66
    g.conflicts.unshift(report)
    g.conflicts.length=Math.min(12,g.conflicts.length)
    for(const i of front.cities)c.settlements[i].rebuild=t+18
    u.record(c,13,outcome+' ends the conflict between '+war.names.join(' and ')+'. '+quantity(war.displaced,'person was displaced.','people were displaced.',short),{society:true,conflict:war.k})
  }
  u.changed++
}
function disruption(u,war,front) {
  const c=u.civs[front.civ],t=u.t,k=hash(war.k,c.id,t)
  const g=c.gov
  const relief=clamp(g.treasury*.26+g.trust*.23)
  const intensity=war.severity*(1-relief)
  const fraction=intensity*(.004+.0029*war.level)
  const towns=c.settlements
  const current=front.cities[k%front.cities.length],s=towns[current]
  const destination=towns[(current+1+(k>>>9)%(towns.length-1))%towns.length]
  s.shock=Math.max(s.shock,4+war.level)
  s.stores=Math.max(.06,s.stores-intensity*.24)
  s.materials=Math.max(0,s.materials-intensity*.28)
  const displaced=Math.min(s.people-1,Math.floor(s.people*fraction*(1.9+rand(k,11))))
  const lost=Math.min(s.people-1-displaced,Math.floor(s.people*fraction*(.18+rand(k,52)*.42)))
  s.people-=lost+displaced
  destination.people+=displaced
  s.weight*=1-fraction*2;destination.weight+=s.weight*fraction*1.8
  if(lost){
    c.basePop-=lost;c.pop-=lost;c.worlds[0].pop-=lost
  }
  let outerLoss=0
  if(front.world&&t%3===0){
    const colony=u.getWorld(...front.world)
    if(colony&&colony.pop>5&&!(colony.recover>t)){
      outerLoss=Math.floor(colony.pop*fraction*.51)
      if(outerLoss){
        if(colony.mature)c.frontier.push(colony)
        colony.original=colony.pop
        colony.pop-=outerLoss;c.colonyPop-=outerLoss;c.pop-=outerLoss
        colony.recover=t+12
        colony.recoverySpan=12;colony.recoveryFrom=colony.pop
      }
    }
  }
  c.disturbed=t+96
  const severity=clamp((.135+intensity*1.63)*(.46+war.level*.086))
  if(t===war.since+1||rand(k,14)<.57+intensity*.42){
    const damage=damageTown(s,t,severity,k)
    if(damage&&(t===war.since+1||damage>=8&&t%5===0))u.record(c,13,s.name+' is burning. '+damage+(damage===1?' lot needs':' lots need')+' repairs.',{city:s.i,conflict:war.k})
    war.damage+=damage
  }
  if(c.age>=12&&(t-war.since)%4===1){
    const world=front.world&&(t-war.since)%8===5?u.getWorld(...front.world):c.worlds[0]
    const hit=disruptOrbit(u,c,world,severity,k)
    war.modules+=hit.modules;war.ships+=hit.ships
    if(hit.modules)u.record(c,13,'Orbital damage reported. '+quantity(hit.modules,'module')+' and '+quantity(hit.ships,'ship')+' need repairs.',{id:world.id,ix:world.ix,station:true,conflict:war.k})
  }
  const toll=lost+outerLoss
  front.displaced+=displaced;front.lost+=toll
  g.displaced+=displaced;g.losses+=toll
  war.displaced+=displaced;war.losses+=toll
  g.treasury=Math.max(0,g.treasury-.018*war.severity)
  if(t===war.since+2&&displaced>0)u.record(c,13,quantity(displaced,'person flees','people flee',short)+' '+s.name+' for '+destination.name+'.',{city:destination.i})
}
export function conflicts(u){
  const t=u.t
  for(const c of u.civs){
    const g=c.gov,war=g.war
    if(war){
      if(war.fronts[0].civ!==c.id)continue
      const through=(t-war.since)/(war.until-war.since)
      war.phase=through<.29?'Trade interrupted':through<.72?'Displacement':'Peace talks'
      if(t>=war.until||war.exhaustion>=1){settle(u,war);continue}
      for(const front of war.fronts)disruption(u,war,front)
      war.exhaustion+=.038+.037*war.severity+.021*through
      continue
    }
    if(!free(c,t)||!g.leader||t<g.nextConflict)continue
    if(u.strife==='peaceful'&&g.fracture<=t)continue
    const burden=g.unrest*.53+.17*g.leader.ambition+.11*(1-g.trust)+.09*(1-g.treasury)+(g.autocracy?.19:0)
    if(g.fracture>t||rand(c.k,t,148)<burden*(u.strife==='turbulent'?1.94:.84))startWar(u,c)
    else g.nextConflict=t+7+hash(c.k,t,65)%13
  }
}

export function decree(u,c,id){
  const g=c.gov
  if(id==='peace'){
    if(g.war)settle(u,g.war,true)
    else {g.peaceUntil=u.t+52;g.unrest*=.49}
    g.fracture=0
    return 'A sacred truce protects the '+CIVS[c.id].name+'.'
  }
  if(id==='assemble'){
    if(c.basePop<24)return ''
    succession(u,c,'assembly')
    return 'A new civic assembly entrusts power to '+g.leader.given+'.'
  }
  if(id==='division'){
    g.trust*=.6;g.unrest=clamp(g.unrest+.36)
    g.fracture=u.t+26;g.peaceUntil=0;g.nextConflict=u.t+1
    return 'Distrust spreads through the '+CIVS[c.id].name+' communities.'
  }
  g.priority=id
  return {balanced:'Local leaders take charge of energy policy.',shelter:'Electricity and fuel flow to homes and construction.',discovery:'Researchers receive a greater share of available power.',transit:'Spaceports receive a greater share of available power.'}[id]
}

// Scores compare the whole current universe. Observation never influences
// ranking or diplomatic contact. Population and reach use logarithmic scales.
export function ranked(u){
  const all=u.civs.filter(c=>!c.extinct).map(c=>{
    const g=c.gov
    const range=.43*Math.log10(c.worlds.length)/4.88+.31*Math.log10(c.systems.length)/3.37+.26*Math.log10(c.galaxies.length)/1.86
    const parts=[
      Math.round(350*clamp((c.age+c.progress)/18)),
      Math.round(200*clamp(range)),
      Math.round(180*clamp(c.grid.k/3.3)),
      Math.round(150*clamp((Math.log10(Math.max(2,c.pop))-.30103)/14.49)),
      Math.round(120*clamp(.37*g.trust+.35*clamp(c.food)+.28*(1-g.unrest)-(g.war?.12:0)))
    ]
    return {c,score:parts.reduce((a,b)=>a+b),parts}
  })
  all.sort((a,b)=>b.score-a.score||a.c.id-b.c.id)
  const order=[]
  for(let i=0;i<all.length;i++){
    const item=all[i]
    item.rank=i&&item.score===all[i-1].score?all[i-1].rank:i+1
    order.push(item)
  }
  return order
}
