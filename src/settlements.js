import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {civicLot,streets} from './districtArt.js'
import {wreck,townFires} from './ruins.js'
import {person,stride} from './people.js'
import { Batch, tangent, sub, shape, pbr, glow, halo, line, dispose, ellipse } from './shape.js'
import { TAU, CIVS, clamp, rng, rand, hash, pick, smooth, unit, dot, mix } from './core.js'
import {TOWN_SCALE,streetUnit,sitePlan,residence} from './layout.js'

export function groundFrame(geo,root,x,z,angle=0,scale=1,rise=0) {
  const dir=new T.Vector3(x,0,z).applyMatrix4(root).normalize().toArray()
  const f=tangent(dir,geo.snap(dir)+rise,angle)
  scale*=TOWN_SCALE
  f.scale(new T.Vector3(scale,scale,scale))
  return f
}

export function meadow(geo,frame,parent,index=0) {
  const b=new Batch(),r=rng(hash(geo.k,index,914))
  const forest=['garden','tidal','alpine','autumn'].includes(geo.biome)
  const warm=geo.biome==='ochre'
  const greens=forest?[0x778e33,0xc2cb44,0x6a9028,0x578634,0x86ac27,0xbdbe4a]:warm?[0xffc757,0xc78548,0xaa622a]:[0x986aa7,0x9865bb,0xffbbbc,0x8595df]
  const flowers=[0xffe696,0xffc12e,0xf78a44,0xfffaf0,0xc49bff,0xfbd085]
  for(let i=0;i<590;i++){
    const a=r()*TAU,rad=.019+.21*r()**1.23
    const x=Math.cos(a)*rad,z=Math.sin(a)*rad
    if(x<-.003&&x>-.031&&z<-.009&&z>-.04)continue
    const f=groundFrame(geo,frame,x,z,a)
    const level=new T.Vector3().setFromMatrixPosition(f).length()
    if(level<1.009)continue
    const k=hash(geo.k,index,10,i)
    const h=(.0011+r()*.0031)*(rad<.032?.48:1)
    if(i%5===1||geo.barren) {
      b.add('rock',pick([0x88744b,0xb4ab7a,0xbd9959,0x69593e],k),f,0,h*.057,0,h*.72,h*.36,h*.6,a)
      continue
    }
    for(let j=-1;j<=1;j++){
      b.add('cone:4',pick(greens,k+j+1),f,h*j*.171,h*.32,0,h*.262,h*(.62+.34*r()),h*.155,[.06,j*.668,-j*.42])
    }
    if(i%4===0){
      b.add('cyl:5',greens[0],f,0,h*.65,0,h*.072,h*1.22,h*.072)
      const color=pick(flowers,k)
      for(let j=0;j<4;j++){
        const petal=sub(f,0,0,0,Math.PI*.5*j)
        b.add('ico',color,petal,0,h*1.28,h*.16,h*.28,h*.144,h*.39,[.22,0,0])
      }
      b.add('ico',0xffb431,f,0,h*1.31,0,h*.31,h*.226,h*.31)
    }
  }
  return b.finish(parent,true)
}

