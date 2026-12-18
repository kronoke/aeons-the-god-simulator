import * as T from 'three'
import { clamp, smooth, mix, rand, rng, hash, unit, dot, TAU, pick } from './core.js'
import { pbr, Batch, tangent, shape, sub, glow } from './shape.js'
import { climateOf } from './climate.js'
import { streetUnit } from './layout.js'

const palettes={
  // deep water, blue water, reef, sand, dry meadow, wet meadow, elevated grass, stone, ice
  garden:   [0x103b71,0x1176a3,0x49d4cc,0xffdf9f,0xafbf51,0x369859,0x9ea358,0x8a7c73,0xf5faff],
  autumn:   [0x102e5a,0x1b718d,0x59d9bf,0xffdda9,0xd4b451,0x86a647,0xc19c4e,0x94725e,0xfff8e7],
  alpine:   [0x112f66,0x116299,0x75ebdf,0xffdfb3,0xabc660,0x298574,0x6a9c7d,0x68798d,0xf0faff],
  amethyst: [0x07366f,0x156ca4,0x5ee0cd,0xf9cfbf,0xb28adc,0x7759b4,0xe8aacd,0x957ca1,0xfff5ff],
  ochre:    [0x123047,0x1c6576,0x50ccba,0xf6d9a6,0xe89751,0xc5653d,0xebac69,0x954e34,0xffe0bb],
  rose:     [0x322660,0x564a9a,0xabdbe8,0xffddba,0xff94ab,0xbc4b86,0xf9768b,0x9c6876,0xfff2fb],
  glacial:  [0x142e62,0x35669f,0x83dce9,0xe3ffff,0x70c4d3,0x478cbe,0x97c2e8,0x7391aa,0xf4fbff],
  tidal:    [0x093e7e,0x0d83ad,0x43edd1,0xf5edac,0x83da9e,0x269570,0x57c899,0x678888,0xf4fcff],
  basalt:   [0x343343,0x47434d,0x6a6669,0xe2cab1,0x83796f,0x6b646a,0xab9d84,0x574f50,0xdedbe4],
  volcanic: [0x661929,0xc13713,0xff8821,0xfeb23c,0x5e3f43,0x382e3a,0x764236,0x4c3641,0xf4905d]
}
export const palette=biome=>(palettes[biome]||palettes.garden).map(hex=>new T.Color(hex))
function shade(info,p,colors,drought=false) {
  const {med,fine,h,grain,humid,cap}=info
  const detail=(med*.4+fine*.6+grain*.4)
  const amt=clamp(.38+humid*.63+med*.52+fine*.21+grain*.15+Math.abs(p[1])*.26)
  const col=colors[4].clone().lerp(colors[5],amt)
  col.lerp(colors[6],clamp((h-.022)*29)*.86)
  if(drought)col.lerp(new T.Color(0xc08940),.62)
  const rock=clamp((h-.034+detail*.012)*55)
  col.lerp(colors[7],rock).multiplyScalar(1+grain*.18+fine*.09)
  const ice=smooth(.074,.088,h+fine*.022+Math.max(0,cap-.465)*.048)
  col.lerp(colors[8],ice)
  col.lerp(colors[3],1-smooth(.007,.015+grain*.006,h))
  if(cap>.81)col.lerp(colors[8],smooth(.828,.925,cap))
  return col
}
function waterColor(info,colors){
  const {f,med,fine,grain}=info
  const depth=-f*1.5
  const col=colors[2].clone().lerp(colors[1],smooth(.001,.12,depth))
  col.lerp(colors[0],smooth(.052,.38,depth))
  col.multiplyScalar(.95+.055*med+.037*fine+.026*grain)
  if(info.cap>.93)col.lerp(colors[8],.45)
  return col
}

