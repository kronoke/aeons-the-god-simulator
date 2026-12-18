import * as T from 'three'
import {Batch,pbr,glow,halo,shape,sub,dispose} from './shape.js'
import {rng,rand,hash,mix,clamp,smooth,pick,TAU} from './core.js'
import {noise3} from './geography.js'

const root=new T.Matrix4(), timber=0x85502e,oak=0xb77844,logend=0xf3bc7c,rope=0xd5a45e,iron=0x4f5454
const ceramic=0xc36638,honey=0xe3a144,ivory=0xffe6b3,cloth=0xc74b35,blue=0x2e747b,linen=0xe2bf89
const greens=[0x588934,0x5b992d,0x78a333,0x92b335,0x43803c,0x3b8048,0x868d26]
const stones=[0x907f73,0x9c9075,0xa18b79,0xb1a18c,0xb7a690,0x846d62]
const stone=i=>pick(stones,i)
const box=(b,f,c,x,y,z,w,h,d,a=0,m='matte')=>b.add('box',c,f,x,y,z,w,h,d,a,m)
const egg=(b,f,c,x,y,z,w,h,d,a=0,m='matte')=>b.add('sphere:10',c,f,x,y,z,w,h,d,a,m)
const cyl=(b,f,c,x,y,z,w,h,d=w,a=0,m='matte')=>b.add('cyl:14',c,f,x,y,z,w,h,d,a,m)
const ring=(b,f,c,x,y,z,r,t=.06,a=0,m='matte')=>b.add('torus:20:0.05',c,f,x,y,z,r,t*10,r,a,m)
function branch(b,f,color,start,end,radius,top=.75) {
  const s=new T.Vector3(...start),e=new T.Vector3(...end),m=s.clone().lerp(e,.5),u=e.clone().sub(s)
  const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),u.clone().normalize())
  const tr=new T.Matrix4().makeRotationFromQuaternion(q).setPosition(m).premultiply(f)
  b.add(top===1?'cyl:8':'cyl:8:0.34',color,tr,0,0,0,radius,u.length(),radius)
}
function pot(b,f,c,x,y,z,r,plant=false) {
  egg(b,f,c,x,y+r*.44,z,r,r*1.04,r)
  cyl(b,f,c,x,y+r*.84,z,r*.6,r*.35)
  ring(b,f,linen,x,y+r,z,r*.64,r*.057)
  cyl(b,f,0x472a1d,x,y+r*1.006,z,r*.54,.01)
  ring(b,f,c===blue?ivory:0xffc780,x,y+r*.46,z,r*.98,r*.04)
  if(plant)for(let i=0;i<6;i++){
    const a=i*TAU/6
    const v=sub(f,x,y+r,z,a)
    egg(b,v,i%2?0x70a142:0x4f8a50,0,r*.27,r*.21,r*.24,r*.92,r*.114,[.61+i*.047,0,0])
  }
}
function basket(b,f,x,y,z,size) {
  b.add('cyl:14:0.67',0xbe7e38,f,x,y+size*.32,z,size,size*.61,size)
  for(let i=0;i<4;i++)ring(b,f,i%2?0xf8be61:0xd9913c,x,y+size*(.1+i*.158),z,size*(1.07+i*.09),size*.05)
  for(let i=0;i<10;i++) {
    const d=i<7?.43:.17
    egg(b,f,i%3===0?0xe9b837:i%3===1?0xadce3b:0xd74f26,x+Math.sin(i*TAU/7)*size*d,y+size*(i<7?.68:.81),z+Math.cos(i*TAU/7)*size*d,size*.32,size*.32,size*.32)
  }
}
export function carried(parent,type) {
  const b=new Batch(),f=new T.Matrix4()
  if(type==='module') {
    box(b,f,0x475976,0,0,0,.312,.179,.174,0,'metal')
    box(b,f,0x99f2ff,0,.017,.089,.209,.044,.014,0,'shine')
    for(const s of [-1,1])box(b,f,0xccdbe7,s*.15,0,0,.049,.196,.181)
  }
  if(type==='basket')basket(b,f,0,-.103,0,.205)
  if(type==='timber') {
    for(let i=0;i<3;i++){
      const y=i===2?.054:-.015,z=i===2?0:(i-.5)*.086
      cyl(b,f,timber,0,y,z,.085,.63,.085,[0,0,Math.PI*.5])
      for(const side of [-1,1])cyl(b,f,logend,.317*side,y,z,.068,.01,.068,[0,0,Math.PI*.5])
    }
  }
  if(type==='cloth'||type==='book'){
    for(let i=0;i<3;i++)box(b,f,[blue,ivory,cloth][i],0,i*.027,0,.29,.03,.18)
  }
  if(type==='pail'){
    cyl(b,f,oak,0,0,0,.22,.226)
    cyl(b,f,0x5090a1,0,.118,0,.198,.009)
    for(const s of [-1,1])ring(b,f,iron,0,.077*s,0,.22,.012)
  }
  if(type==='bowl') {
    b.add('cyl:12:0.79',0xaf5831,f,0,0,0,.176,.13,.176)
    cyl(b,f,honey,0,.067,0,.25,.024)
  }
  if(type==='toy')egg(b,f,0xe7a649,0,0,0,.193,.193,.193)
  const result=b.finish(parent)
  result.position.set(0,.448,.247)
  return result
}
function tentCanvas(parent,r0,r1,y0,y1,col,theta,span) {
  const g=new T.CylinderGeometry(r1,r0,y1-y0,44,1,true,theta,span)
  const m=pbr({color:col,roughness:.97,side:T.DoubleSide})
  const mesh=new T.Mesh(g,m)
  mesh.position.y=(y0+y1)/2
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
}
function hideHome(body,lid,wall,roof,f,style,n) {
  const bands=[0, .31,.42,.58,1.29,2.17,2.32,2.38,3.58,3.72,4.34]
  const gold=0xc07737
  const colors=[0x9a552c,ivory,style,linen,0xeaca92,style,ivory,0xefcd96,gold,0xe3be86]
  const rad=y=>3.47-.755*y
  for(let i=0;i<bands.length-1;i++) {
    const y=bands[i],next=bands[i+1]
    const open=y<2.16?Math.asin(Math.min(.84,.81/rad(y))):0
    const upper=y>1.21
    tentCanvas(upper?lid:body,rad(y),rad(next),y,next,colors[i],Math.PI*.5,Math.PI)
    for(const a of [open,1.5*Math.PI]){
      tentCanvas(lid,rad(y),rad(next),y,next,colors[i],a,Math.PI*.5-open)
    }
  }
  for(let j=0;j<12;j++){
    const a=(j+.5)*TAU/12,fr=sub(f,0,0,0,a)
    branch(roof,fr,timber,[0,0,3.49],[0,5.04,-.3],.112)
    for(let i=0;i<3;i++){
      const y=.91+i*.176
      roof.add('gem',i===1?style:ivory,fr,0,y,rad(y)+.03,.305,.275,.05,[-.646,0,0])
    }
  }
  for(let i=0;i<3;i++)ring(roof,f,rope,0,4.29+i*.097,0,.587-i*.105,.041)
  for(let s of [-1,1]){
    const v=sub(f,s*.85,0,0)
    branch(roof,v,oak,[0,.023,3.39],[0,2.21,1.56],.133)
    branch(roof,v,style,[0,.078,3.39],[s*.32,2.11,1.71],.193)
  }
  for(let i=0;i<18;i++) {
    const a=(i+1)/19*TAU
    egg(wall,f,stone(i),Math.sin(a)*3.37,.113,Math.cos(a)*3.37,.46,.37,.38,.48*a)
  }
}
function cottage(body,lid,b,top,f,style,n,age,tint,floors=1){
  const cool=age>=10,industrial=age===8||age===9
  const plaster=cool?0xd5dfe2:industrial?0xae543c:age===4?0xf6efd8:tint
  const trim=cool?0x586d7b:industrial?0x483c38:timber
  const rf=sub(f,0,(floors-1)*2.59,0)
  for(let level=1;level<floors;level++){
    const floor=sub(f,0,level*2.59,0)
    box(top,floor,plaster,0,1.79,0,6.11,2.62,5.4)
    box(top,floor,trim,0,.55,0,6.33,.18,5.66)
    for(const side of [-1,1]){
      const wall=sub(floor,0,0,0,side===1?0:Math.PI)
      for(let x=-1;x<2;x++){
        box(top,wall,trim,1.8*x,1.85,2.746,1.14,1.42,.23)
        box(top,wall,cool?0x7fccde:0xffc155,1.8*x,1.85,2.878,.92,1.20,.06,0,'windows')
        box(top,wall,trim,1.8*x,1.85,2.91,.065,1.23,.042)
        box(top,wall,trim,1.8*x,1.85,2.91,.94,.071,.042)
        box(top,wall,style,1.8*x,1.14,2.89,1.39,.13,.41)
      }
      for(const s of [-1,1])box(top,wall,trim,s*2.95,1.73,2.66,.19,2.64,.24)
    }
  }
  frontage(b,top,f,style,age)
  box(b,f,plaster,0,1.54,-2.64,6.11,3.08,.19)
  for(const s of [-1,1]){
    box(b,f,plaster,s*2.98,.8,0,.18,1.6,5.31)
    box(top,f,plaster,s*2.98,2.31,0,.18,1.49,5.31)
    box(top,f,plaster,s*1.81,1.53,2.61,2.29,3.06,.21)
    box(top,f,trim,s*.72,1.12,2.79,.164,2.28,.19)
    box(b,f,trim,s*2.9,1.54,-2.48,.21,3.08,.21)
    box(top,f,trim,s*2.95,1.54,2.59,.216,3.08,.248)
    box(top,f,trim,s*1.865,1.64,2.738,1.26,1.37,.18)
    box(top,f,cool?0x7fccde:0xffc155,s*1.865,1.64,2.84,1.061,1.15,.063,0,'windows')
    box(top,f,trim,s*1.865,1.64,2.884,.075,1.23,.042)
    box(top,f,trim,s*1.865,1.64,2.884,1.08,.079,.042)
    box(top,f,trim,s*1.865,.975,2.943,1.467,.137,.415)
    box(top,rf,industrial?0x495561:style,s*1.63,3.94,0,3.98,.29,6.24,[0,0,-s*.5],cool?'metal':'matte')
    for(let j=0;j<7;j++)box(top,rf,cool?0x477086:industrial?0x344454:0x8f4d32,s*1.628,4.06,j*.87-2.63,3.98,.156,.117,[0,0,-s*.5])
  }
  box(top,f,plaster,0,2.699,2.61,1.446,.835,.21)
  box(top,f,trim,0,2.285,2.802,1.75,.17,.193)
  box(top,f,trim,0,3.005,2.686,6.14,.194,.226)
  for(let i=0;i<14;i++)box(top,rf,plaster,0,3.06+i*.127,0,6.14-i*.423,.132,5.35)
  box(top,rf,stone(n),2,4.46,-1.56,.721,2.4,.737)
  box(top,rf,trim,2,5.68,-1.56,.89,.224,.86)
  if(cool) {
    for(let i=0;i<4;i++)box(top,rf,0x344e79,-1.66,4.196,i-1.4,2.978,.099,.895,[0,0,.5],'metal')
    if(age>=12)ring(top,rf,0x9af8ff,0,5.64,0,2.4,.055,[.17,.2,.19],'shine')
  }
}
function room(b,f,age,style,headcount) {
  const modern=age>=9,camp=age===0,metal=modern?0x546775:timber,beige=modern?0xd1ddd9:linen
  const rug=age>=12?0x496d8a:modern?0x547aa7:style
  if(age<=2) {
    cyl(b,f,0xb08253,0,.005,0,6.92,.026)
    cyl(b,f,0xd2ab72,0,.028,0,6.46,.022)
  }else if(age<12)for(let i=0;i<18;i++)box(b,f,modern?0xadb9bc:i%2===0?0xc7985a:0xb98656,0,.019,i*.29-2.46,5.858,.059,.282)
  box(b,f,rug,0,.065,.275,2.61,.037,3.66)
  for(let s of [-1,1]) {
    box(b,f,honey,s*1.215,.091,.275,.05,.018,3.49)
    box(b,f,honey,0,.091,s*1.714+.273,2.432,.017,.06)
    for(let j=0;j<6;j++)box(b,f,ivory,s*1.106,.091,j*.54-1.06,.105,.017,.105,Math.PI/4)
  }
  box(b,f,ivory,0,.095,.38,.843,.013,.843,Math.PI/4)
  box(b,f,style,0,.105,.38,.542,.012,.542,Math.PI/4)
  for(let j=0;j<Math.max(2,headcount);j++){
    const s=j%2===0?-1:1,x=1.825*s,z=j<2?-.07:-1.55
    box(b,f,metal,x,.167,z,1.954,.223,1.07)
    box(b,f,beige,x,.302,z,1.922,.21,1.058)
    box(b,f,j%2===0?0xa6472c:0x32707a,x-.26*s,.422,z,1.44,.141,1.07)
    for(let k of [-1,1])box(b,f,ivory,x-.26*s+k*.586,.503,z,.066,.031,1.049)
    egg(b,f,ivory,x+.591*s,.454,z,.523,.274,.87)
  }
  const back=camp?-1.915:-2.298
  box(b,f,metal,0,.64,back,1.34,.139,.546)
  for(const s of [-1,1])box(b,f,metal,.527*s,.366,back,.12,.637,.41)
  pot(b,f,ceramic,.354,.708,back,.246,true)
  pot(b,f,blue,-.28,.708,back,.283)
  egg(b,f,honey,0,.754,back+.171,.166,.131,.166)
  basket(b,f,camp?-2.17:-1.586,.091,1.243,.473)
  pot(b,f,ceramic,camp?2.23:1.683,.076,.918,.361)
  pot(b,f,blue,camp?1.886:1.426,.097,1.214,.29)
  for(let i=0;i<3;i++){
    const size=.224+.113*(i%2)
    const candleX=(camp?1.88:1.169)+i*.22
    cyl(b,f,0xffe4a2,candleX,size*.5+.05,1.669,.134,size)
    egg(b,f,0xffd376,candleX,size+.122,1.669,.083,.187,.08,0,'shine')
  }
  if(!camp){
    box(b,f,metal,0,1.759,-2.497,1.76,1.17,.11)
    box(b,f,modern?0x6ccdde:0xffd788,0,1.76,-2.42,1.546,.95,.036,0,'windows')
    for(let s of [-1,1])box(b,f,metal,s*.332,1.765,-2.38,.064,.95,.051)
    box(b,f,metal,0,1.745,-2.386,1.6,.05,.045)
    if(age>=12){
      box(b,f,metal,0,1.216,-2.824,1.877,2.377,.638,0,'metal')
      b.add('gem',0x64ffff,f,0,1.185,-2,.377,.588,.366,0,'shine')
      ring(b,f,0x94ffff,0,1.18,-2,.84,.033,[.3,0,.38],'shine')
    }
  }
}
export function homeModel(parent,index,h,age,headcount) {
  const finished=h.finished,n=h.j,rootObj=new T.Group(),lid=new T.Group()
  parent.add(rootObj)
  rootObj.position.set(h.x,0,h.z);rootObj.rotation.y=h.a
  rootObj.add(lid)
  const wall=new Batch(),roof=new Batch(),f=new T.Matrix4(),style=h.roof
  if(h.damage)return {node:rootObj,lid,light:new T.Group(),index,h,headcount}
  if(!age)hideHome(rootObj,lid,wall,roof,f,style,n)
  else if(age<=2)roundhouse(rootObj,lid,wall,roof,f,style,n,age)
  else if(age>=12)habitat(rootObj,lid,wall,roof,f,style,n,age)
  else cottage(rootObj,lid,wall,roof,f,style,n,age,h.wall,h.floors)
  if(!finished){
    roof.bins.clear()
    wall.bins.clear()
    for(const child of lid.children)child.visible=false
    for(const child of rootObj.children)if(child!==lid)child.visible=false
  }
  room(wall,f,age,style,headcount)
  if(finished)interiorDetails(wall,f,age,style)
  wall.finish(rootObj);roof.finish(lid)
  const light=halo(0xffb04e,1.7,.57)
  light.position.set(age===0?2.08:1.406,.56,1.72)
  rootObj.add(light)
  return {node:rootObj,lid,light,index,h,headcount}
}