function tower(b,f,age,tint,roof,k) {
  if(age===4) {
    for(let i=0;i<3;i++)b.add('box',0xe1d6b9,f,0,i*.085,0,1.64-i*.115,.108,1.25-i*.11)
    for(let i=0;i<4;i++)for(let side of [-1,1]){
      b.add('cyl:8',0xf6e9ce,f,.347*(i-1.5),.707,side*.4,.15,.97,.15)
      b.add('cyl:7',0xf7d396,f,.347*(i-1.5),1.16,side*.4,.21,.128,.21)
    }
    b.add('box',0xf1e5ce,f,0,1.27,0,1.53,.15,1.08)
    b.add('cone:4',roof,f,0,1.528,0,2.16,.409,1.59,Math.PI*.25)
    return
  }
  const h=1.3+rand(k)*.8
  const color=age<=5?0xaeaa9d:tint
  b.add('cyl:8',color,f,0,h*.438,0,1.12,h*1.2,1.12)
  b.add('cyl:8',0xbfbdb0,f,0,h,0,1.32,.26,1.32)
  // The doorway, lintel and stone courses remain legible down on the street.
  for(const y of [.072,.172,h*.51,h-.184])b.add('cyl:8',y===.072?0x7d786f:0xc1b8a4,f,0,y,0,1.157,.063,1.157)
  for(let i=0;i<8;i++){
    const side=sub(f,0,0,0,(i+.5)*TAU/8)
    if(i===0){
      b.add('box',0x57403a,side,0,.192,.519,.286,.389,.057)
      for(let j=0;j<5;j++)b.add('box',j%2?0x8c563b:0x996243,side,(j-2)*.045,.176,.552,.041,.347,.024)
      for(const s of [-1,1]){
        b.add('box',0xc9bd9d,side,s*.153,.205,.541,.043,.409,.078)
        b.add('box',0x4c423c,side,0,.188+s*.112,.577,.228,.022,.028)
      }
      b.add('box',0xd7c8ad,side,0,.41,.53,.384,.059,.098)
      for(let j=0;j<3;j++)b.add('box',0xbdb09c,side,0,.012+j*.016,.648-j*.046,.414,.031,.088)
    }else{
      b.add('box',0x50423b,side,0,.358,.526,.115,.18,.032)
      b.add('box',0xffc778,side,0,.359,.545,.068,.137,.021,0,'windows')
      b.add('box',0xe1d5b5,side,0,.26,.539,.155,.032,.087)
      if(i%2===0){
        b.add('box',roof,side,0,h*.537,.584,.218,.5,.024)
        b.add('box',0xffdd87,side,0,h*.523,.602,.083,.084,.019,[0,0,.785])
        b.add('box',0xf2d595,side,0,h*.537+.252,.579,.312,.031,.045)
      }
    }
    for(let j=0;j<5;j++){
      const a=rand(k,i,j)
      b.add('box',a>.5?0xbeb5a2:0x979089,side,(a-.5)*.266,.54+j*.123,.519,.09+.063*a,.057,.026)
    }
  }
  for(let j=0;j<8;j++) {
    const t=sub(f,0,0,0,j*TAU/8)
    b.add('box',color,t,0,h+.2,.523,.251,.29,.26)
    b.add('box',0x453f38,t,0,h*.68,.529,.112,.26,.046)
  }
  if(k%2||age>5){
    b.add('cone:8',roof,f,0,h+.67,0,1.56,1.15,1.56)
    for(let i=0;i<6;i++){
      const size=1.59-i*.249
      b.add('cyl:8:0.472',new T.Color(roof).multiplyScalar(.71),f,0,h+.112+i*.18,0,size,.042,size)
    }
  }
  b.add('cyl:6',0x683e2f,f,0,h+.967,0,.054,1.4,.054)
  b.add('box',0xbe483a,f,.24,h+1.51,0,.511,.287,.055)
}
function mill(b,f,k,stacks=1) {
  const brick=pick([0x9c503c,0xb1654e,0xbd7a56,0x99523b],k)
  const trim=0xe6c38e,steel=0x435665
  b.add('box',brick,f,0,.33,0,1.35,1,.93)
  for(let j=0;j<3;j++){
    const x=(j-1)*.45
    b.add('box',steel,f,x,.951,0,.54,.093,1.03,[0,0,.502],'metal')
    b.add('box',0xb9d9e5,f,x-.225,.926,0,.048,.236,.932)
    b.add('box',brick,f,x,.878,0,.34,.15,.924)
  }
  for(let j=0;j<4;j++){
    const side=sub(f,0,0,0,j*TAU/4),w=j%2?.45:.675,d=j%2?.68:.47
    b.add('box',trim,side,0,.807,d,w*2.07,.071,.054)
    b.add('box',0x633e33,side,0,.093,d,w*2.06,.128,.074)
    for(const i of [-1,0,1]) {
      b.add('box',trim,side,w*i*.629,.47,d,.161,.378,.044)
      b.add('box',0xffd99c,side,w*i*.629,.47,d+.017,.117,.351,.04,0,'windows')
      b.add('box',steel,side,w*i*.629,.487,d+.035,.134,.024,.018)
    }
  }
  for(let j=0;j<stacks;j++) {
    const x=(j-(stacks-1)/2)*.458,h=.85+.37*rand(k,j)
    b.add('cyl:9:0.369',brick,f,x,.876+h*.5,-.216,.293,h,.293)
    for(const y of [h+.631,h+.846])b.add('cyl:9',trim,f,x,y,-.216,.253,.091,.253)
    b.add('cyl:9',steel,f,x,.914+h,-.216,.244,.082,.244,0,'metal')
  }
}
function reservoir(b,f,k) {
  const blue=pick([0x4e8891,0x388084,0x586c8b,0xac6e42],k)
  const iron=0x414859
  for(let j=0;j<4;j++){
    const side=sub(f,0,0,0,Math.PI*.5*j)
    b.add('box',iron,side,.244,.459,.244,.077,1.17,.077,0,'metal')
    b.add('box',iron,side,0,.53,.25,.042,.879,.04,[0,0,.616],'metal')
  }
  b.add('cyl:12',iron,f,0,.96,0,1.06,.13,1.06,0,'metal')
  b.add('cyl:12',blue,f,0,1.303,0,.982,.621,.982,0,'metal')
  for(const y of [1.083,1.495])b.add('cyl:12',0xe6bb68,f,0,y,0,1.018,.046,1.018)
  b.add('cone:12',0x497779,f,0,1.736,0,1.126,.284,1.126,0,'metal')
  b.add('cyl:6',0xffde99,f,0,1.929,0,.055,.203,.055)
}
function clockHall(b,f,k){
  const red=0xad5e3d,trim=0xf5d7a0,roof=0x396868
  b.add('box',red,f,0,.281,0,1.49,.851,.972)
  b.add('box',trim,f,0,.704,0,1.56,.105,1.016)
  b.add('cone:4',roof,f,0,.945,0,2.177,.438,1.533,Math.PI/4,'metal')
  b.add('box',red,f,0,1.14,0,.64,1.786,.64)
  for(const y of [1.31,2.01])b.add('box',trim,f,0,y,0,.745,.083,.745)
  for(let i=0;i<4;i++){
    const side=sub(f,0,0,0,i*TAU/4)
    b.add('cyl:16',0x425261,side,0,1.692,.331,.509,.057,.509,[Math.PI/2,0,0])
    b.add('cyl:16',0xffe69d,side,0,1.692,.37,.423,.042,.423,[Math.PI/2,0,0],'windows')
    b.add('box',0x4f4331,side,.061,1.729,.398,.17,.026,.023,[0,0,.512])
    b.add('box',0x4f4331,side,-.049,1.766,.398,.03,.211,.023,[0,0,.651])
    const w=i%2?.74:.475
    for(const sign of [-1,1])b.add('box',0xffd48e,side,sign*(i%2?.284:.455),.368,w,.141,.411,.05,0,'windows')
    b.add('box',0x493932,side,0,.223,w,.245,.49,.084)
  }
  b.add('cone:4',roof,f,0,2.477,0,1.158,.892,1.158,Math.PI/4,'metal')
  b.add('cyl:6',trim,f,0,2.895,0,.041,.536,.041)
  b.add('sphere:8',0xffc25a,f,0,3.113,0,.135,.146,.135,0,'metal')
}
function habitat(b,f,age,k,alien) {
  const shell=pick([0xded5be,0xecf3ed,0xc8dee0],k)
  const blue=pick([0x278d9d,0x557694,0x56a7a2,0x725c9d],k>>>3)
  const glow=alien?CIVS[alien].color:age>=16?0xffd68e:0x9bfff1
  b.add('cyl:12',0x3f516b,f,0,.083,0,1.26,.52,1.26,0,'metal')
  b.add('cyl:12',shell,f,0,.372,0,1.32,.27,1.32)
  b.add('cyl:12',glow,f,0,.494,0,1.353,.052,1.353,0,'shine')
  b.add('sphere:16',blue,f,0,.598,0,1.213,.944,1.213,0,'metal')
  for(let j=0;j<3;j++){
    const frame=sub(f,0,0,0,j*TAU/6)
    b.add('torus:20:0.024',shell,frame,0,.596,0,1.224,1.224,.962,[Math.PI*.5,0,0])
  }
  b.add('cyl:12',shell,f,0,1.046,0,.372,.058,.372,0,'metal')
  b.add('cyl:12',glow,f,0,1.078,0,.24,.032,.24,0,'shine')
  b.add('box',0x4d627e,f,0,.224,.595,.397,.581,.395)
  b.add('box',shell,f,0,.449,.595,.464,.09,.41)
  b.add('box',glow,f,0,.251,.806,.181,.301,.021,0,'shine')
}
function starport(b,f,age,alien) {
  const hull=0xd4e2e5,glass=0x346684,trim=0xe4ae66
  const led=alien?CIVS[alien].color:age>=16?0xffdc91:0x82ffec
  b.add('cyl:16',glass,f,0,.07,0,1.73,.59,1.73,0,'metal')
  b.add('cyl:16',hull,f,0,.326,0,1.794,.126,1.794)
  b.add('cyl:12:0.16',hull,f,0,1.325,0,1.199,2.048,1.199,0,'metal')
  b.add('cyl:12:0.65',glass,f,0,2.382,0,.79,.521,.79,0,'metal')
  for(let j=0;j<4;j++) {
    const fin=sub(f,0,0,0,j*TAU/4)
    b.add('box',glass,fin,0,.875,.52,.236,1.38,.113,[-.336,0,0],'metal')
    b.add('box',led,fin,0,.875,.588,.075,1.297,.054,[-.336,0,0],'shine')
  }
  for(const [y,sz,color] of [[1.974,.627,trim],[2.13,.825,hull],[2.192,.886,led],[2.483,1.068,led],[2.591,1.28,hull],[2.68,1.092,trim]]) {
    b.add('cyl:16',color,f,0,y,0,sz,.099,sz,0,color===led?'shine':'metal')
  }
  b.add('sphere:12',glass,f,0,2.666,0,.805,.432,.805,0,'metal')
  b.add('cyl:6',hull,f,0,3.115,0,.054,.77,.054)
  b.add('sphere:8',led,f,0,3.505,0,.136,.136,.136,0,'shine')
  b.add('torus:36:0.022',led,f,0,2.426,0,2.113,2.113,2.113,[.13,0,-.26],'shine')
  if(age>=15)for(let j=0;j<2;j++)b.add('torus:36:0.012',j===0?trim:led,f,0,1.898,0,2.714,2.714,2.714,[.32,0,.735-.052*j],j===0?'metal':'shine')
}
function highrise(b,f,age,k,alien,n=4) {
  const h=(1.06+rand(k)*1.61)*(1+Math.max(0,age-12)*.091)*(1+(n-4)*.145)
  const base=pick([0x657991,0x686170,0x5989a3,0x5b758b,0x857667,0x7da6ab],k)
  const wall=pick([0xe3d6b9,0xbcdbdd,0xcdcccc,0xdde3eb],k>>>3)
  const led=alien?CIVS[alien].color:age>=12?pick([0x92ffff,0x8fffd7,0xffd98d,0x98c6ff],k>>>6):0xffd885
  const round=(age>=12||alien)&&k%4!==0
  const block=round?'cyl:8':'box'
  b.add(block,base,f,0,h*.464,0,.85,h*1.12,.85,0,age>=12?'metal':'matte')
  b.add(block,wall,f,0,h*.95,0,.728,.26,.728)
  for(let j=0;j<4;j++) {
    const bo=sub(f,0,0,0,j*TAU/4)
    b.add('box',wall,bo,.32,h*.45,.31,.118,h*1.1,.16)
    if(!round) {
      for(let i=0;i<n;i++)b.add('box',led,bo,0,h*(.125+i*.831/n),.437,.43,.084,.033,0,'windows')
    }
  }
  if(round) {
    for(let i=0;i<n;i++)b.add('cyl:8',led,f,0,h*(.16+i*.87/n),0,.908,.062,.908,0,'shine')
    if(k%3===0) {
      b.add('gem',wall,f,0,h+.076,0,.555,.91,.555)
      b.add('cyl:6',led,f,0,h+.284,0,.044,.85,.044,0,'shine')
    }else if(k%3===1) b.add('sphere:10',led,f,0,h+.1,0,.535,.376,.535,0,'metal')
    else b.add('cyl:8',wall,f,0,h+.086,0,.937,.09,.937)
    if(age>14&&k%4===0)b.add('torus:24:0.035',led,f,0,h,0,1.7,1.7,1.7,[.3,.05,.26],'shine')
  }
}
function field(b,f,k,blighted) {
  b.add('box',0x976738,f,0,-.012,0,1.31,.12,.904)
  const crops=blighted?[0x986235,0xb17b36,0x655137]:[0xe7b647,0xe4d962,0xbcd444,0x71a83b,0xd69b27]
  const shade=pick(crops,k)
  for(let j=0;j<8;j++){
    const x=(j-3.5)*.158
    b.add('box',shade,f,x,.051,0,.101,.076,.845)
    for(let i=0;i<11;i++){
      const h=rand(k,i,j)*.085+(blighted?.063:.103)
      const z=(i-5)*.073
      b.add('cone:5',new T.Color(shade).multiplyScalar(.71+h*2),f,x,h*.5+.064,z,.086,h,.073,[h*.41,i*.4,h*.31])
    }
  }
  for(let s of [-1,1]){
    b.add('box',0x986342,f,0,.094,s*.456,1.34,.024,.033)
    for(let i=-2;i<=2;i++)b.add('cyl:6',0xb5804c,f,i*.324,.079,s*.455,.031,.18,.031)
  }
}
function campfire(b,f,lit){
  for(let i=0;i<10;i++){
    const t=i*TAU/10
    b.add('rock',i%2?0x897767:0x645f5b,f,Math.sin(t)*.0059,.00092,Math.cos(t)*.0059,.0037,.0025,.0032,t)
  }
  for(let i=0;i<3;i++)b.add('cyl:6',0x683921,f,0,.0016,0,.0026,.012,.0026,[Math.PI*.5,i*1.05,0])
  if(lit)b.add('ico',0xff7231,f,0,.003,0,.0076,.0056,.0076,0,'shine')
}
// Drawn in the very same local units from a planet view and on foot.
// A cheap distant silhouette keeps each lot, including its actual roof.
export function lotModel(b,parent,h,age,owner,dry,distant=false) {
  const {x,z,a,k,j,size,kind,roof,wall}=h
  const base=sub(parent,x,0,z,a)
  if(h.damage)return wreck(b,parent,h,distant)
  if(!h.finished){
    b.add('box',0xae895a,base,0,.039,0,6.29,.074,5.64)
    return
  }
  if(h.zone&&(kind==='market'||kind==='school'||kind==='clinic'||kind==='exchange'||kind==='park'||kind==='utility'||kind==='reactor')){
    civicLot(b,parent,h,age,distant)
    return
  }
  if(residence(kind)){
    if(kind==='home'){
      const tint=age>=10?0xd5dfe2:age>=8?0xae543c:age===4?0xf6efd8:wall
      const extra=2.59*((h.floors||1)-1),rf=sub(base,0,extra,0)
      b.add('box',tint,base,0,1.55+extra/2,0,6.1,3.1+extra,5.41)
      for(const sign of [-1,1])b.add('box',roof,rf,sign*1.63,3.94,0,3.98,.29,6.24,[0,0,-sign*.5])
      if(distant)return
      b.add('box',tint,rf,0,3.55,0,3.45,.94,5.37)
      for(let l=1;l<h.floors;l++){
        const f=sub(base,0,2.59*l,0)
        b.add('box',0x68462e,f,0,.51,0,6.32,.17,5.59)
        for(let s=-1;s<=1;s++)b.add('box',0xffcb83,f,s*1.76,1.86,2.732,1.13,1.16,.12,0,'windows')
      }
      b.add('box',0x785344,rf,2,4.52,-1.56,.77,2.53,.78)
      b.add('box',0x684028,base,0,1.24,2.73,1.43,2.49,.19)
      for(const sign of [-1,1]){
        b.add('box',0x804625,base,sign*2.97,1.5,2.69,.17,3.05,.17)
        b.add('box',0xffdb88,base,sign*1.79,1.51,2.72,1.13,1.24,.13,0,'windows')
      }
    }else if(kind==='tent'){
      b.add('cone:12',0xeaca92,base,0,2.29,0,6.93,4.58,6.93)
      b.add('cyl:12:0.451',roof,base,0,.49,0,6.52,.196,6.52)
      if(!distant)b.add('cone:4',0x513421,base,0,1.03,2.51,2.44,2.27,2.34,Math.PI*.25)
    }else if(kind==='round'){
      b.add('cyl:12',age===1?0xdfa862:0xeecca2,base,0,1.25,0,6.42,2.5,6.42)
      b.add('cone:12',roof,base,0,3.44,0,7.3,2.09,7.3)
      if(!distant)b.add('box',0x704428,base,0,1.14,3.2,1.49,2.29,.16)
    }else if(distant){
      b.add('cyl:8',0xdde6e8,base,0,1.55,0,6.8,3.1,6.8)
      b.add('sphere:8',roof,base,0,3.12,0,6.8,2.67,6.8,0,'metal')
    }else habitat(b,sub(base,0,0,0,0,4.43),age,k,owner)
    return
  }
  const f=sub(base,0,0,0,0,size)
  if(kind==='field'){
    if(distant)b.add('box',dry?0x996137:pick([0xe7b647,0xe4d962,0xbcd444,0x71a83b,0xd69b27],k),f,0,.041,0,1.31,.081,.904)
    else field(b,f,k,dry)
  }else if(distant){
    if(kind==='tower'||kind==='temple'){
      const height=kind==='tower'?1.3+rand(k)*.8:1.25
      b.add('cyl:8',0xc1b6a3,f,0,height/2,0,1.24,height,1.24)
      b.add('cone:8',roof,f,0,height+.51,0,1.56,1.17,1.56)
    }else{
      const height=kind==='port'?2.85:kind==='hall'?2.32:kind==='highrise'?(1.06+rand(k)*1.61)*(1+Math.max(0,age-12)*.091)*(1+((h.floors||4)-4)*.145):1.42
      const type=kind==='port'||kind==='reservoir'?'cyl:7':'box'
      b.add(type,age>=10?0x6989a3:0xb66746,f,0,height*.5,0,.94,height,.94)
      b.add(type,age>=12?0x8ef9f6:0xffd686,f,0,height,0,.92,.184,.92,0,'windows')
    }
  }else if(kind==='tower'||kind==='temple')tower(b,f,age,wall,roof,k)
  else if(kind==='mill')mill(b,f,k,j===7?2:1)
  else if(kind==='hall')clockHall(b,f,k)
  else if(kind==='reservoir')reservoir(b,f,k)
  else if(kind==='port')starport(b,f,age,owner)
  else highrise(b,f,age,k,owner,h.floors)
}
export const rubble=wreck
export function scaffold(b,root,h,stage) {
  const frame=sub(root,h.x,0,h.z,h.a)
  const metal=h.kind==='highrise'||h.kind==='port'||h.kind==='habitat'
  const frameColor=metal?0x5d7482:0x875334
  const base=metal?0x92a7ad:0xb78a61
  const height=stage===0?.56:stage===1?1.87:3.17
  b.add('box',base,frame,0,.05,0,6.28,.11,5.58)
  for(const s of [-1,1]){
    for(const t of [-1,1]){
      b.add('box',frameColor,frame,2.94*s,height*.5,2.61*t,.18,height,.19)
      if(stage>0)b.add('box',frameColor,frame,2.97*s,height*.62,1.17*t,.13,.16,3.06,[-.44*t,0,0])
    }
    b.add('box',frameColor,frame,2.96*s,height,0,.185,.18,5.41)
    if(stage>0)b.add('box',frameColor,frame,0,height,s*2.61,6.07,.18,.193)
    if(stage>=2)b.add('box',metal?0xc0d7d7:h.wall,frame,s*2.95,1.25,0,.15,2.5,5.14)
    if(stage>=3)for(let j=0;j<3;j++)b.add('box',frameColor,frame,1.52*s,3.98,(j-1)*2.37,3.67,.204,.202,[0,0,-s*.51])
    for(let j=0;j<3;j++)b.add('box',frameColor,frame,3.38*s,.14+j*.193,1.55,.36,.16,2.28)
  }
}
export function stageIndex(s){return s.work<.2?0:s.work<.5?1:s.work<.8?2:3}
// At planet scale most roofs are only a few pixels wide. Keep their
// footprints, colors and heights, but do not draw the interior architecture.
function silhouette(b,frame,h,age,dry){
  const f=sub(frame,h.x,0,h.z,h.a),kind=h.kind
  if(h.damage||!h.finished){
    const height=h.damage?Math.max(.36,(h.floors||1)*(1-h.damage.loss)*3):.45
    b.add('box',h.damage?0x402e30:0xad8863,f,0,height*.5,0,6.1,height,5.48)
    return
  }
  if(kind==='field'||kind==='park'){
    b.add('box',kind==='park'?0x81b267:dry?0xaa7860:pick([0xe7b647,0xe4d962,0xbcd444,0x71a83b],h.k),f,0,.13,0,7.72,.22,6.85)
    return
  }
  if(kind==='tent'||kind==='round'){
    b.add('cone:5',kind==='tent'?0xeac995:h.roof,f,0,2.24,0,7.8,4.48,7.8)
    return
  }
  const tower=['port','tower','hall','reservoir','temple'].includes(kind),high=kind==='highrise'
  const H=high?h.size*(1.06+rand(h.k)*1.61)*(1+Math.max(0,age-12)*.091)*(1+((h.floors||4)-4)*.145):tower?h.size*(kind==='port'?2.85:1.78):kind==='home'?3.1+2.59*((h.floors||1)-1):kind==='habitat'?3.31:kind==='market'?2.59:6.69
  const color=kind==='home'&&age<8?h.wall:high?0x7d9baa:age>=10?0xcedee2:age>=8?0xaf6c57:0xd2bb93
  const top=kind==='park'?0x77a262:kind==='clinic'?0x2a9b92:high||kind==='port'?age>=12?0x8ef9f6:0xffd686:h.roof
  b.add('box',color,f,0,H*.5,0,6.19,H,5.59)
  b.add('box',top,f,0,H+.29,0,6.7,high?.48:1.28,6.24)
}
export function towns(geo,group,sites,settlements,age,owner,t,blighted,focus=0,keys,old) {
  const mesh=old?.mesh||new T.Group()
  if(!old)group.add(mesh)
  const frames=[],plans=[],skylights=[],chimneys=[],chunks=new Map()
  const draw=(i,b)=>{
    const s=settlements[i],p=sites[i],fr=tangent(p,geo.snap(p)),unit=streetUnit(i)
    const frame=sub(fr,0,.10*unit,0,0,unit)
    frames[i]=sub(fr,0,0,0,0,TOWN_SCALE)
    const plan=sitePlan(geo.k,s,age,t)
    plan.frame=frame
    plans[i]=plan
    const distant=settlements.length>16&&i!==focus
    const plaza=age<3?0xc6a469:age<8?0xb0a493:0x738890
    b.add('cyl:15',plaza,frame,0,-.062,0,12,.206,12)
    streets(b,frame,plan,distant)
    if(plan.landmark){
      if(distant)silhouette(b,frame,plan.landmark,age,blighted)
      else lotModel(b,frame,plan.landmark,age,owner,blighted)
    }
    if(age<=2&&!plan.ruined&&!distant)campfire(b,sub(frame,0,0,0,0,118),t>=3)
    for(const h of plan.plots){
      if(distant){silhouette(b,frame,h,age,blighted);continue}
      if(plan.ruined||h.damage){wreck(b,frame,h,distant);continue}
      if(h.underway&&!distant)scaffold(b,frame,h,stageIndex(s))
      else lotModel(b,frame,h,age,owner,blighted,distant)
      if(!distant){
        if(h.ward!==undefined)continue
        const length=h.radius-(h.radius<20?3:22.15)
        const path=sub(frame,h.x,0,h.z,h.a)
        b.add('box',plaza,path,0,-.039,length/2,age<3?1.32:1.83,.132,length)
        if(h.kind==='mill'&&!chimneys[i]&&h.finished)chimneys[i]=new T.Vector3(-.229,1.805+.37*rand(h.k,0),-.216).applyMatrix4(sub(frame,h.x,0,h.z,h.a,h.size)).applyMatrix4(frames[i].clone().invert())
      }
    }
  }
  function chunk(id,indices){
    const prior=old?.chunks.get(id)
    const key=[age,blighted,t>=3,settlements.length>16,...indices.map(i=>i+'='+keys[i])].join('/')
    if(prior?.key===key){
      chunks.set(id,prior)
      for(const i of indices){
        frames[i]=old.frames[i];plans[i]=old.plans[i];chimneys[i]=old.chimneys[i]
      }
      return
    }
    if(prior)dispose(prior.node)
    const b=new Batch()
    for(const i of indices)draw(i,b)
    const node=b.finish(mesh,id==='focus'||settlements.length<=16)
    chunks.set(id,{key,node})
  }
  chunk('focus',[focus])
  for(let i=0;i<settlements.length;i+=16){
    const indices=[]
    for(let j=i;j<Math.min(i+16,settlements.length);j++)if(j!==focus)indices.push(j)
    if(indices.length)chunk(i,indices)
  }
  if(old)for(const [id,pool] of old.chunks)if(!chunks.has(id))dispose(pool.node)
  if(age>=9)for(const plan of plans)if(plan.landmark)skylights.push({dir:new T.Vector3(0,9,-9.8).applyMatrix4(plan.frame),k:plan.seed})
  const focusMesh=chunks.get('focus').node
  old?.fires?.destroy()
  const fires=townFires(mesh,plans,t,focus)
  return {mesh,frames,plans,skylights,chimneys,focusMesh,focus,fires,chunks}
}