// Two crossing surfaces give naturally jagged, shallow shorelines. Terrain
// faces retain a blend of the true triangle normal and the planet normal.
export function terrainPaint(fluid,cold){
  const soil=pbr({vertexColors:true,roughness:.96})
  const dry={value:0},season={value:0},layer={value:0},frost={value:cold?1:0}
  soil.onBeforeCompile=shader=>{
    shader.uniforms.arid=dry;shader.uniforms.season=season;shader.uniforms.layer=layer;shader.uniforms.frost=frost
    shader.vertexShader='attribute vec3 thermalZone; varying vec3 zone; varying vec3 paintPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nzone=thermalZone;paintPos=position;')
    shader.fragmentShader='uniform float arid,season,layer,frost; varying vec3 zone; varying vec3 paintPos;\n'+paintFunctions+shader.fragmentShader.replace('#include <color_fragment>',landShader)
  }
  const waves={value:0}
  const ocean=pbr({vertexColors:true,roughness:fluid?.36:.92,metalness:fluid?.065:.02})
  if(fluid)ocean.onBeforeCompile=shader=>{
    shader.uniforms.waveTime=waves
    shader.vertexShader='attribute float coast; varying float vCoast; varying vec3 localPos;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvCoast=coast; localPos=position;')
    shader.fragmentShader='uniform float waveTime; varying float vCoast; varying vec3 localPos;\n'+paintFunctions+shader.fragmentShader.replace('#include <color_fragment>',foamShader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal=normalize(normal+0.011*vec3(sin(localPos.y*410.+waveTime),cos(localPos.x*540.+waveTime*.7),sin(localPos.z*300.+waveTime*.2)));')
  }
  return {soil,ocean,waves,dry,season,layer,frost}
}