function ruralPalette(biome) {
  const pal=biome==='autumn'?[0x959435,0xe5c15b,0xc19c46]:biome==='alpine'?[0x40936a,0x9fb749,0x83b67c]:biome==='tidal'?[0x3e9252,0x99d47e,0x6bb682]:biome==='amethyst'?[0x634599,0x9086cc,0xca8fc6]:biome==='rose'?[0x93546e,0xf0a6a2,0xd08790]:biome==='ochre'?[0xb66c37,0xffc167,0xd2913a]:biome==='glacial'?[0x638ea7,0xcbe9e5,0xa0bebd]:biome==='basalt'?[0x756961,0xa39a92,0x756963]:biome==='volcanic'?[0x673e3b,0x95554a,0x6a5149]:[0x5c942e,0xc3c74f,0xb0b342]
  return pal.map(hex=>new T.Color(hex))
}
// Only paths within a few metres can affect the paint or plant placement.
function pathDistances(paths) {
  const cells=new Map()
  for(const [[x,z],[u,v]] of paths){
    const dx=u-x,dz=v-z,path={x,z,dx,dz,inv:1/(dx*dx+dz*dz)}
    for(let i=Math.floor((Math.min(x,u)-3)/6);i<=Math.floor((Math.max(x,u)+3)/6);i++){
      for(let j=Math.floor((Math.min(z,v)-3)/6);j<=Math.floor((Math.max(z,v)+3)/6);j++){
        const key=i+j*32
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(path)
      }
    }
  }
  return (x,z)=>{
    const nearby=cells.get(Math.floor(x/6)+Math.floor(z/6)*32)
    let best=9
    if(nearby)for(const p of nearby){
      const dx=x-p.x,dz=z-p.z,t=clamp((dx*p.dx+dz*p.dz)*p.inv)
      best=Math.min(best,(dx-p.dx*t)**2+(dz-p.dz*t)**2)
    }
    return Math.sqrt(best)
  }
}
export function landscapePaint(weather){
  const mat=pbr({roughness:1,vertexColors:true,transparent:true,alphaTest:.01})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.localWeather=weather
    shader.vertexShader='varying vec2 paintUv;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\npaintUv=position.xz;')
    shader.fragmentShader='uniform vec4 localWeather;varying vec2 paintUv;\nfloat ink(vec2 p){vec3 k=fract(p.xyx*vec3(.1031,.1030,.0973));k+=dot(k,k.yxz+33.3);return fract((k.x+k.y)*k.z);} float stroke2(vec2 p){vec2 a=fract(p),i=floor(p);a=a*a*(3.-2.*a);return mix(mix(ink(i),ink(i+vec2(1,0)),a.x),mix(ink(i+vec2(0,1)),ink(i+vec2(1,1)),a.x),a.y);}\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nfloat q=stroke2(paintUv*7.1);float s=stroke2(paintUv*vec2(15.,39.)+q); diffuseColor.rgb*=.888+.123*q+.081*s+.036*stroke2(paintUv*105.);'+[
      'float cover=smoothstep(.24,.79,localWeather.x+.58*(stroke2(paintUv*.57)-.5)+.12*(s-.5));',
      'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.76,.896,.976)*(.83+.15*s),cover);',
      'diffuseColor.rgb*=1.-.31*localWeather.y;',
      'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.28,.132)*(.54+.58*s),.53*localWeather.z);',
      'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.164,.139,.147),.43*localWeather.w*q);'
    ].join('\n')).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.26,localWeather.y*smoothstep(.41,.64,stroke2(paintUv*.65)));')
  }
  return mat
}
function landscape(parent,k,biome,n,pathDist,age,extent,dry) {
  const radius=Math.min(72.5,extent+5),resolution=Math.min(232,Math.ceil(radius*6))
  const g=new T.PlaneGeometry(2*radius,2*radius,resolution,resolution)
  g.rotateX(-Math.PI*.5)
  const p=g.attributes.position,colors=new Float32Array(p.count*4)
  const pal=ruralPalette(biome),col=new T.Color()
  const scorched=new T.Color(0xbc7936)
  const earth=new T.Color(age>=12?0xbdd6d9:age>=8?0xb29782:0xe1ae6b)
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    const distance=Math.hypot(x,z)
    p.setY(i,-.016)
    const a=n(x*.225,1.61,z*.225),b=n(x*.69,7.232,z*.69),j=n(x*1.76,.52,z*1.76)
    const r=clamp(.45+.64*a+.18*b+.11*j)
    col.copy(pal[0]).lerp(pal[1],r).lerp(pal[2],.18+.21*b)
    const d=Math.min(distance-1.12,pathDist(x,z))
    if(dry)col.lerp(scorched,.67)
    const mask=age>=12?1-smooth(.86,.97,d+.028*j):1-smooth(.47,.92,d+a*.55+b*.22+j*.164)
    col.lerp(earth,.83*mask)
    col.multiplyScalar(.965+.045*a+.073*j+.075*b)
    col.toArray(colors,i*4)
    colors[i*4+3]=1-smooth(radius-5.3,radius-.28,distance+.97*a)
  }
  g.setAttribute('color',new T.BufferAttribute(colors,4))
  const weather=parent.userData.weather={value:new T.Vector4()}
  const mat=landscapePaint(weather)
  const mesh=new T.Mesh(g,mat);mesh.renderOrder=-3;mesh.receiveShadow=true;parent.add(mesh)
}
function fence(b,f,len) {
  for(let j=0;j<=len;j++){
    const x=j*1.55
    cyl(b,f,timber,x,.515,0,.135,1.12)
    cyl(b,f,logend,x,1.08,0,.127,.031)
    for(const y of [.398,.84]){
      ring(b,f,rope,x,y,0,.163,.029)
      if(j<len)box(b,f,oak,x+.772,y,-.054,1.602,.098,.103)
    }
  }
}
// Flowering branches frame the settlement. A single instanced batch keeps
// the little lights, hanging pendants and blossoms inexpensive from above.
export function blossom(b,f,k,biome,dry=false,pendant=true){
  const r=rng(k),trunk=dry?0x66514a:0x6f3c3e
  const tint=dry?[0x805145,0xac7543,0xc89155]:biome==='glacial'||biome==='tidal'?[0x37898c,0x71dace,0xb2f6e4]:
    biome==='amethyst'||biome==='rose'?[0x915aae,0xc58dff,0xf2d2ff]:biome==='autumn'?[0xc2512d,0xff9945,0xffd57b]:
    k%4===0?[0x216856,0x43a575,0x9ecd6a]:[0xaf4771,0xee89a0,0xffc0c2]
  branch(b,f,trunk,[0,-.21,0],[.27,1.99,-.16],.56)
  branch(b,f,trunk,[.27,1.95,-.16],[-.15,3.36,.06],.38)
  for(let j=0;j<6;j++){
    const a=j*2.3997,ct=j===5,mag=ct?.22:1.46+.69*r()
    const x=Math.sin(a)*mag,z=Math.cos(a)*mag,y=ct?5.15:3.23+1.04*r()
    const elbow=[x*.66,ct?4.09:y-.97,z*.66]
    branch(b,f,trunk,[.11,ct?2.22:1.65+.71*r(),-.09],elbow,.22)
    branch(b,f,0x915654,elbow,[x,y,z],.16)
    for(let h=0;h<4;h++){
      const s=h*2.4,rr=h===0?0:.65
      const px=x+Math.cos(s)*rr,py=y+(h===0?.53:0)+r()*.39,pz=z+Math.sin(s)*rr
      b.add('ico:1',tint[h===0?2:h===2?0:1],f,px,py,pz,2.36-r()*.43,1.47+r()*.6,2.25-r()*.42,[.19,s,.096])
      if(!dry)for(let m=0;m<3;m++){
        const th=r()*TAU
        b.add('ico',m===0?0xffefc9:tint[2],f,px+.96*Math.sin(th),py+r()*.43-.19,pz+.92*Math.cos(th),.186,.137,.17,m)
      }
    }
    if(j===0&&pendant){
      const side=sub(f,x,y,z+.34)
      cyl(b,side,0xa67447,0,-.85,0,.024,1.97)
      b.add('gem',0xffd56e,side,0,-1.97,0,.341,.631,.341,0,'shine')
      b.add('torus:20:0.025',0xe9a755,side,0,-1.97,0,.66,.66,.66,[Math.PI/2,0,0],'metal')
      egg(b,side,0xfce8ae,0,-2.46,0,.105,.105,.105,0,'shine')
    }
  }
  for(let n=0;n<5;n++){
    const a=n*TAU/5
    branch(b,f,trunk,[0,.61,0],[Math.sin(a)*.78,.004,Math.cos(a)*.78],.24)
  }
}
export function garden(parent,k,biome,plan,age,blight) {
  const scenery=new T.Group();parent.add(scenery)
  const n=noise3(k),r=rng(hash(k,8343)),b=new Batch()
  const paths=[[[0,0],[-4.44,2]],[[0,0],[4.54,1.65]],[[.36,.6],[4.74,6.65]],[[-.6,1],[-4.95,5.57]],[[0,0],[0,-3.84]]]
  for(const h of plan.plots)if(h.ward===undefined){
    const ratio=h.radius<20?0:22.15/h.radius
    paths.push([[h.x*ratio,h.z*ratio],[h.x,h.z]])
  }
  if(plan.landmark)paths.push([[0,-3.84],[0,-9.8]])
  if(plan.built>6)for(let i=0;i<24;i++){
    const pt=j=>[Math.sin(j*TAU/24)*22.15,Math.cos(j*TAU/24)*22.15]
    paths.push([pt(i),pt(i+1)])
  }
  const pathDist=pathDistances(paths)
  landscape(scenery,k,biome,n,pathDist,age,Math.max(19,plan.extent),blight)
  if(!['basalt','volcanic'].includes(biome)){
    const treeSeed=hash(k,315)
    for(let i=0;i<10;i++){
      const a=-.16+i*TAU/10,d=i%2===0?18.31:25.41
      const x=d*Math.sin(a),z=-d*Math.cos(a),j=hash(treeSeed,i)
      if(plan.obstacles.some(h=>Math.hypot(h.x-x,h.z-z)<5.36)||pathDist(x,z)<1.18)continue
      blossom(b,sub(root,x,-.14,z,a,.99+rand(j)*.57),j,biome,blight,age>=1)
    }
  }
  for(let i=0;i<1740;i++) {
    const x=(r()-.5)*38,z=(r()-.5)*35
    const outside=Math.hypot(x,z)>11
    const path=pathDist(x,z)
    if(Math.hypot(x,z)<1.89||plan.obstacles.some(h=>Math.hypot(x-h.x,z-h.z)<4.35))continue
    const y=0
    if(age>=12&&(path<1.04||Math.hypot(x,z)<2.25))continue
    if(path<.79) {
      if(r()<.31)egg(b,root,0xc39258,x,y+.007,z,.07+r()*.17,.037,.069+r()*.07,r()*TAU)
      continue
    }
    const a=r()*TAU
    const f=sub(root,x,y,z,a,(.64+r()*.761)*(outside?1.72:1))
    if(i%6===0||biome==='basalt'||biome==='volcanic'){
      const size=.06+r()**3*(outside?1:.36)
      b.add('rock',stone(i),f,0,size*.164,0,size,size*.745,size*.862,a)
    }else if(i%7===2) {
      const high=.234+r()*.19
      cyl(b,f,0x327140,0,high*.45,0,.014,high)
      for(let j=0;j<5;j++) {
        const petal=sub(f,0,high,0,TAU*j/5)
        b.add('ico',pick([0xfff1c1,0xf59922,0xffda42,0xd798f2,0xfff4d4,0xff8171],i),petal,0,0,.059,.092,.055,.139,[-.62,0,0],i%4===0?'shine':'matte')
      }
      b.add('ico',0xffce5a,f,0,high,0,.087,.109,.083,0,'shine')
    }else {
      const col=pick(greens,i)
      for(let j=-1;j<=1;j++)b.add('cone:4',col,f,j*.034,.094,0,.089,.167+r()*.21,.062,[.07,j*.61,-j*.481])
    }
  }
  if(age<12){
    fence(b,sub(root,-7.27,0,6.81,-.03),2)

  }
  b.finish(scenery)
  return scenery
}