function part(parent,shapeKey,color,x,y,z,sx,sy,sz,emissive=false) {
  const m=new T.Mesh(shape(shapeKey),emissive?glow(color):pbr({color}))
  m.position.set(x,y,z);m.scale.set(sx,sy,sz)
  m.castShadow=!emissive;m.receiveShadow=true
  parent.add(m)
  return m
}
export class Villagers {
  constructor(group,geo,owner,age,town,frame,index,chimney) {
    this.mesh=new T.Group();group.add(this.mesh)
    this.frame=frame;this.geo=geo;this.age=age;this.town=index
    this.actors=[]
    this.n=Math.min(10,town.people)
    for(let j=0;j<this.n;j++) {
      let k=hash(geo.k,index,j,70)
      const mesh=person(j,k,owner,age)
      this.actors.push(mesh)
      this.mesh.add(mesh)
    }
    const smoke=new T.Group()
    smoke.matrix.copy(frame)
    smoke.matrixAutoUpdate=false;this.mesh.add(smoke)
    this.smoke=smoke;this.fire=[];this.motes=[]
    this.chimney=chimney
    if(age<3||chimney){
      if(age<3) {
        for(let j=0;j<5;j++){
          const flame=part(smoke,'gem',j%2===0?0xffa225:0xffe57c,.002*Math.sin(j),.005,.002*Math.cos(j),.006,.011,.005,true)
          this.fire.push(flame)
        }
        this.light=halo(0xff8422,.069,.8);this.light.position.set(0,.009,0);smoke.add(this.light)
      }
      for(let i=0;i<6;i++){
        const m=part(smoke,'ico',age<3?0xe0d9c9:0x797d81,0,0,0,.003,.003,.003)
        m.material.transparent=true
        m.material.depthWrite=false;m.castShadow=false
        this.motes.push(m)
      }
    }
  }
  update(t,simTime,ruined) {
    this.smoke.visible=simTime>=3&&!ruined
    this.fire.forEach((a,i)=>{
      a.scale.y=.009+.005*Math.sin(t*14+i*2.39)
      a.rotation.z=.27*Math.sin(12*t+i)
      a.position.y=.004+a.scale.y*.22
    })
    if(this.light)this.light.material.opacity=.81+.14*Math.sin(17*t)
    this.motes.forEach((a,i)=>{
      const k=(i/6+t*.276)%1
      a.position.set(k*.018+Math.sin(k*8)*.004,(this.chimney?0:.011)+k*.071,k*.006)
      if(this.chimney)a.position.add(this.chimney)
      a.scale.setScalar(.004+k*.015)
      a.material.opacity=.477*(1-k)
    })
    for(let j=0;j<this.actors.length;j++){
      const actor=this.actors[j],{legs,arms,body}=actor.userData
      const phase=t*(.076+rand(this.geo.k,j)*.045)+(j<2?0:j*.326)
      const cycle=Math.floor(phase),v=phase-cycle
      const angle=j<2?(j===0?-1:1)*(.87+rand(this.geo.k,j,cycle>>>1,74)*.91):TAU*(rand(this.geo.k,j,cycle>>>1,74)*.45+.5*(j%2))+.055
      const side=j%2?1:-1
      const progress=smooth(.06,.92,v)
      const walk=clamp(Math.sin((v-.05)*Math.PI*1.16)*2)
      let x,z,heading
      if(this.age<3){
        const go=cycle%2===0?progress:1-progress
        x=mix(side*.012,Math.sin(angle)*.067,go)
        z=mix(.011+j%3*.002,Math.cos(angle)*.067,go)
        heading=(angle+(cycle%2?(j===0?Math.PI:-Math.PI):0))*walk-.28*side*(1-walk)
      }else{
        const theta=j*.63+t*.24*(j%2===0?1:-1)
        x=Math.sin(theta)*.018
        z=Math.cos(theta)*.018
        heading=theta+side*Math.PI*.5
      }
      const child=j===2&&simTime<18
      const size=(child?.008:this.age<2?.016:.0098)*(j%2?.97:1)
      actor.matrix.copy(groundFrame(this.geo,this.frame,x,z,heading,size))
      if(Math.hypot(x,z)<.019) {
        const p=new T.Vector3().setFromMatrixPosition(actor.matrix)
        p.setLength(Math.max(p.length(),new T.Vector3().setFromMatrixPosition(this.frame).length()+TOWN_SCALE*.00063))
        actor.matrix.setPosition(p)
      }
      actor.matrixAutoUpdate=false;actor.matrixWorldNeedsUpdate=true
      stride(actor,t,walk,v)
    }
  }
  destroy(){dispose(this.mesh)}
}
function ribbon(geo,points,width,mat,raise=.0006) {
  const verts=[],idx=[]
  for(let i=0;i<points.length;i++) {
    const p=points[i],left=points[Math.max(0,i-1)],right=points[Math.min(i+1,points.length-1)]
    const dir=right.clone().sub(left).normalize()
    const d=dir.cross(p).normalize()
    const size=typeof width==='number'?width:width(i/points.length)
    for(const k of [-1,1]) {
      const v=p.clone().addScaledVector(d,k*size*.5).normalize()
      v.multiplyScalar(geo.snap(v.toArray())+raise)
      verts.push(v.x,v.y,v.z)
    }
    if(i)idx.push(2*i-2,2*i-1,2*i,2*i,2*i-1,2*i+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh=new T.Mesh(g,mat)
  mesh.receiveShadow=true
  return mesh
}
export function rivers(geo,group) {
  if(!geo.earth)return
  const paths=[
    [[-.27,.261],[-.289,.204],[-.251,.18],[-.26,.12],[-.182,.084],[-.185,.04],[-.158,.002],[-.17,-.044],[-.12,-.069],[-.084,-.061],[-.041,-.092],[.025,-.077],[.079,-.089],[.11,-.067],[.145,-.071],[.208,-.051],[.28,-.078]],
    [[-.092,.203],[-.142,.163],[-.117,.125],[-.133,.099],[-.182,.084]],
    [[.738,-.287],[.712,-.312],[.689,-.35],[.635,-.369],[.623,-.42],[.58,-.415],[.49,-.464]],
    [[-.335,-.243],[-.311,-.193],[-.354,-.155],[-.381,-.166],[-.405,-.168],[-.453,-.139],[-.533,-.147]]
  ]
  for(let j=0;j<paths.length;j++){
    const pts=paths[j].map(([x,y])=>new T.Vector3(x,y,Math.sqrt(1-x*x-y*y)))
    const curve=new T.CatmullRomCurve3(pts)
    const samples=curve.getPoints(pts.length*16)
    const path=[]
    for(const v of samples) {
      v.normalize()
      v.applyAxisAngle(new T.Vector3(0,0,1),geo.spin)
      if(dot(v,geo.camp)>.9985)continue
      if(geo.snap(v.toArray())<1.001)break
      path.push(v)
    }
    if(path.length<2)continue
    group.add(ribbon(geo,path,t=>mix(.002,j===0?.014:.008,t),pbr({color:0x239dc1,roughness:.32,side:T.DoubleSide}),.00092))
  }
}
export function connections(geo,group,sites,count,age) {
  const roads=new T.Group()
  group.add(roads)
  const routes=[],geos=[],lines=[]
  const material=pbr({color:age<8?0xd6b176:0x536672,side:T.DoubleSide})
  for(let i=1;i<count;i++){
    const from=sites[i]
    let target=sites[0],best=dot(target,from)
    for(let j=1;j<i;j++){
      const d=dot(sites[j],from)
      if(d>best){target=sites[j];best=d}
    }
    const p=new T.Vector3(...from),q=new T.Vector3(...target)
    const pts=[]
    let sea=false
    const steps=Math.ceil(230*p.distanceTo(q))
    const d=p.clone().cross(q).normalize()
    for(let j=0;j<=steps;j++){
      const t=j/steps,v=p.clone().lerp(q,t).addScaledVector(d,.014*Math.sin(t*TAU*1.5)*Math.sin(t*Math.PI)).normalize()
      const h=geo.snap(v.toArray())
      if(h<=1.0001)sea=true
      pts.push(v)
    }
    const road=pts.filter(v=>v.dot(p)<.999977&&v.dot(q)<.999977)
    if(!sea&&road.length>1)geos.push(ribbon(geo,road,age<3?.0024:age<9?.0033:.003,material,.00021).geometry)
    if(age>=9||(!sea&&age>=1)||age>=7){
      const a0=geo.snap(from)+.009,a1=geo.snap(target)+.009
      let curve
      if(age>=9){
        const distance=p.distanceTo(q),flight=[]
        let height=Math.min(.114,.03+distance*.15)
        for(let j=0;j<=steps;j++){
          const t=j/steps,v=p.clone().lerp(q,t).normalize()
          const sin=Math.sin(Math.PI*t)
          if(sin>.067)height=Math.max(height,Math.min(.126,(geo.snap(v.toArray())+.003-mix(a0,a1,t))/sin))
          flight.push(v)
        }
        curve=new T.CatmullRomCurve3(flight.map((v,j)=>v.multiplyScalar(mix(a0,a1,j/steps)+Math.sin(Math.PI*j/steps)*height)))
      }else curve=new T.CatmullRomCurve3(pts.map(v=>v.clone().multiplyScalar(geo.snap(v.toArray())+.006)))
      if(age>=10){
        const pts=curve.getPoints(36)
        for(let n=1;n<pts.length;n++)lines.push(pts[n-1],pts[n])
      }
      routes.push(curve)
    }
  }
  if(geos.length){
    const m=new T.Mesh(mergeGeometries(geos),material)
    for(const geo of geos)geo.dispose()
    m.receiveShadow=true;roads.add(m)
  }else material.dispose()
  if(lines.length){
    const g=new T.BufferGeometry().setFromPoints(lines)
    roads.add(new T.LineSegments(g,new T.LineBasicMaterial({color:age>=12?0x93e9ff:0xffd269,opacity:.23,transparent:true,depthWrite:false})))
  }
  const lights=new T.InstancedMesh(shape(age>=9?'gem':'box'),glow(age>=9?0xffedb3:0xffd086),routes.length)
  lights.frustumCulled=false
  if(routes.length)roads.add(lights)
  else {lights.dispose();lights.material.dispose()}
  const pivot=new T.Object3D(),aim=new T.Vector3()
  pivot.scale.set(.0039,.0042,.0071)
  const update=time=>{
    if(!routes.length||!roads.visible)return
    for(let i=0;i<routes.length;i++){
      const v=(i*.093+time*(.036+i%3*.017))%1
      const curve=routes[i]
      curve.getPoint(v,pivot.position)
      pivot.lookAt(curve.getPoint(Math.min(1,v+.011),aim))
      pivot.updateMatrix()
      lights.setMatrixAt(i,pivot.matrix)
    }
    lights.instanceMatrix.needsUpdate=true
  }
  return {mesh:roads,routes,update}
}
