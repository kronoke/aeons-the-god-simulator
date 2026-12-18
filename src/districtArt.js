import * as T from 'three'
import {TAU,clamp,hash,pick,rand,rng,mix} from './core.js'
import {Batch,sub,ellipse,halo,shape,glow,pbr,dispose} from './shape.js'
import {Sculpt} from './people.js'
import {zones} from './urban.js'

const key=new T.Matrix4(),gold=0xe3a856,wood=0x72452d,navy=0x37455c,blue=0x77ebef,ivory=0xffedc2,pearl=0xf0efdf
const box=(b,f,c,x,y,z,w,h,d,a=0,m='matte')=>b.add('box',c,f,x,y,z,w,h,d,a,m)
const cyl=(b,f,c,x,y,z,w,h,d=w,m='matte')=>b.add('cyl:12',c,f,x,y,z,w,h,d,0,m)
const top=(b,f,c,y,w,h)=>b.add('cone:8',c,f,0,y,0,w,h,w,0,'matte')
function tree(b,f,k,flower=false){
  const r=rng(k)
  const hues=flower?[0xe88fb0,0xffb6c5,0xfda4b0,0xffd7dc]:[0x407b50,0x428361,0x63964c,0x76a953]
  cyl(b,f,0x70513d,0,1,0,.29,2)
  for(const s of [-1,1])b.add('cyl:7',wood,f,s*.339,1.49,0,.18,.98,.18,[0,0,-s*.64])
  for(let i=0;i<8;i++){
    const a=i*TAU/8,d=i===0?0:r()*.51+.51
    b.add('ico:1',hues[i%4],f,Math.sin(a)*d,2.97-d*.91+r()*.34,Math.cos(a)*d,1.54+r()*.52,1.18+r()*.51,1.53+r()*.49,[.21,a,.04])
  }
}
export function civicLot(b,root,h,age,distant){
  const {k,kind}=h,f=sub(root,h.x,0,h.z,h.a)
  const modern=age>=8,far=age>=12,service=kind==='clinic'||kind==='school'
  const roof=service?kind==='clinic'?0x2a9b92:0x405d92:kind==='park'?0x409673:kind==='exchange'?0x4177ac:kind==='market'?h.roof:0x58607b
  const shell=far?pearl:modern?0xd6d3c4:h.wall
  const trim=modern?navy:wood
  box(b,f,kind==='park'?0x82aa57:modern?0x999eab:0xd0b582,0,.074,0,8.45,.16,7.14)
  if(kind==='park'){
    cyl(b,f,0xdbc2ac,0,.24,0,4.42,.48)
    cyl(b,f,0x63bee4,0,.499,0,3.97,.073,3.97,'water')
    cyl(b,f,0xe8c99e,0,1,0,.46,1.29)
    cyl(b,f,ivory,0,1.69,0,1.97,.21)
    b.add('gem',0xb3fcff,f,0,2.33,0,.84,1.35,.84,0,'shine')
    if(distant)return
    for(let s of [-1,1]){
      tree(b,sub(f,s*2.71,0,-2.45,.36),k+s,true)
      box(b,f,wood,s*2.87,.47,1.13,.64,.16,2.25)
      box(b,f,wood,s*3.17,.86,1.13,.14,.84,2.27)
      for(let i=0;i<11;i++)b.add('ico:1',i%2?0x95c459:0x419555,f,(i-5)*.71,.339,s*3.1,.89,.64,.84)
    }
    return
  }
  if(kind==='market'){
    for(let row=-1;row<=1;row+=2){
      const t=sub(f,1.99*row,0,0)
      box(b,t,wood,0,.69,.85,3.58,1.29,1.51)
      box(b,t,roof,0,2.86,.17,3.85,.39,5.1,[.18,0,0])
      if(distant)continue
      for(const x of [-1.61,1.61])for(const z of [-1.49,1.65])cyl(b,t,wood,x,1.46,z,.17,2.99)
      for(let i=0;i<7;i++){
        const col=i%2?ivory:row>0?0x3e9b92:roof
        box(b,t,col,(i-3)*.54,3.05,.13,.535,.13,5,[.18,0,0])
        b.add('ico:1',col,t,(i-3)*.54,2.34,2.68,.577,.609,.26)
      }
      for(let i=0;i<26;i++)b.add('sphere:8',pick([0xe74a27,0xf2ac36,0x94c146],hash(i,k)),t,(i%9-4)*.364,1.42+rand(k,i)*.14,i/9*.274+.55,.327,.316,.323)
    }
    return
  }
  if(kind==='utility'||kind==='reactor'){
    cyl(b,f,navy,0,1.46,0,6.17,2.93)
    for(let i=0;i<3;i++){
      cyl(b,f,i===1?gold:shell,0,3+i*1.17,0,5.43-i*.54,1.05)
      cyl(b,f,blue,0,3.46+i*1.17,0,5.61-i*.54,.089,5.61-i*.54,'shine')
    }
    b.add('sphere:14',0x447694,f,0,5.8,0,3.42,2.42,3.42,0,'metal')
    if(distant)return
    for(const s of [-1,1]){
      box(b,f,navy,3.33*s,1.73,0,.81,3.41,4.17)
      for(let i=0;i<5;i++)box(b,f,trim,3.39*s,3.22,(i-2)*.88,1.62,.337,.475,[.22,0,.23])
      if(far)b.add('torus:28:0.018',gold,f,0,6.84,0,5.81,5.81,5.81,[s*.32,.31,0],'metal')
    }
    return
  }
  const levels=kind==='exchange'?1+Math.ceil(h.value*(age>=12?4:3)):2,H=levels*2.75
  box(b,f,shell,0,H*.5,0,6.37,H,5.68)
  box(b,f,roof,0,H+.1,0,6.83,.31,5.93)
  if(kind==='school')for(const s of [-1,1])box(b,f,roof,s*1.69,H+.97,0,4.12,.31,6.26,[0,0,-s*.45])
  if(kind==='clinic'){
    box(b,f,roof,0,H*.5,2.88,2,H,.28)
    for(let i=0;i<2;i++)box(b,f,0xfff8e1,0,H-.97,3.07,i?.44:1.28,i?1.31:.44,.14,0,'shine')
  }
  if(distant)return
  for(let i=0;i<4;i++){
    const side=sub(f,0,0,0,i*TAU/4)
    const z=i%2?3.185:2.844
    for(let j=0;j<levels;j++){
      const l=sub(side,0,j*2.75,0)
      box(b,l,trim,0,.23,z,5.82,.16,.21)
      for(let w=-1;w<=1;w++){
        if(i===0&&w===0)continue
        box(b,l,trim,1.91*w,1.54,z+.04,1.44,1.53,.23)
        box(b,l,far?blue:0xffcc72,1.91*w,1.54,z+.17,1.22,1.29,.062,0,'windows')
        box(b,l,trim,1.91*w,1.52,z+.22,.081,1.4,.066)
      }
    }
  }
  box(b,f,trim,0,1.28,2.95,1.84,2.56,.32)
  box(b,f,0xe7bc73,0,1.27,3.17,1.5,2.42,.14)
  box(b,f,roof,0,2.57,3.27,2.6,.19,1.02,[-.15,0,0])
  if(kind==='school'){
    cyl(b,f,ivory,0,H+1.71,.52,1.34,1.58)
    b.add('cone:8',gold,f,0,H+2.87,.52,1.86,1.5,1.86)
    b.add('gem',0xffe8a7,f,0,H+3.84,.52,.24,.63,.24,0,'shine')
  }
}
export function streets(b,f,plan,distant=false){
  const modern=plan.age>=8,far=plan.age>=12,road=far?0x567184:modern?0x535767:plan.age>=3?0xb59b7a:0xc3995e
  const curb=far?0xc6e0dd:modern?0x959a9d:0xcfb480
  const light=far?blue:0xffde95
  function avenue(side,x,z,len,turn,width,blocked=false){
    const t=sub(side,x,0,z,turn)
    box(b,t,blocked?0x674d42:road,0,.021,0,width,.103,len+.1)
    if(distant)return
    for(const s of [-1,1]){
      box(b,t,curb,s*width*.533,.074,0,.293,.127,len)
      if(far)box(b,t,light,s*width*.45,.091,0,.051,.018,len,0,'shine')
    }
    if(modern)for(let i=-len/2+1;i<len/2;i+=2.39)box(b,t,0xecc797,0,.087,i,.074,.018,.83)
    if(blocked)for(let j=-1;j<=1;j++){
      const tt=sub(t,.7*j,.29,j*.43,.48*j)
      box(b,tt,0x846654,0,0,0,.74,.44,.86,[.28,.39,.71])
    }
  }
  if(plan.plots.length>6&&!distant){
    for(let i=0;i<44;i++){
      const a=TAU*i/44
      avenue(f,Math.sin(a)*22.16,Math.cos(a)*22.16,3.25,a+Math.PI*.5,modern?2.23:1.68)
    }
  }
  if(!plan.urban.wards.length)return
  for(let w=0;w<4;w++){
    const d=plan.urban.wards[w]
    if(!d.total)continue
    const side=sub(f,0,0,0,w*TAU/4),t=d.streets.findLastIndex(n=>n>0)
    const span=t*10.63+11
    avenue(side,0,-34.57-span/2,span,0,2.64,d.flow<.44)
    for(let j=0;j<=t;j++){
      const n=d.streets[j],z=-34.78-10.63*j
      const left=Math.ceil(n/2)*10.68,right=Math.floor(n/2)*10.68
      avenue(side,(right-left)/2,z,left+right,Math.PI*.5,2.48)
      if(distant)continue
      for(let x=-left;x<=right+.1;x+=10.68){
        if(Math.abs(x)<1)continue
        const s=sub(side,x,0,z-1.84)
        cyl(b,s,navy,0,1.49,0,.099,2.98)
        cyl(b,s,gold,0,2.91,0,.34,.18)
        b.add('gem',light,s,0,3.21,0,.396,.688,.396,0,'shine')
        if(j===0&&Math.abs(x)>16)tree(b,sub(side,x,0,z+1.62,0,.84),hash(plan.seed,w,j,x),w%2===1)
        for(let i=-2;i<=2;i++)if(modern)box(b,s,pearl,.94,.086,1.84+i*.39,.87,.012,.18)
      }
    }
    if(!distant)for(let i=0;i<8;i++){
      const a=w*TAU/4+(i+.5)*TAU/32
      const r=34.25
      box(b,f,road,r*Math.sin(a),.011,r*Math.cos(a),2.44,.09,6.95,a+Math.PI*.5)
    }
  }
}