export function plaza(parent,k,age,blight) {
  if(age>=12)return spacePlaza(parent,k,age,blight)
  const b=new Batch(),r=rng(hash(k,90))
  const shrub=sub(root,-4.58,0,2.2,.113)
  for(let j=0;j<17;j++){
    const x=r()*1.56-.78,z=r()*1.22-.61,y=.26+.67*r()
    b.add('ico:1',pick(greens,j),shrub,x,y,z,.92,.88,.93,r()*TAU)
    if(!blight)for(let i=0;i<3;i++)egg(b,shrub,i%2?0xbf2a32:0xe75531,x+.36,y+.12*r(),z+.18-i*.13,.112,.131,.122)
  }
  basket(b,root,-3.56,0,2.98,.462)
  if(age>=8)workshop(b,age)
  else {
  const wood=sub(root,4.36,0,1.89,-.46)
  cyl(b,wood,timber,0,.429,0,1.22,.87)
  cyl(b,wood,logend,0,.866,0,1.085,.023)
  ring(b,wood,0xbf8852,0,.887,0,.75,.012)
  ring(b,wood,0xb68555,0,.887,0,.42,.011)
  for(let i=0;i<3;i++){
    box(b,wood,oak,0,.92+.09*i,.07,1.22,.074,.246,(i-.5)*.258)
  }
  for(let i=0;i<6;i++){
    const v=sub(wood,.923+(i%3)*.316,.148+(i>2?.282:0),.04,r()*.143)
    cyl(b,v,timber,0,0,0,.303,1.844,.303,[Math.PI*.5,0,0])
    for(const s of [1,-1])cyl(b,v,logend,0,0,.922*s,.263,.023,.263,[Math.PI*.5,0,0])
  }
  }
  const well=sub(root,4.42,0,6.83,.55)
  for(let j=0;j<3;j++)for(let i=0;i<12;i++){
    const a=(i+.5*j)*TAU/12
    const frame=sub(well,0,0,0,a)
    box(b,frame,stone(i+j),0,.144+.265*j,.91,.46,.26,.25)
  }
  cyl(b,well,0x2b96ac,0,.498,0,1.66,.045)
  for(const s of [-1,1]){
    box(b,well,timber,s*.91,1.366,0,.138,2.74,.164)
    box(b,well,0xb85d36,s*.7,2.74,0,1.633,.132,1.948,[0,0,-s*.49])
  }
  cyl(b,well,oak,0,1.929,0,.172,2.46,.172,[0,0,Math.PI*.5])
  cyl(b,well,rope,0,1.543,0,.023,.78)
  cyl(b,well,timber,0,1.11,0,.437,.509)
  for(let j=0;j<4;j++){
    const frame=sub(root,-5.76+j*.571,0,5.16,.058)
    box(b,frame,0x8d542b,0,.032,0,.53,.088,2.58)
    for(let i=0;i<17;i++){
      const plant=sub(frame,.179*Math.cos(i*2.54),0,i*.14-1.19,TAU*r(),.75+.63*r())
      b.add('cyl:5',blight?0x88472d:0x82962c,plant,0,.238,0,.033,.444,.033)
      for(let s of [-1,1])b.add('ico',blight?0x805028:j%2===0?0x7ea132:0xf5bd32,plant,s*.079,.279,0,.137,.347,.114,[0,0,s*.54])
      b.add('ico',blight?0xa07c39:0xf0c342,plant,0,.505,0,.136,.29,.153)
    }
  }
  if(age>=8)return b.finish(parent)
  const loom=sub(root,.16,0,-3.93,.043)
  for(const s of [-1,1]){
    cyl(b,loom,timber,s*.633,.821,0,.132,1.68)
    box(b,loom,oak,0,.891+s*.619,0,1.49,.145,.132)
  }
  for(let j=0;j<11;j++){
    box(b,loom,age>=12?0x7cedfc:j%4===1?cloth:j%4===2?honey:ivory,0,.325+.1*j,0,1.152,.104,.04,0,age>=12?'shine':'matte')
  }
  for(let j=0;j<13;j++)cyl(b,loom,linen,-.545+j*.089,.89,.037,.017,1.173)
  const pole=sub(root,1.77,0,-.774,-.33)
  cyl(b,pole,timber,0,1.384,0,.078,2.824)
  egg(b,pole,honey,0,2.843,0,.14,.191,.137)
  box(b,pole,0xc45622,.672,2.304,0,1.28,.819,.041)
  box(b,pole,0xffbb42,.182,2.304,.039,.085,.816,.015)
  box(b,pole,ivory,.701,2.307,.04,.349,.352,.025,[0,0,Math.PI/4])
  box(b,pole,honey,.699,2.306,.063,.188,.185,.021,[0,0,Math.PI/4])
  pot(b,root,ceramic,2,.018,-.54,.43)
  const stand=sub(root,-.413,0,-1.37,.21)
  for(let i=0;i<3;i++) {
    const y=.132+(i===2?.164:0),z=i===0?.105:i===1?-.105:0
    cyl(b,stand,timber,0,y,z,.196,1.442,.196,[0,0,Math.PI*.5])
    cyl(b,stand,logend,.723,y,z,.158,.017,.158,[0,0,Math.PI*.5])
  }
  for(let j=0;j<11;j++) {
    const a=j*TAU/11
    b.add('ico:1',stone(j),root,Math.sin(a)*.673,.142,Math.cos(a)*.673,.445,.36,.383,a)
  }
  for(let j=0;j<4;j++){
    cyl(b,root,0x5b2e18,0,.238+j*.049,0,.162,1.21,.16,[Math.PI*.5,j*1.033,.13])
  }
  return b.finish(parent)
}
export function firepit(parent,enabled,ruin=false){
  const g=new T.Group();parent.add(g)
  const flames=[],sparks=[],smoke=[]
  const glowA=halo(0xff7621,3.7,.66)
  g.add(glowA);glowA.position.y=.596
  const light=new T.PointLight(0xff951f,5.4,4.89,1.43)
  light.position.set(0,.96,0);g.add(light)
  for(let i=0;i<7;i++) {
    const mat=glow(i===0?0xfff6b1:i%2?0xff6625:0xffc23c)
    const mesh=new T.Mesh(shape('ico:1'),mat)
    g.add(mesh)
    flames.push(mesh)
  }
  for(let i=0;i<23;i++){
    const particle=new T.Mesh(shape('ico'),glow(0xffca4c))
    g.add(particle);sparks.push(particle)
  }
  for(let i=0;i<12;i++){
    const obj=new T.Mesh(shape('ico:1'),glow(ruin?0x67534a:0xfff2d9,.135))
    g.add(obj);smoke.push(obj)
  }
  g.visible=enabled||ruin
  return {group:g,animate(time) {
    const heat=.5+.5*Math.sin(time*18.26)*Math.cos(time*6.33)
    light.intensity=ruin?0:3.85+heat*1.58
    glowA.material.opacity=ruin?0:.55+.22*heat
    for(let i=0;i<7;i++){
      const f=flames[i],a=i*2.4,phase=(i/7+time*1.54)%1
      const sz=1-phase
      f.visible=!ruin
      f.position.set(Math.sin(a)*sz*.33,.32+phase*.87,Math.cos(a)*sz*.317)
      f.scale.set(.55*sz,.85*sz+.176*heat,.55*sz)
      f.rotation.z=Math.sin(time*6+a)*.48
    }
    for(let i=0;i<sparks.length;i++){
      const q=(i/sparks.length+time*.61)%1,sz=.033*(1-q)
      sparks[i].position.set(Math.sin(i*2.4+q)*(.16+q*.31),.514+q*1.47,Math.cos(i*2.4+q*1.1)*.348)
      sparks[i].scale.set(sz,sz*2,sz)
      sparks[i].visible=!ruin
    }
    for(let i=0;i<smoke.length;i++){
      const q=(i/smoke.length+time*.231)%1
      smoke[i].position.set(.146*Math.sin(i+time*.85)+1.44*q*q,1.08+q*4.28,.135*Math.cos(i+time*.82))
      smoke[i].scale.setScalar(.32+q*.9)
      smoke[i].material.opacity=Math.sin(q*Math.PI)*(ruin?.38:.075)
    }
  }}
}