export function terrain(geo,group,detail=138) {
  const n=detail,climate=climateOf(geo.meta)
  const colors=palette(geo.biome)
  const fluid=climate.vapour||geo.biome==='volcanic'
  if(!fluid){
    // The lower mesh fills basins. On airless and frozen worlds the
    // exposed material is rock or ice, with no surf or water glints.
    const basin=climate.frozen&&climate.pressure?colors[8]:colors[7]
    colors[0]=basin.clone().multiplyScalar(.48)
    colors[1]=basin.clone().multiplyScalar(.68)
    colors[2]=basin.clone().multiplyScalar(.87)
  }
  const land={pos:[],norm:[],col:[],links:[],zone:[]},sea={pos:[],norm:[],col:[],coast:[]}
  const random=rng(hash(geo.k,392))
  const dst=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
  function tri(u,v,w) {
    if(u.f>0||v.f>0||w.f>0) {
      a.set(v.x-u.x,v.y-u.y,v.z-u.z)
      b.set(w.x-u.x,w.y-u.y,w.z-u.z)
      dst.crossVectors(a,b).normalize()
      const q=.966+random()*.055
      for(const o of [u,v,w]){
        land.links.push(o)
        land.zone.push(o.temp,o.warmth,o.rain)
        land.pos.push(o.x,o.y,o.z)
        const weight=.242+smooth(.025,.058,o.h)*.47
        land.norm.push(mix(o.p[0],dst.x,weight),mix(o.p[1],dst.y,weight),mix(o.p[2],dst.z,weight))
        land.col.push(o.color.r*q,o.color.g*q,o.color.b*q)
      }
    }
    if(u.f<0||v.f<0||w.f<0) {
      const q=.96+random()*.072
      for(const o of [u,v,w]){
        sea.pos.push(...o.p);sea.norm.push(...o.p)
        sea.col.push(o.sea.r*q,o.sea.g*q,o.sea.b*q)
        sea.coast.push(o.f)
      }
    }
  }
  const faces=[]
  for(let face=0;face<6;face++) {
    const grid=[]
    const cells=[]
    faces.push(cells)
    for(let j=0;j<=n;j++){
      for(let i=0;i<=n;i++){
        const jitter=i*j*(n-i)*(n-j)===0?0:.64
        const x=Math.tan(((i+(random()-.5)*jitter)/n-.5)*Math.PI*.5)
        const y=Math.tan(((j+(random()-.5)*jitter)/n-.5)*Math.PI*.5)
        const p=[unit(x,y,1),unit(-x,y,-1),unit(1,y,-x),unit(-1,y,x),unit(x,1,-y),unit(x,-1,y)][face]
        const o=geo.sample(...p)
        const r=1+o.h
        const latitude=Math.abs(p[1])
        const temp=climate.mean+climate.poleDrop*(1/3-latitude*latitude)-clamp((o.h-.01)*78,0,8.2)*climate.lapse
        const coast=climate.water?1-smooth(.012,.196,o.f):0
        const warmth=climate.tiltWave*(.12+1.82*latitude**.89)*(1-.53*coast)*(p[1]<0?-1:1)
        const rain=climate.vapour?clamp(climate.water*.76+coast*.18+o.humid*.32+o.med*.19+.25*(1-smooth(.01,.33,latitude))-.18*(1-smooth(.0,.23,Math.abs(.49-latitude)))):0
        grid.push({temp,warmth,rain,x:p[0]*r,y:p[1]*r,z:p[2]*r,h:o.h,f:o.f,p,color:shade(o,p,colors),sea:waterColor(o,colors),u:x,v:y,inv:Math.hypot(1,x,y)/r})
        if(!i||!j)continue
        const k=grid.length-1,aa=grid[k-n-2],bb=grid[k-n-1],cc=grid[k-1],dd=grid[k]
        const diag=random()<.5
        if(diag){tri(aa,bb,cc);tri(bb,dd,cc)}
        else {tri(aa,bb,dd);tri(aa,dd,cc)}
        cells.push([k-n-2,k-n-1,k-1,k,diag])
      }
    }
    faces[face].grid=grid.map(q=>{
      q.link={u:q.u,v:q.v,inv:q.inv,base:q.inv,p:q.p,r:1+q.h}
      return q.link
    })
  }
  geo.snap=([x,y,z])=>{
    const a=Math.max(Math.abs(x),Math.abs(y),Math.abs(z))
    const face=a===Math.abs(z)?(z>0?0:1):a===Math.abs(x)?(x>0?2:3):(y>0?4:5)
    const u=(face===2?-z:face===3?z:face===1?-x:x)/a,v=(face===4?-z:face===5?z:y)/a
    const cells=faces[face],g=cells.grid
    const i=Math.floor((Math.atan(u)*2/Math.PI+.5)*n),j=Math.floor((Math.atan(v)*2/Math.PI+.5)*n)
    function hit(a,b,c) {
      const den=(b.v-c.v)*(a.u-c.u)+(c.u-b.u)*(a.v-c.v)
      const A=((b.v-c.v)*(u-c.u)+(c.u-b.u)*(v-c.v))/den
      const B=((c.v-a.v)*(u-c.u)+(a.u-c.u)*(v-c.v))/den
      if(A<-.00001||B<-.00001||A+B>1.00001)return 0
      return Math.max(1,Math.hypot(1,u,v)/(A*a.inv+B*b.inv+(1-A-B)*c.inv))
    }
    for(const offset of [0,-1,1,-n,n,-n-1,-n+1,n-1,n+1]){
      const cell=cells[j*n+i+offset]
      if(!cell)continue
      const [a,b,c,d,diag]=cell
      const h=diag?(hit(g[a],g[b],g[c])||hit(g[b],g[d],g[c])):(hit(g[a],g[b],g[d])||hit(g[a],g[d],g[c]))
      if(h)return h
    }
    return geo.height([x,y,z])
  }
  function mount(data,mat) {
    const g=new T.BufferGeometry()
    for(const [dest,src] of [['position','pos'],['color','col'],['normal','norm']])g.setAttribute(dest,new T.Float32BufferAttribute(data[src],3))
    if(data.zone)g.setAttribute('thermalZone',new T.Float32BufferAttribute(data.zone,3))
    if(data.coast)g.setAttribute('coast',new T.Float32BufferAttribute(data.coast,1))
    const m=new T.Mesh(g,mat)
    m.receiveShadow=true
    m.castShadow=!data.coast
    group.add(m)
    return m
  }
  const {soil,ocean,waves,dry,season,layer,frost}=terrainPaint(fluid,climate.vapour||climate.frozen)
  const surface=mount(land,soil)
  mount(sea,ocean)
  // Grade a continuous terrace under each occupied town. The height
  // sampler and the drawn triangles use the same adjusted grid vertices.
  const refs=land.links.map(o=>o.link)
  const pos=surface.geometry.attributes.position,normal=surface.geometry.attributes.normal
  let graded=[],count=0
  function level(sites,n) {
    if(graded!==sites||count>n) {
      for(const face of faces)for(const v of face.grid)v.inv=v.base
      count=0;graded=sites
    }
    const begin=count
    for(;count<n;count++){
      const p=sites[count],h=geo.height(p)
      const flat=streetUnit(count)*73.5,fade=flat+.016
      const minDot=1-.5*fade*fade
      for(const face of faces)for(const v of face.grid) {
        const d=dot(p,v.p)
        if(d<minDot)continue
        const distance=Math.sqrt(Math.max(0,2-2*d))
        const radius=mix(h/d,v.r,smooth(flat,fade,distance))
        v.inv=v.base*v.r/radius
      }
    }
    if(n===begin&&n!==0)return
    for(let i=0;i<refs.length;i++){
      const v=refs[i],r=v.base*v.r/v.inv
      pos.setXYZ(i,v.p[0]*r,v.p[1]*r,v.p[2]*r)
      if(v.inv!==v.base)normal.setXYZ(i,...v.p)
    }
    pos.needsUpdate=true
    normal.needsUpdate=true
    surface.geometry.computeBoundingSphere()
  }
  return {waves,dry,layer,frost,season,surface,level}
}
const paintFunctions=[
  'float fh(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}',
  'float paint(vec3 x){',
  ' vec3 f=fract(x),p=floor(x); f=f*f*(3.0-2.0*f);',
  ' return mix(mix(mix(fh(p),fh(p+vec3(1,0,0)),f.x),mix(fh(p+vec3(0,1,0)),fh(p+vec3(1,1,0)),f.x),f.y),',
  ' mix(mix(fh(p+vec3(0,0,1)),fh(p+vec3(1,0,1)),f.x),mix(fh(p+vec3(0,1,1)),fh(p+vec3(1,1,1)),f.x),f.y),f.z);}',
  'float brush(vec3 p){',
  ' float a=paint(p*36.);',
  ' vec3 q=vec3(p.x*87.-p.y*46.,p.x*48.+p.y*137.,p.z*97.)+a*1.9;',
  ' float w=paint(q);float d=paint(q*vec3(2.,4.,2.)+2.1*w);',
  ' return (a-.5)*.35+(w-.5)*.3+(d-.5)*.28;',
  '}'
].join('\n')+'\n'
const landShader=['#include <color_fragment>',
  'float green=step(diffuseColor.r*.77,diffuseColor.g)*step(diffuseColor.b*.82,diffuseColor.g);',
  'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.54,.25,.045),arid*green*.67);',
  'float mottled=brush(paintPos);',
  'float pen=paint(paintPos*vec3(3700.,6800.,3200.));',
  'diffuseColor.rgb*=1.0+.79*mottled+.09*(pen-.5);',
  'diffuseColor.rgb+=mottled*vec3(.16,.077,.003)*green;',
  'float temperature=zone.x+zone.y*season;',
  'float freeze=(1.-smoothstep(-6.,1.2,temperature+mottled*9.))*frost;',
  'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.77,.89,.986)+mottled*.26,.87*freeze);',
  'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.39,.089),.27*green*smoothstep(29.,39.,temperature));',
  'if(layer>.5){',
  ' vec3 col=mix(vec3(.112,.102,.504),vec3(.041,.65,.91),smoothstep(-32.,0.,temperature));',
  ' col=mix(col,vec3(.19,.68,.37),smoothstep(0.,14.,temperature));',
  ' col=mix(col,vec3(1.,.69,.088),smoothstep(14.,24.,temperature));',
  ' col=mix(col,vec3(.85,.071,.041),smoothstep(24.,38.,temperature));',
  ' if(layer>1.5){col=mix(vec3(.93,.49,.132),vec3(.286,.84,.68),smoothstep(.05,.65,zone.z));col=mix(col,vec3(.057,.12,.68),smoothstep(.61,.94,zone.z));}',
  ' diffuseColor.rgb=mix(diffuseColor.rgb,col,.92)+.13*mottled;',
  '}',
  'diffuseColor.rgb=max(diffuseColor.rgb,vec3(.004));'
].join('\n')
const foamShader= ' #include <color_fragment>\n'+[
  'float w=sin(100.0*localPos.x+46.0*localPos.y-waveTime*0.8)*sin(127.0*localPos.z+19.*localPos.y+waveTime*.42);',
  'float lineA = smoothstep(-.011,-.003,vCoast+.004*w);',
  'float lineB = (1.0-smoothstep(.0,.003,abs(vCoast+.027+.004*w+.004*sin(waveTime*.55))))*max(0.,w+.12);',
  'float wave=paint(localPos*vec3(114.,612.,186.)+vec3(.08,.1,0.)*waveTime);',
  'float brushwork=brush(localPos);',
  'diffuseColor.rgb*=1.+.45*brushwork+.112*(wave-.5);',
  'float surf=.6*smoothstep(.835,.967,wave)*smoothstep(-.24,-.05,vCoast);',
  'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,1.0,.91),.68*lineA+.52*lineB+surf);'
].join('\n')

