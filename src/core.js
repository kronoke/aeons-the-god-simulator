// The simulation and renderer share deterministic coordinates and random streams.
export const TAU = Math.PI * 2
export const clamp = (x, a=0, b=1) => x < a ? a : x > b ? b : x
export const mix = (x,y,t) => x+(y-x)*t
export function smooth(a,b,x) { const u=clamp((x-a)/(b-a)); return u*u*(3-2*u) }
export function hash(...args) {
  let v = 0x92ca2f0b
  for (const a of args) {
    v = Math.imul(v ^ a, 0x9E3779B1)
    v = Math.imul(v ^ (v >>> 16), 0x85ebca6b)
    v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35)
    v ^= v >>> 16
  }
  return v>>>0
}
export const rand = (...args) => hash(...args) / 4294967296
export function rng(seed) {
  return function() {
    let a=seed=(seed+0x6D2B79F5)|0
    a=Math.imul(a^a>>>15,1|a)
    a^=a+Math.imul(a^a>>>7,61|a)
    return ((a^(a>>>14))>>>0)/4294967296
  }
}
export const pick = (list,id) => list[id % list.length]
export const dot = (a,b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export function unit(x,y,z) {const d=Math.hypot(x,y,z)||1;return [x/d,y/d,z/d]}
export const distance = (a,b) => Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
export const format = v => Math.round(v).toLocaleString('en-US')
export const quantity = (n,one,many=one+'s',display=format) => display(n)+' '+(Math.round(n)===1?one:many)
export function short(n) {
  if(n<10000) return format(n)
  const k=Math.min(6,Math.floor(Math.log10(n)/3))
  const s=n/(1000**k)
  return s.toFixed(s>=100?0:s>=10?1:2).replace(/\.?0+$/,(a)=>a.includes('.')?'':(s>=100?a:''))+['','K','M','B','T','Qa','Qi'][k]
}

// Settlement capacities, development costs and infrastructure are abstract.
export const AGES = [
  ['Stone Age',         100,  240,   1, 'flame',   'Stone tools','Woven shelters','Spoken tradition'],
  ['Neolithic Age',     75,   4600,  3, 'wheat',   'Seed cultivation','Pottery','Irrigation'],
  ['Bronze Age',        68,   50000, 6, 'sun',     'Bronze casting','Writing','The wheel'],
  ['Iron Age',          63,   550000,9, 'anvil',   'Ironworking','Masonry','Trade roads'],
  ['Classical Age',     64,   3.8e6,13, 'columns', 'Aqueducts','Mathematics','Public libraries'],
  ['Middle Ages',       68,   21e6, 16, 'castle',  'Water mills','Guilds','Universities'],
  ['Renaissance',       55,   64e6, 18, 'brush',   'Printing press','Perspective','Optics'],
  ['Age of Discovery',  48,   210e6,20, 'compass', 'Cartography','Ocean navigation','Global exchange'],
  ['Industrial Age',    65,   970e6,23, 'factory', 'Steam power','Railways','Mechanized farming'],
  ['Electric Age',      46,   2.2e9,25, 'zap',     'Electric grids','Radio','Powered flight'],
  ['Atomic Age',        45,   4.8e9,27, 'atom',    'Nuclear energy','Semiconductors','Rocket engines'],
  ['Information Age',   53,   9.4e9,29, 'chip',    'Microprocessors','Global networks','Machine learning'],
  ['Space Age',         68,   14e9, 31, 'rocket',  'Orbital habitats','Fusion engines','Deep space probes'],
  ['Planetary Age',     74,   36e9, 32, 'planet',  'Colony ships','Terraforming','Space elevators'],
  ['Interstellar Age',  88,   520e9,33, 'orbit',   'Light sails','Stellar relays','Fold drives'],
  ['Galactic Age',      96,   2.5e12,34,'galaxy',  'Stellar engines','Dyson swarms','Galactic gates'],
  ['Intergalactic Age',114,   77e12,35, 'universe','Void arks','Wormholes','Universal translation'],
  ['Cosmic Age',        140,  220e12,36,'spark',   'Star nurseries','Artificial suns','Spacetime weaving']
].map(([name,duration,cap,base,icon,...tech],i)=>({name,duration,cap,base,sites:[1,3,7,13,22,31,44,58,74,96,120,142,160,174,184,192,200,208][i],icon,tech,i}))

export const SCOPES = ['Planet','System','Galaxy','Universe']
export const UNLOCK=[0,12,14,16]
export const SPEEDS=[1,2,4,8,16,32]
export const DEFAULT_HOURS=68
export const PACES=[
  [1,'Blink'],[4,'Sprint'],[12,'Quick'],[24,'Standard'],[48,'Long'],[68,'Saga'],
  [72,'Epic'],[80,'Classic'],[90,'Grand'],[168,'Odyssey']
]
export const paceName=n=>PACES.find(([v])=>v===n)?.[1]||'Custom'
export const validPace=n=>Number.isInteger(n)&&n>=1&&n<=720
export const CIVS = [
  // collective name, origin world, solar system, galaxy, hue, environment, first settlement
  ['Humans','Terra','Sol','Milky Way','#ffcb75','garden','Haven'],
  ['Avari','Avora','Ithis','Milky Way','#7de6ea','amethyst','Vaeli'],
  ['Vespari','Vespera','Oriel','Milky Way','#f790a9','rose','Esher'],
  ['Keth','Kethra','Akar','Milky Way','#bad57e','ochre','Kethos'],
  ['Lumei','Lumera','Lucent','Andromeda','#b2a1fe','glacial','Myrell'],
  ['Nym','Nyora','Mina','Triangulum','#86d4ae','tidal','Nima'],
  ['Orrin','Orra','Cirris','Whirlpool','#f29d55','ochre','Orin'],
  ['Irians','Iria','Veya','Sombrero','#65adfc','amethyst','Aris'],
  ['Thalen','Thalassa','Tal','Pinwheel','#d2e97e','rose','Uthul'],
  ['Aurel','Aurin','Aniri','Silk Road','#ffd293','autumn','Saffron'],
  ['Sylph','Ivale','Aelo','Harp','#88dbff','alpine','Mistral'],
  ['Nocti','Nysera','Ebon','Velvet Eye','#d6a0ef','amethyst','Vesper']
].map(([name,world,star,galaxy,color,biome,city],i)=>({id:i,name,world,star,galaxy,color,biome,city,g:i<=3?0:i-3,s:i<=3?i:0}))
export const STARS=32, GALAXIES=72, FIRST_SEED=742913
export const starID=(g,s)=>g*STARS+s
export const HOME=2
const startGalaxies='Auriga|The Veil|Lyra|Calypso|Iris|Juniper|The Loom|Anthea|Cascadia|Caelum|The Spindle|Arden|Elysium|Indigo|Aurora|Mariner|Opaline|Serpens|Perseus|The Lantern|Tidesong|Vela|Pavo|Orpheus|Hyacinth|Sylvan|Cygnus|The Lyre|Calliope|The Crown|Seashell|Ophelia'.split('|')
const startStars='Solis Arion Hesper Altair Maia Aster Helion Eos Pharos Adara Ilion Lucida Tarin Myr Calyx Bellis Zora Siren Arctos Elio Vale Aldara Naros Cintra Lumi Asterion Vira Midas Azur Rena Vega Elara Ruin Caelum Amara'.split(' ')
const startWorlds='Eden Asteria Aurelia Thera Elaria Lysara Liora Myria Veyra Aurora Avalon Arda Isola Oriel Nimue Verda Elowen Pelora Ceres Luma Alara Bellara Laurel Nerida Vivara Aquila Gaia Miria Sylva Rhea Aria Meridia Aether Selene Isla Calla Zephyr Selva Althea Caldera Prima Caelia Serene Elva Eira Viridia Elysia Nova Hira Maris Elara'.split(' ')
const originCache=new Map()
export function origins(seed){
  if(originCache.has(seed))return originCache.get(seed)
  const first=seed===FIRST_SEED
  const stars=new Set(),galaxies=new Set(),r=rng(hash(seed,153319))
  const home=first?0:Math.floor(r()*GALAXIES)
  const family=first?'Milky Way':pick(startGalaxies,hash(seed,482))
  const list=CIVS.map(base=>{
    const i=base.id
    let g=home,s=base.s
    if(i>3) {
      if(first)g=base.g
      else do{g=Math.floor(r()*GALAXIES)}while(galaxies.has(g))
    }
    galaxies.add(g)
    if(!first)do{s=Math.floor(r()*STARS)}while(stars.has(starID(g,s)))
    stars.add(starID(g,s))
    return {...base,g,s,home:starID(g,s),ix:first?HOME:1+Math.floor(r()*3),
      galaxy:i<=3?family:base.galaxy,star:i||first?base.star:pick(startStars,hash(seed,949)),
      biome:i||first?base.biome:pick(['garden','garden','garden','tidal','autumn','alpine','garden','tidal'],hash(seed,3102)),
      world:i||first?base.world:pick(startWorlds,hash(seed,54))}
  })
  if(originCache.size>64)originCache.clear()
  originCache.set(seed,list)
  return list
}
export const homeStar=(i,seed=FIRST_SEED)=>origins(seed)[i].home
export const originOf=(id,seed=FIRST_SEED)=>origins(seed).findIndex(p=>p.home===id)
const humanCities=('Alder Brookfield Meridian Willow Emberfall Arcadia Seabrook Amaranth Thornvale Dawnport Larkspur Crest Oakheart Mosswood Brightwater Windward Rivermark Halcyon Fairhaven Highgate Wrenfield Portside Astra Longshore Dales Verdan Iona Rosewood Aster Brindle Luma Glenvale Stonehill Orison Mirren Elmswell').split(' ')
const prefix='Al Cal Ere Van Tor Lo Si Nar Kei Sor Myr Im Va Eol Tyr Ilo Ba Su Ma Ze Rae Ol Khe Vo Sel Tal Shi O Or Ari Hyra Is Nu Ae Na Vi Ca Lys Aro Ela Ani Fen Tho'.split(' ')
const mid='d l n t v r th m s c p nn st dr z h vi tr y x'.split(' ')
const post='is os us a um i eon ora en es ea in ia el io on une ari as an ur ei ara yr or ir ix eth'.split(' ')
export function nameOf(k) {return pick(prefix,k)+pick(mid,k>>>8)+pick(post,k>>>14)}
export function cityName(seed,c,i) {
  if(!i) return CIVS[c].city
  if(!c&&i<=humanCities.length) return humanCities[(i-1+hash(seed,124)%humanCities.length)%humanCities.length]
  return nameOf(hash(seed,c,411,i))
}
export function yearAt(t) {
  const points=[[0,1],[12,15],[35,103],[110,1520],[185,4750],[250,6450],[330,7510],[455,8850],[590,9720],[760,10100],[865,10600],[970,13100],[1100,44500],[1220,232000]]
  for(let i=1;i<points.length;i++) {
    let [t1,y1]=points[i-1],[t2,y2]=points[i]
    if(t<=t2)return Math.floor(mix(y1,y2,(t-t1)/(t2-t1)))
  }
  return Math.floor(232000+(t-1220)*7300)
}
export const planetBands=['volcanic','ochre','garden','glacial','tidal','rose','amethyst','basalt']
const catalogue=new Map()
export function starMeta(seed,id) {
  const key=seed*4096+id
  if(catalogue.size>65536)catalogue.clear()
  if(catalogue.has(key))return catalogue.get(key)
  const g=Math.floor(id/STARS), s=id%STARS
  const origin=originOf(id,seed),sol=origin===0&&seed===FIRST_SEED
  const p=origins(seed)[origin]
  const sun=p?p.star:nameOf(hash(seed,337,id))
  const count=sol?12:9+hash(seed,id,93)%7
  const inner=sol?4:4+hash(seed,61,id)%2
  const outer=sol?8:Math.min(count-2,inner+2+hash(seed,11,id)%4)
  const kind=p?p.ix:hash(seed,id,457)%inner
  const moons=[],satellites=[],solid=[]
  for(let i=0;i<count;i++) {
    const gas=i>=inner&&i<outer
    if(!gas)solid.push(i)
    const n=sol?[0,0,1,2,4,5,3,2,1,0,0,1][i]:i===kind?1+hash(seed,id,i,59)%3:gas?2+hash(seed,id,i,76)%4:hash(seed,id,i,576)%3
    moons.push([])
    for(let m=0;m<n;m++){
      const ix=count+satellites.length
      satellites.push({parent:i,n:m,ix})
      moons[i].push(ix)
    }
  }
  for(const {ix} of satellites)solid.push(ix)
  const rocks=solid.length
  const meta={id,s,g,origin,sun,count,rocks,kind,inner,outer,solid,moons,satellites,sol,total:count+satellites.length,color:sol?'#ffd28a':pick(['#ffad62','#ffdc91','#e8faff','#b3e1ff','#ff995e'],hash(seed,id,65))}
  // Center each system's habitable band on its temperate orbit. Luminosity
  // belongs to the star, so every world and moon receives the same spectrum.
  const temperate=sol?1:(.24+(kind+1)**2.55*.059)*(1+.08*rand(seed,id,93))
  meta.luminosity=temperate*temperate*(sol?1:origin>=0?.965+rand(seed,id,210)*.074:.79+rand(seed,id,210)*.43)
  meta.activity=sol?.46:clamp(.22+.62*rand(seed,id,315)+.14*(meta.luminosity<.3))
  meta.weatherKey=hash(seed,id,29301)
  catalogue.set(key,meta)
  return meta
}
const solNames=['Cinder','Aurea','Terra','Rufus','Jovia','Saturn','Caelus','Neris','Pluto','Haumea','Makemake','Eris']
const solBands=['basalt','volcanic','garden','ochre','storm','rings','icegas','bluegas','glacial','basalt','glacial','basalt']
const lunaNames='Luna Phobos Deimos Io Europa Ganymede Callisto Enceladus Tethys Dione Rhea Titan Ariel Umbriel Titania Triton Nereid Charon Dysnomia'.split(' ')
const orbitalAU=[.39,.72,1,1.52,5.2,9.58,19.2,30.1,39.5,43.1,45.8,67.7]
export function worldMeta(seed,id,ix) {
  const star=starMeta(seed,id)
  const k=hash(seed,id,ix,1033)
  const origin=star.origin>=0 && ix===star.kind ? star.origin : -1
  const gas=ix>=star.inner&&ix<star.outer
  const moon=star.satellites[ix-star.count]
  const orbit=moon?moon.parent:ix
  const au=!star.sol?(.24+(orbit+1)**2.55*.059)*(1+.08*rand(seed,id,93)):orbitalAU[orbit]
  let name=origin>=0?origins(seed)[origin].world:star.sol?(moon?lunaNames[ix-star.count]:solNames[ix]):nameOf(k)
  let biome=origin>=0?origins(seed)[origin].biome:moon?(star.sol&&ix===12?'basalt':pick(['basalt','glacial','volcanic','ochre'],k)):star.sol?solBands[ix]:gas?pick(['storm','rings','icegas','bluegas'],k):pick(planetBands,k)
  let radius=moon?(star.sol&&ix===12?1737:Math.floor(311+rand(k,2)*2430)):star.sol?[2450,6015,6371,3460,60200,51220,25550,24300,1188,816,715,1163][ix]:origin===0?Math.floor(5780+rand(k,2)*3230):Math.floor((gas?20330:3300)+rand(k,2)*(gas?38000:5500))
  if(origin<0&&!star.sol&&!gas){
    const sunlight=star.luminosity/(au*au)
    if(sunlight<.47&&biome!=='basalt')biome=moon&&k%4===0?'basalt':'glacial'
    if(sunlight>2.22)biome=moon?'basalt':'volcanic'
    else if(sunlight>1.46&&!moon&&biome!=='volcanic')biome='ochre'
  }
  return {id,ix,origin,k,name,biome,gas,radius,star,moon,au}
}
export function galaxyMeta(seed,g) {
  const origin=origins(seed).findIndex(p=>p.g===g)
  return {g,name:origin>=0?origins(seed)[origin].galaxy:'NGC '+(1200+(hash(seed,3)%7000+g*73)%8100),origin}
}
export function systemPos(seed,id) {
  const s=id%STARS
  const offset=rand(seed,Math.floor(id/STARS),33)*TAU
  const r=0.2+0.78*Math.sqrt(((s*13+15)%STARS)/STARS)
  const a=offset+(s%4)*Math.PI/2+r*4.35+rand(seed,id,94)*0.53
  return [Math.sin(a)*r,(rand(seed,id,9)-.5)*.096,Math.cos(a)*r]
}
export function galaxyPos(seed,g) {
  if(!g)return [0,0,0]
  const i=g-1
  const r=Math.sqrt((i+.9)/(GALAXIES-1))
  const a=(i*.618033989+rand(seed,i,4)*.05)*TAU
  return [Math.cos(a)*r,(rand(seed,g,70)-.5)*.45,Math.sin(a)*r]
}