// A segmented glazed shell stays open at the threshold, and the near wall
// retracts with the roof when the player follows someone indoors.
function habitat(body,lid,b,top,f,style,n,age) {
  const accent=age>=16?0xfed586:age>=14?0xa9f4dc:0x8eeaff
  const shell=0xdde6e8, hull=0x425a74,glass=age>=16?0x685e92:0x336d86
  const stripe=new T.Color(style).lerp(new T.Color(0xccf2f3),.45)
  const panels=[
    [0,.25,3.4,3.4,hull],[.25,.33,3.42,3.42,accent],
    [.33,.85,3.38,3.36,shell],[.85,.96,3.36,3.27,stripe],
    [.96,2.38,3.26,3.11,glass],[2.38,2.47,3.11,3.24,hull],
    [2.47,2.56,3.25,3.25,accent],[2.56,2.82,3.24,3.41,shell],
    [2.82,3.02,3.45,3.45,hull],[3.02,3.21,3.5,3.38,shell],
    [3.21,3.55,3.38,2.95,shell],[3.55,3.72,2.95,2.63,stripe],
    [3.72,3.83,2.63,2.31,shell],[3.83,3.93,2.31,2.06,hull]
  ]
  for(const [lo,hi,r0,r1,col] of panels) {
    const edge=lo<2.38?.245:0
    for(const [node,theta,span] of [[lo<2.5?body:lid,Math.PI*.5,Math.PI],[lid,edge,Math.PI*.5-edge],[lid,Math.PI*1.5,Math.PI*.5-edge]]){
      const g=new T.CylinderGeometry(r1,r0,hi-lo,Math.ceil(12*span),1,true,theta,span)
      const glassy=col===glass
      const mesh=new T.Mesh(g,pbr({color:col,side:T.DoubleSide,roughness:glassy?.21:.52,metalness:glassy?.47:.21,emissive:col===accent?accent:glassy?0x154364:0,emissiveIntensity:col===accent?1:.49}))
      mesh.position.y=(lo+hi)*.5
      mesh.castShadow=mesh.receiveShadow=true;node.add(mesh)
    }
  }
  cyl(top,f,0x4f82a2,0,3.92,0,4.37,.082,4.37,0,'metal')
  egg(top,f,glass,0,3.942,0,4.05,1.23,4.05,0,'metal')
  for(const s of [-1,1]) {
    box(top,f,hull,s*.805,1.23,3.19,.16,2.53,.33)
    box(top,f,accent,s*.812,1.3,3.369,.049,2.21,.03,0,'shine')
  }
  box(top,f,shell,0,2.5,3.29,2.04,.165,.935,0,'metal')
  box(top,f,accent,0,2.567,3.731,1.93,.069,.061,0,'shine')
  for(let i=0;i<16;i++){
    const angle=TAU*(i+.5)/16
    const v=sub(f,0,0,0,angle)
    if(i>0&&i!==15) {
      box(i>=4&&i<12?b:top,v,shell,0,1.642,3.189,.108,1.667,.17,[-.094,0,0],'metal')
      if(i%3===0)box(i>=4&&i<12?b:top,v,accent,0,1.59,3.272,.065,.987,.069,[-.094,0,0],'shine')
    }
    box(top,v,hull,0,3.56,2.777,.138,.13,1.758,[.48,0,0],'metal')
  }
  for(let i=0;i<5;i++) {
    const v=sub(f,-1.771+i*.312,0,-1.437,.19)
    box(top,v,0x38507b,.106,4.273,0,.302,.106,1.927,[.47,0,0],'metal')
  }
  ring(top,f,accent,0,4.423,0,2.942,.048,[.02,0,.05],'shine')
  if(age>=14){
    ring(top,f,age>=16?0xc8abff:accent,0,4.925,0,4.8,.084,[-.12,.12,.15],'shine')
    b.add('disk:32',0x4e7187,f,0,.018,0,6.86,.04,6.86)
    top.add('gem',accent,f,0,5.23,0,.358,1.02,.358,0,'shine')
  }
}
function interiorDetails(b,f,age,style) {
  const space=age>=12,industry=age>=8,modern=age>=10
  const frame=space?0x374f69:industry?0x46545b:0x724630
  const shelf=space?0xd4e2e8:modern?0x91a5b5:oak
  const pigment=space?0x9fefff:0xffcf66
  if(space){
    cyl(b,f,frame,0,.028,0,6.56,.052)
    ring(b,f,0x91f2ff,0,.085,0,5.87,.041,0,'shine')
    ring(b,f,0x557d9f,0,.086,0,5.68,.069,0,'metal')
  }
  if(age===0) {
    for(let j=0;j<3;j++){
      const em=sub(f,-.97-j*.44,0,-2.42+j*.29,.6)
      pot(b,em,j===0?blue:ceramic,0,.064,0,.311+.115*(j%2),j===1)
    }
    const sling=sub(f,2.098,0,1.881,.742)
    box(b,sling,timber,0,.29,0,.64,.43,.486)
    for(let i=0;i<3;i++)box(b,sling,[style,ivory,style][i],0,.547+i*.075,0,.645,.072,.501)
    return
  }
  for(const s of [-1,1]){
    const v=sub(f,s*2.386,0,1.267,-s*(space?1.124:1.54))
    box(b,v,frame,0,.77,-.152,1.23,1.45,.121)
    for(let j=0;j<4;j++)box(b,v,shelf,0,.15+.46*j,0,1.275,.087,.416)
    for(let i=0;i<2;i++)box(b,v,frame,(i-.5)*1.179,.855,.03,.096,1.46,.39)
    for(let j=0;j<3;j++)for(let i=0;i<7;i++){
      const x=-.451+i*.149,tall=.204+rand(j,s,i)*.155
      if(space){
        box(b,v,frame,x,.39+j*.46,.025,.129,.334,.269,0,'metal')
        box(b,v,(i+j)%3?pigment:0x60b6ed,x,.391+j*.46,.161,.065,tall*.73,.024,0,'shine')
      }else if(j<2||s>0) {
        const color=pick([0x387874,0xa04628,0x626b4f,0xc89651,0x3e5269,style],hash(j,i,s))
        box(b,v,color,x,.201+.46*j+tall*.5,.018,.126,tall,.248)
        box(b,v,linen,x,.267+.46*j,.146,.109,.022,.017)
      }else if(i===2||i===5)pot(b,v,i===2?ceramic:blue,x,1.11,0,.232)
    }
    pot(b,v,space?0xf5f1df:blue,.22,1.579,0,.337,true)
    if(age>=4&&!space){
      const t=sub(f,s*1.914,0,-2.48)
      box(b,t,frame,0,1.817,0,1.292,1.07,.091)
      box(b,t,0xdcb27a,0,1.817,.056,1.16,.947,.02)
      for(let k=0;k<5;k++) {
        const col=[0x49707c,0x667743,0x458482,0x468370,0x9f663e][k]
        b.add('ico',col,t,-.33+k*.165,1.803+.098*Math.sin(k+s),.071,.342,.57-.06*k,.029,.04)
      }
      egg(b,t,0xffe198,.318,2.073,.071,.17,.17,.025)
    }
  }
}