export function makeAtmosphere(group,biome) {
  const tint=biome==='rose'?0xff7fc6:biome==='ochre'||biome==='volcanic'?0xffa050:biome==='amethyst'?0xbca8ff:0x57cfff
  const vertexShader='varying vec3 n; varying vec3 dir; void main(){vec4 view = modelViewMatrix * vec4(position,1.0); n = normalize(normalMatrix * normal); dir = -view.xyz;gl_Position=projectionMatrix*view;}'
  const atmos=[]
  function shell(radius,outside,opacity) {
    const m=new T.ShaderMaterial({
      uniforms:{tint:{value:new T.Color(tint)},strength:{value:opacity}},
      vertexShader,
      fragmentShader:'varying vec3 n; varying vec3 dir; uniform vec3 tint; uniform float strength; void main(){'+
        'vec3 nn=normalize(n);float v=abs(dot(normalize(dir),nn)); float sun=clamp(.6+dot(nn,normalize(vec3(-.6,.75,.25)))*.51,.12,1.);'+
        (outside?'float a=pow(smoothstep(0.025,.455,v),2.5);':'float a=pow(max(0.,1.-v),3.8);')+
        'gl_FragColor=vec4(tint,strength*a*sun);\n#include <colorspace_fragment>\n}',
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:outside?T.BackSide:T.FrontSide
    })
    const mesh=new T.Mesh(new T.SphereGeometry(radius,128,96),m)
    mesh.renderOrder=5
    group.add(mesh)
    atmos.push(m)
  }
  shell(1.091,true,1.23)
  shell(1.004,false,.66)
  return atmos
}