function lab(b,f,baseColor,accent,kind) {
  const trim=0x41627e
  cyl(b,f,trim,0,.173,0,1.64,.348,1.64,0,'metal')
  cyl(b,f,baseColor,0,.544,0,1.431,.479)
  cyl(b,f,trim,0,.784,0,1.63,.123)
  ring(b,f,accent,0,.784,0,1.637,.055,0,'shine')
  for(let i=0;i<6;i++){
    const v=sub(f,0,0,0,i*TAU/6)
    box(b,v,trim,0,.561,.706,.149,.435,.123,0,'metal')
  }
  if(kind===0) {
    cyl(b,f,0x7effff,0,.879,0,1.26,.046,1.26,0,'shine')
    cyl(b,f,0x40596b,0,.926,0,.938,.085,.938,0,'metal')
    b.add('ico:1',0x8cb2c3,f,0,1.202,0,.69,.553,.648,0,'metal')
    box(b,f,0x253f56,0,1.207,.287,.386,.202,.145)
    for(const s of [-1,1]){
      egg(b,f,0x87edfd,s*.101,1.218,.369,.062,.079,.03,0,'shine')
      box(b,f,0x49637b,s*.372,1.17,0,.38,.06,.169,0,'metal')
      ring(b,f,accent,s*.49,1.192,0,.333,.061,0,'shine')
    }
  }else if(kind===1){
    cyl(b,f,0x47d6e7,0,.846,0,1.26,.048,1.26,0,'water')
    for(let s of [-1,1]){
      box(b,f,baseColor,s*.718,1.444,0,.194,1.51,.23,0,'metal')
      box(b,f,accent,s*.711,1.537,.118,.084,.936,.041,0,'shine')
    }
    box(b,f,trim,0,2.124,0,1.689,.186,.412)
    cyl(b,f,trim,0,1.977,0,.398,.243)
    for(let s of [-1,0,1])cyl(b,f,0x8dfcfe,s*.116,1.349,0,.028,1.039,.028,0,'shine')
  }else{
    box(b,f,trim,0,1.296,0,1.804,1.271,.213,0,'metal')
    box(b,f,0x14344f,0,1.317,.119,1.675,1.114,.058)
    for(let j=0;j<3;j++) {
      const a=TAU*j/3
      ring(b,f,accent,-.309,1.329,.207,.62,.027,[Math.PI*.5,a*.19,0],'shine')
    }
    for(let i=0;i<6;i++){
      const size=.226+rand(i,219)*.395
      box(b,f,i%2?accent:0x4d8fa7,.15+size*.5,.956+.147*i,.186,size,.045,.037,0,'shine')
    }
    for(let j=0;j<5;j++)box(b,f,j%2?accent:0x4477bc,-.442+j*.214,.91,.344,.143,.062,.118,0,'shine')
  }
}
function spacePlaza(parent,k,age,blight) {
  const r=rng(k),b=new Batch(),accent=age>=16?0xffce72:0x78f4ff
  const stone=0x526e86,marble=0xe4eade,steel=0x617b8a
  const sequence=age>=14?[0x7eeeb9,0x86dfff,0xc69cff]:[0x72f7fc,0xa9efff,0x82f1c0]
  for(const [i,x,z,yaw] of [[0,4.46,1.85,-1.82],[1,4.38,6.67,-2.61],[2,.16,-4.01,-.092]]){
    lab(b,sub(root,x,0,z,yaw),marble,sequence[i],i)
  }
  for(const [x,z,a] of [[-4.5,2.19,.13],[-4.58,5.26,-.163]]){
    const v=sub(root,x,0,z,a)
    box(b,v,steel,0,.185,0,1.661,.415,2.315,0,'metal')
    box(b,v,marble,0,.438,0,1.711,.247,2.397)
    box(b,v,0x1c7789,0,.557,0,1.539,.063,2.196,0,'water')
    for(const s of [-1,1]){
      box(b,v,accent,s*.849,.292,0,.049,.058,2.236,0,'shine')
      box(b,v,accent,0,.292,s*1.159,1.704,.061,.056,0,'shine')
    }
    for(let j=0;j<14;j++) {
      const q=sub(v,j%2===0?-.356:.356,.56,(j>>1)*.315-.914,r()*TAU)
      const top=blight?.144:.334+r()*.174
      for(let i=0;i<6;i++){
        const l=sub(q,0,0,0,i*TAU/6,.68+r()*.28)
        b.add('ico:1',blight?0x9a734b:pick([0x2c9983,0x4bae62,0x6bc654,0x91bb41],i),l,0,top*.386,.144,.222,top,.153,[.854,0,0])
      }
      if(!blight)egg(b,q,x===-4.5?0xff8e47:0x84e6bd,0,top*.914,0,.203,.22,.203)
    }
  }
  for(let i=0;i<3;i++){
    const radii=[1.75,1.58,1.204]
    cyl(b,root,[stone,marble,steel][i],0,.082+i*.144,0,radii[i],.156)
    ring(b,root,accent,0,.127+i*.143,0,radii[i],.033,0,'shine')
  }
  cyl(b,root,0xb8fcff,0,.416,0,.954,.024,.954,0,'shine')
  for(let j=0;j<18;j++){
    const v=sub(root,0,0,0,TAU*j/18)
    box(b,v,j%3?steel:marble,0,.004,1.328,.448,.022,.783)
    box(b,v,accent,0,.017,1.574,.189,.013,.046,0,'shine')
  }
  return b.finish(parent)
}
export function orrery(parent,k,age) {
  const g=new T.Group()
  parent.add(g)
  const planet=new T.Group()
  g.add(planet)
  const core=new T.Mesh(new T.SphereGeometry(.529,32,24),pbr({color:0x248ed5,roughness:.36,metalness:.15,emissive:0x033763}))
  planet.add(core)
  const noise=noise3(k),land=new Batch()
  for(let i=0;i<489;i++){
    const y=(i+.5)*2/489-1
    const a=i*2.3999,r=Math.sqrt(1-y*y)
    const x=Math.sin(a)*r,z=Math.cos(a)*r
    if(noise(x*2,y*2,z*2)<.096)continue
    land.add('ico:1',age>=16?0xffc075:0x77f2c3,root,x*.495,y*.495,z*.495,.143,.143,.143,0,'shine')
  }
  land.finish(planet)
  const haloA=halo(0x54dfff,3.36,.338)
  g.add(haloA)
  const orbiters=[]
  for(let i=0;i<(age>15?4:2);i++){
    const sub=new T.Group()
    sub.rotation.z=.442+i*1.403
    g.add(sub)
    const ring=new T.Mesh(new T.TorusGeometry(.743+i*.106,.009,5,63),glow(i%2?0x7feeff:0xffda8e))
    ring.rotation.x=1.571
    sub.add(ring)
    const moon=new T.Mesh(shape('sphere:12'),glow(i%2?0xffd999:0xa3fffa))
    moon.scale.setScalar(.107)
    sub.add(moon)
    orbiters.push(moon)
  }
  const light=new T.PointLight(0x86eaff,3.36,5.42,1.7)
  g.add(light)
  return {group:g,animate(time){
    g.position.y=1.34+Math.sin(time*1.71)*.05
    planet.rotation.y=.295*time
    planet.rotation.z=-.32
    orbiters.forEach((moon,i)=>{
      const a=(.57+i*.315)*time+2.66*i,r=.743+i*.106
      moon.position.set(Math.cos(a)*r,0,Math.sin(a)*r)
    })
  }}
}