const forestColors={
  garden:[0x24653d,0x257e4b,0x4a9c40,0x4f852b,0x226446,0x35752f,0x86af37,0x2b7951],
  autumn:[0x967544,0xc36629,0xe49521,0xd44322,0xe4b337,0x8d8733,0x6e8639],
  alpine:[0x1d6664,0x318860,0x336454,0x276b54,0x79a44a],
  tidal:[0x1b8e56,0x318461,0x21785d,0x60ad47],
  amethyst:[0x964ab6,0xdf86e6,0xb395ed,0x583da2],
  rose:[0xff8da7,0xeb6185,0xd6526b,0xfab6a5],
  glacial:[0x54cbe0,0xe5fbff,0xa2ebf7,0x2e86b2],
  ochre:[0xa24f35,0x817537,0x999045,0xbd5b39]
}
export function grove(batch,frame,k,h,biome,detail=true) {
  const tree=forestColors[biome]||forestColors.garden
  const r=rng(k)
  const shade=pick(tree,k>>>3)
  const top=new T.Color(shade).multiplyScalar(1.3)
  const turn=r()*TAU
  const stem=h*.33
  if(['glacial','amethyst'].includes(biome)) {
    batch.add('gem',shade,frame,0,h*.42,0,h*.44,h*1.25,h*.49,[0,turn,.12])
    batch.add('gem',top,frame,h*.18,h*.28,0,h*.29,h*.86,h*.27,[.16,turn,-.27])
    return
  }
  if(detail)batch.add('cyl:5',0x6f4830,frame,0,stem*.32,0,h*.11,stem*1.25,h*.11,turn)
  if(biome==='rose'||r()<.24){
    batch.add('rock',shade,frame,0,h*.55,0,h*.9,h*.76,h*.78,turn)
    if(detail)batch.add('ico',top,frame,h*.16,h*.78,0,h*.68,h*.56,h*.61,turn)
  }else{
    batch.add('cone:7',shade,frame,0,h*.46,0,h*.63,h*.68,h*.63,turn)
    batch.add('cone:7',top,frame,0,h*.74,0,h*.46,h*.63,h*.46,turn+.5)
    if(detail&&h>.029)batch.add('cone:7',shade,frame,0,h*.61,0,h*.57,h*.64,h*.57,turn+.3)
  }
}
export function vegetation(geo,group,sites,count) {
  const r=rng(hash(geo.k,927))
  const batch=new Batch()
  const n=geo.noise
  const landless=geo.barren||climateOf(geo.meta).shelter
  const total=landless?2800:32000
  const items=geo.canopy||[]
  if(!geo.canopy)for(let i=0;i<total;i++){
    const y=r()*2-1,ang=TAU*r(),m=Math.sqrt(1-y*y)
    const point=[Math.sin(ang)*m,y,Math.cos(ang)*m]
    const {h,f,grain,humid,cap}=geo.sample(...point)
    if(f<.011||h>.069||cap>.883)continue
    const k=hash(geo.k,i,73)
    const s=r()
    if(landless||h>.034||s<.046){
      if(s>.42||f<.018)continue
      items.push({point,k,rock:true,ang})
      continue
    }
    if(h<.012)continue
    const treeMask=n(point[0]*8+6,point[1]*8+5,point[2]*8-2)+grain*.46+humid*.44
    if(treeMask<-.016||geo.biome==='ochre'&&treeMask<.36)continue
    items.push({point,k})
  }
  geo.canopy=items
  const remaining=[]
  for(const item of items){
    const {point,k}=item
    let near=false
    for(let j=0;j<count;j++)if(dot(point,sites[j])>(j===0?.9961:.9983)){near=true;break}
    if(near)continue
    remaining.push({point,part:batch.subset()})
    const frame=tangent(point,geo.snap(point)-.002)
    if(item.rock){
      const height=.009+rand(k,2)*.026
      batch.add('ico',pick([0x827768,0xa09889,0x999587,0x74827c,0xa6a499],k),frame,0,height*.23,0,height*.96,height*(.45+rand(k)),height*.9,[.3,item.ang,.1])
    }else grove(batch,frame,k,.011+.026*rand(k,24)**1.7,geo.biome)
  }
  // A small ring of saplings, wildflowers and boulders gives the home valley
  // landmarks at walking distance as well as from orbit.
  if(!landless&&count) {
    const r=rng(hash(geo.k,2499))
    const p=sites[0],frame=tangent(p,geo.height(p))
    for(let i=0;i<60;i++){
      const a=r()*TAU,rad=.085+r()*.037
      const x=Math.sin(a)*rad,z=Math.cos(a)*rad
      const q=new T.Vector3(x,0,z).applyMatrix4(frame).normalize().toArray()
      const {h,f}=geo.sample(...q)
      if(f<.029||h>.043||sites.some((p,j)=>j>0&&j<count&&dot(q,p)>.9983))continue
      remaining.push({point:q,part:batch.subset()})
      const fr=tangent(q,geo.snap(q)-.001)
      if(i%4===0)grove(batch,fr,hash(geo.k,i),.012+r()*.018,geo.biome)
      else {
        const size=.002+r()*.006
        batch.add('ico',i%3===0?0x9dbc45:i%3===1?0x769d2e:0x87ae51,fr,0,size*.28,0,size*1.1,size,size*1.2,a)
      }
    }
  }
  const forest=batch.finish(group)
  // Expanding a world clears just the new plots. Moving or removing a
  // settlement takes the full rebuild path so the canopy can return.
  forest.clearSites=(start,end)=>{
    for(const {point,part} of remaining){
      if(!part.visible)continue
      for(let j=start;j<end;j++){
        if(dot(point,sites[j])>.9983){part.visible=false;break}
      }
    }
  }
  return forest
}
export function clouds(geo,group) {
  const batch=new Batch()
  const r=rng(hash(geo.k,253))
  const knots=[]
  for(let j=0;j<65;j++){
    const y=r()*1.84-.92
    const a=r()*TAU,m=Math.sqrt(1-y*y)
    const p=[m*Math.cos(a),y,m*Math.sin(a)]
    if(p[2]>.84 || knots.some(q=>dot(p,q)>.97))continue
    knots.push(p)
    const scale=.73+r()*.96
    const fr=tangent(p,1.048+r()*.022,(r()-.5)*.51)
    const count=Math.round(8+r()*5)
    for(let i=0;i<count;i++){
      const frac=i/(count-1)
      const x=(frac-.5)*.209*scale
      const z=r()*.035-.017+.022*Math.sin(frac*3.94)
      const s=(.018+r()*.031)*scale*(1-.92*Math.abs(frac-.5))
      const y=s*.18-x*x*.47
      batch.add('sphere:10',pick([0xf3f3ee,0xe6eafb,0xe0ecf6],hash(i,j)),fr,x,y,z,s*1.67,s*.68,s*1.19,.21,'snow')
      if(i%2===0)batch.add('sphere:8',0xcddcec,fr,x-.006,y-.004,z-.023,s*2.55,s*.39,s*.82,.19,'snow')
      if(i%3===1)batch.add('sphere:8',0xfff4e9,fr,x+.009,y+.005,z+.018,s*1.36,s*.54,s*.78,.23,'snow')
    }
    for(let l=0;l<3;l++)batch.add('sphere:10',0xcbd9ef,fr,.021*l-.029,-.009,.04+l*.012,.169*scale*(1-.2*l),.0052,.0194,.19,'snow')
  }
  const clouds=batch.finish(group,false)
  const pearl=pbr({roughness:.94,metalness:0,transparent:true,opacity:.89,emissive:0x7888b0,emissiveIntensity:.17})
  pearl.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
      'float edge=abs(dot(normal,normalize(vViewPosition)));',
      'outgoingLight=mix(outgoingLight*.74,vec3(.95,.78,.72),.18*pow(1.-edge,1.7));',
      'diffuseColor.a*=.52+.48*smoothstep(.01,.39,edge);',
      '#include <opaque_fragment>'
    ].join('\n'))
  }
  clouds.traverse(mesh=>{if(mesh.isInstancedMesh)mesh.material=pearl})
  return clouds
}