function roundhouse(body,lid,b,top,f,style,n,age) {
  const wall=age===1?0xdfa862:0xeecca2,dark=age===1?0x9b5a33:0xab5437
  const roof=age===1?0xedb656:style
  for(const [y0,y1,color] of [[0,.37,dark],[.37,.52,style],[.52,2.17,wall],[2.17,2.34,dark],[2.34,2.51,wall]]){
    tentCanvas(body,3.21,3.21,y0,y1,color,Math.PI*.5,Math.PI)
    for(const a of [.271,Math.PI*1.5])tentCanvas(lid,3.21,3.21,y0,y1,color,a,Math.PI*.5-.271)
  }
  for(let i=0;i<12;i++){
    const v=sub(f,0,0,0,(i+.5)*TAU/12)
    cyl(top,v,timber,0,1.319,3.19,.137,2.638)
    if(age===2){
      top.add('gem',style,v,0,1.677,3.212,.542,.51,.051)
      top.add('gem',ivory,v,0,1.677,3.241,.238,.221,.038)
    }
  }
  for(let i=0;i<7;i++){
    const radius=3.652-i*.464
    tentCanvas(lid,radius,radius-.527,2.45+i*.265,2.78+i*.265,i%2?roof:new T.Color(roof).multiplyScalar(.835),0,TAU)
  }
  cyl(top,f,oak,0,4.297,0,.788,.481)
  ring(top,f,rope,0,4.422,0,.809,.062)
  box(top,f,timber,0,2.326,3.232,2.028,.205,.416)
  for(const s of [-1,1]) {
    box(top,f,timber,s*.84,1.137,3.106,.193,2.337,.28)
    pot(top,f,s>0?blue:ceramic,s*1.295,.026,3.116,.492,s>0)
  }
}
function frontage(b,top,f,style,age) {
  const classic=age===4,industrial=age===8||age===9
  const plaster=0xf4dabe
  if(classic) {
    for(let i=0;i<4;i++){
      const x=(i<2?-1:1)*(i%2?1.107:2.848)
      cyl(top,f,plaster,x,1.491,3.049,.269,2.978)
      for(let k=0;k<3;k++){
        const s=.48-k*.096
        cyl(top,f,plaster,x,.088+k*.118,3.05,s,.147)
        cyl(top,f,k===1?honey:plaster,x,2.861-k*.131,3.05,s,.124)
      }
    }
    box(top,f,plaster,0,3.074,3.017,6.151,.378,.688)
    box(top,f,0x996443,0,3.029,3.39,6.167,.137,.063)
    for(let i=0;i<13;i++)box(top,f,ivory,(i-6)*.464,3.149,3.397,.248,.167,.073)
    box(top,f,style,0,3.826,2.836,.627,.628,.066,[0,0,.785])
    egg(top,f,honey,0,3.823,2.892,.427,.426,.123)
  }else if(age>=3&&age<=7){
    for(let s of [-1,1]){
      box(top,f,timber,s*1.346,3.87,2.719,3.166,.148,.14,[0,0,-s*.51])
      box(top,f,timber,s*.671,3.49,2.707,.124,1.008,.128)
      box(top,f,timber,1.863*s,.495,2.781,2.094,.113,.151)
      box(top,f,oak,1.864*s,.991,3.016,1.261,.197,.266)
      for(let j=0;j<6;j++){
        const x=1.864*s-.481+j*.196
        egg(top,f,pick(greens,j),x,1.108,3.061,.287,.271,.238)
        egg(top,f,[0xffcf4e,0xff6f65,0xfff2db][j%3],x,1.219,3.096,.142,.177,.151)
      }
      for(let j of [-1,1]){
        const x=1.864*s+j*.839
        box(top,f,style,x,1.639,2.798,.365,1.161,.147)
        for(let q of [-1,1])box(top,f,timber,x,1.618+q*.39,2.881,.361,.067,.061)
      }
      if(age>=5){
        box(top,f,style,s*.888,2.402,2.922,.253,.699,.079)
        box(top,f,ivory,s*.888,2.356,2.964,.126,.125,.028,[0,0,.785])
      }
    }
    box(top,f,timber,0,3.853,2.712,.157,1.695,.142)
    cyl(top,f,0x614026,0,2.766,2.917,.325,.471)
    cyl(top,f,0xffdc86,0,2.746,2.918,.34,.305,.34,0,'windows')
    if(age>=6){
      for(let j=0;j<9;j++)box(top,f,j%2?ivory:style,(j-4)*.311,2.667,3.18,.316,.162,.975,[.247,0,0])
    }
  }else if(industrial){
    for(const s of [-1,1]) {
      for(let i=0;i<9;i++){
        box(top,f,i%2?0xb36844:0xcc8863,s*2.828,.178+i*.329,2.756,i%2?.36:.52,.238,.131)
        box(top,f,0x574943,s*1.911,.199+i*.333,2.714,1.836,.018,.058)
      }
      box(top,f,0xb1aba0,s*1.872,2.341,2.908,1.496,.178,.328)
      for(const x of [-.264,.264])box(top,f,0x40505d,s*1.866+x,1.626,2.89,.043,1.157,.054)
    }
    box(top,f,0x545866,0,2.492,3.03,2.144,.174,.932,[.191,0,0],'metal')
    box(top,f,0x775232,0,3.678,2.741,1.219,1.116,.094)
    box(top,f,0xffc171,0,3.676,2.815,1.036,.919,.082,0,'windows')
    for(const x of [-.346,0,.346])box(top,f,iron,x,3.667,2.906,.041,.998,.051)
    box(top,f,iron,0,3.667,2.906,1.128,.067,.057)
    for(let j=0;j<2;j++){
      const x=1.644+j*.673
      cyl(top,f,0x8c5242,x,5.741,-1.531,.415,1.296)
      for(let k=0;k<3;k++)cyl(top,f,0xcfc8bf,x,5.547+k*.314,-1.531,.441,.126)
      cyl(top,f,iron,x,6.423,-1.531,.528,.126)
    }
  }else{
    box(top,f,0x4b667e,0,2.491,3.21,2.308,.184,1.188,0,'metal')
    box(top,f,0xbfe6ff,0,2.441,3.815,2.233,.061,.054,0,'shine')
    for(const s of [-1,1]){
      box(top,f,0xafcbc5,s*2.179,.329,3.05,1.239,.629,.567)
      for(let j=0;j<4;j++)egg(top,f,pick(greens,j),s*2.179-.446+.29*j,.721,3.049,.392,.528,.393)
    }
    cyl(top,f,iron,1.666,5.463,-.69,.076,1.489)
    top.add('cyl:24:0.231',0xe3ebf4,f,1.666,6.137,-.69,1.17,.279,1.17,[.41,-.28,0],'metal')
  }
}


function workshop(b,age) {
  const metal=0x364255,copper=0xa86939,modern=age>=10
  const v=sub(root,4.464,0,1.858,-1.863)
  box(b,v,metal,0,.474,0,1.798,.876,.967,0,'metal')
  box(b,v,modern?0xa9bfc6:oak,0,.965,0,1.894,.121,1.096)
  if(modern){
    box(b,v,0x333941,0,1.438,-.116,1.269,.857,.176)
    box(b,v,0x65c3d2,0,1.439,-.013,1.11,.721,.071,0,'windows')
    for(let i=0;i<6;i++)box(b,v,i%2?0xffeda7:0xa3f6ff,-.132,1.199+.092*i,.037,.693,.041,.016,0,'shine')
    box(b,v,0x253143,0,1.041,.343,.885,.047,.26)
  }else{
    for(const s of [-1,1]){
      box(b,v,copper,s*.72,1.511,-.067,.124,1.016,.197)
      cyl(b,v,metal,s*.716,2.063,-.063,.221,.24,.221,0,'metal')
    }
    box(b,v,metal,0,2.185,-.062,1.689,.197,.299)
    cyl(b,v,0x7f949b,0,1.693,-.063,.277,.823)
    cyl(b,v,metal,0,1.294,-.063,.663,.162,.663,0,'metal')
    box(b,v,copper,0,1.092,-.061,.434,.149,.519)
    for(let i=0;i<4;i++){
      const q=sub(v,1.206,.306,(i-1)*.248,.026*i)
      cyl(b,q,metal,0,0,0,.245,1.49,.245,[Math.PI*.5,0,0],'metal')
    }
  }
  const desk=sub(root,.12,0,-3.948,.025)
  box(b,desk,metal,0,.46,0,1.584,.94,.873)
  box(b,desk,modern?0xd0e1ef:timber,0,.946,0,1.664,.12,.94)
  if(modern) {
    box(b,desk,metal,0,1.455,-.197,1.472,1.025,.148)
    box(b,desk,0x317894,0,1.494,-.1,1.363,.884,.047)
    for(let i=0;i<9;i++)box(b,desk,i%3===1?0xbfffc7:0x87ddff,-.518+.127*i,1.532+.159*Math.sin(i),-.069,.106,.052,.033,0,'shine')
    box(b,desk,metal,0,1.027,.245,.951,.083,.288)
  }else{
    cyl(b,desk,iron,0,1.492,-.173,.674,1.624,.674,[0,0,Math.PI/2],'metal')
    box(b,desk,ivory,0,1.126,.276,1.183,.055,.438,[.32,0,0])
    for(let i=0;i<9;i++)box(b,desk,iron,(i-4)*.134,1.195,.154,.027,.13,.086,0,'metal')
  }
  for(let j=0;j<5;j++){
    const a=j*1.937
    const x=[-6.57,6.914,-7.455,7.616,.125][j],z=[-.82,-1.107,6.086,6.206,-8.626][j]
    const q=sub(root,x,0,z,a)
    cyl(b,q,metal,0,.233,0,.376,.49)
    cyl(b,q,metal,0,1.677,0,.126,3.271)
    for(let s of [2.918,3.761])cyl(b,q,copper,0,s,0,.571,.098)
    cyl(b,q,age>=9?0xffffbd:0xffbc59,0,3.325,0,.438,.812,.438,0,'shine')
    for(let j=0;j<4;j++){
      const p=sub(q,0,0,0,j*TAU/4)
      cyl(b,p,metal,0,3.331,.229,.043,.798)
    }
    b.add('cone:8',metal,q,0,3.962,0,.656,.406,.656,0,'metal')
  }
}
export function villageClock(parent,age) {
  const g=new T.Group(),b=new Batch()
  parent.add(g)
  const metal=0x38475b,copper=0xbd743e
  cyl(b,root,0x857863,0,.121,0,1.742,.244)
  cyl(b,root,metal,0,.354,0,1.464,.233)
  cyl(b,root,metal,0,.917,0,.47,1.014)
  for(let j=0;j<3;j++)ring(b,root,copper,0,.531+.286*j,0,.519,.051)
  for(const s of [-1,1]){
    const q=sub(root,0,1.892,0,s<0?Math.PI:0)
    cyl(b,q,metal,0,0,0,1.321,.309,1.321,[Math.PI/2,0,0],'metal')
    cyl(b,q,age>=10?0xc0eeff:0xffedbd,0,0,.167,1.118,.061,1.118,[Math.PI/2,0,0],'windows')
    ring(b,q,copper,0,0,.153,1.191,.074,[Math.PI/2,0,0])
    for(let i=0;i<12;i++){
      const a=i*TAU/12
      box(b,q,metal,.471*Math.cos(a),.471*Math.sin(a),.218,i%3===0?.116:.069,.035,.034,[0,0,a])
    }
    egg(b,q,metal,0,0,.251,.121,.121,.053)
  }
  b.add('cone:8',metal,root,0,2.611,0,.748,.446,.748,0,'metal')
  egg(b,root,honey,0,2.873,0,.149,.189,.149)
  b.finish(g)
  const hands=[]
  for(const s of [1,-1])for(let i=0;i<2;i++){
    const q=new T.Group()
    const len=i?.433:.318
    const hand=new T.Mesh(shape('box'),pbr({color:i?0xc04b2c:0x253040}))
    hand.scale.set(i?.039:.069,len,.042);hand.position.y=len*.5
    q.add(hand);q.position.set(0,1.897,s*(.237+i*.045));g.add(q)
    hands.push({q,s,i})
  }
  return {group:g,animate(time){
    for(const {q,s,i} of hands)q.rotation.z=-s*(i?time*.378:time*.0315+.921)
  }}
}