export function giant(geo,group) {
  const colors={rings:[0xc89c69,0xffe2a5,0xb0846b],bluegas:[0x4469b2,0x71bbea,0x304aa6],icegas:[0x69afba,0xade6e5,0x337ca2],storm:[0xc08158,0xffd9a6,0xbc7257]}
  const c=(colors[geo.biome]||colors.storm).map(h=>new T.Color(h))
  const g=new T.SphereGeometry(1,122,94)
  const p=g.attributes.position,arr=[]
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    const v=y+.029*geo.noise(x*4,y*7,z*4)+.007*geo.noise(x*21,y*30,z*21)
    const col=c[0].clone().lerp(c[1],.5+.48*Math.sin(v*23)).lerp(c[2],.31+.23*Math.cos(v*67))
    arr.push(col.r,col.g,col.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(arr,3))
  group.add(new T.Mesh(g,pbr({vertexColors:true})))
  if(geo.biome==='rings'){
    const r=rng(geo.k)
    for(let i=0;i<95;i++){
      if(i>65&&i<72)continue
      const mesh=new T.Mesh(new T.RingGeometry(1.24+i*.008,1.2479+i*.008,124),pbr({color:pick(colors.rings,i),transparent:true,opacity:r()*.6+.24,side:T.DoubleSide}))
      mesh.rotation.x=-Math.PI*.43
      group.add(mesh)
    }
  }
}
