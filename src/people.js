import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TAU, CIVS, pick, rand } from './core.js'
import { pbr, dispose } from './shape.js'

// Geometry keeps its indices through the merge. Each actor owns its pose
// and colours, while all joints share a single PBR material.
const paint=pbr({vertexColors:true,roughness:.74})
paint.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
    'float bounceLight=pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.2);',
    'outgoingLight+=vec3(.92,.61,.31)*bounceLight*.18*smoothstep(-.65,.6,normal.y);',
    'outgoingLight=mix(outgoingLight,outgoingLight*vec3(.98,.96,1.)+vec3(.012,.008,.022),.5);',
    '#include <opaque_fragment>'
  ].join('\n'))
}
paint.userData.shared=true
const spheres=new Map()
const transform=new T.Matrix4(),angles=new T.Euler(),scale=new T.Vector3()

// Each painted joint is a single draw call. Surface profiles are in units of
// character height. Soft shoulders, round features and fabric folds remain
// visible all the way down to the walking camera.
export class Sculpt {
  constructor(){this.bits=[]}
  part(geometry,color,x,y,z,rot=[0,0,0],w=1,h=1,d=1){
    const g=geometry
    g.deleteAttribute('uv')
    if(w!==1||h!==1||d!==1||x||y||z||rot[0]||rot[1]||rot[2]){
      transform.makeRotationFromEuler(angles.set(rot[0],rot[1],rot[2],'YZX'))
      transform.scale(scale.set(w,h,d)).setPosition(x,y,z)
      g.applyMatrix4(transform)
    }
    const rgb=new T.Color(color), count=g.attributes.position.count
    const col=new Float32Array(count*3)
    for(let i=0;i<count;i++)rgb.toArray(col,i*3)
    g.setAttribute('color',new T.BufferAttribute(col,3))
    this.bits.push(g)
  }
  oval(col,x,y,z,rx,ry,rz,rot,segments=12){
    let unit=spheres.get(segments)
    if(!unit){
      unit=new T.SphereGeometry(1,segments,Math.max(6,segments*.66|0))
      spheres.set(segments,unit)
    }
    const g=new T.BufferGeometry()
    g.setIndex(unit.index)
    g.setAttribute('position',unit.attributes.position.clone())
    g.setAttribute('normal',unit.attributes.normal.clone())
    this.part(g,col,x,y,z,rot,rx,ry,rz)
  }
  stroke(col,coords,width,sides=6){
    const curve=new T.CatmullRomCurve3(coords.map(c=>new T.Vector3(...c)))
    this.part(new T.TubeGeometry(curve,Math.max(5,coords.length*2),width,sides,false),col,0,0,0)
  }
  // A loft along a curved spine gives hair, ears and tails a tapered
  // silhouette. The section stays elliptical in the transported frame.
  tuft(col,coords,radii,depth=.62,sides=7){
    const path=new T.CatmullRomCurve3(coords.map(p=>new T.Vector3(...p)))
    const n=coords.length*2,points=path.getPoints(n),frames=path.computeFrenetFrames(n,false)
    const pos=[],idx=[]
    for(let i=0;i<=n;i++){
      const j=i*(radii.length-1)/n,k=Math.floor(j),radius=radii[k]+((radii[k+1]??radii[k])-radii[k])*(j-k)
      for(let l=0;l<sides;l++){
        const a=l*TAU/sides
        const p=points[i].clone().addScaledVector(frames.normals[i],Math.sin(a)*radius).addScaledVector(frames.binormals[i],Math.cos(a)*radius*depth)
        pos.push(p.x,p.y,p.z)
        if(i>0){
          const u=i*sides+l,v=i*sides+(l+1)%sides
          idx.push(u-sides,u,v,v,v-sides,u-sides)
        }
      }
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setIndex(idx)
    g.computeVertexNormals()
    this.part(g,col,0,0,0)
  }
  cloth(col,profile,depth=.8,folds=0){
    const g=new T.LatheGeometry(profile.map(([y,r])=>new T.Vector2(r,y)),28)
    const pos=g.attributes.position
    if(folds) {
      for(let i=0;i<pos.count;i++){
        const x=pos.getX(i),z=pos.getZ(i),a=Math.atan2(z,x)
        const m=1+folds*(Math.sin(a*8)+.42*Math.cos(a*15))
        pos.setXYZ(i,x*m,pos.getY(i)+folds*.07*Math.sin(a*8),z*m)
      }
      g.computeVertexNormals()
    }
    this.part(g,col,0,0,0,[0,0,0],1,1,depth)
  }
  finish(parent,x=0,y=0,z=0){
    const g=mergeGeometries(this.bits)
    const mesh=new T.Mesh(g,paint)
    mesh.position.set(x,y,z)
    mesh.castShadow=true;mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
}

const clothes=[[0xb84423,0xf5ac43,0x236c72],[0x286479,0x4a9c9d,0xce6b31],[0x957339,0xf0dba2,0x70432d],[0x814476,0xb36ab1,0x27426a],[0x447257,0x96b050,0x704236],[0xb8682c,0xdf943b,0x274e64]]
const leather=0x643a24,gold=0xffc156,linen=0xffe4b2,stitch=0xf0c16b
function head(parent,i,k,owner,age,skin,hair,child){
  const b=new Sculpt(),eyes=new Sculpt(),lids=new Sculpt()
  const femme=i%2===0
  const hi=new T.Color(hair).multiplyScalar(1.54)
  const ink=0x281b27,iris=owner?pick([0x7254e2,0x2992a0,0xe68858],k):i===0?0x218276:i===1?0x957137:pick([0x368f9c,0x875032,0x7284b6,0x608c52,0xa76130,0x965c91],k>>>1)
  const glint=new T.Color(iris).lerp(new T.Color(0xb3fdfa),.48)
  const cheek=new T.Color(skin).lerp(new T.Color(0xd64a35),.31)
  const lips=new T.Color(skin).multiplyScalar(.32)
  const skull=new T.SphereGeometry(1,30,24),vertices=skull.attributes.position
  for(let j=0;j<vertices.count;j++){
    const x=vertices.getX(j),y=vertices.getY(j),z=vertices.getZ(j),chin=Math.max(0,-y)
    vertices.setXYZ(j,x*(1-.23*chin*chin),y,z+chin*.31+Math.max(0,z)*chin*.092)
  }
  skull.computeVertexNormals()
  b.part(skull,skin,0,.009,0,[0,0,0],.149,.176,.14)
  const paint=b.bits[0].attributes,temp=new T.Color()
  for(let j=0;j<paint.position.count;j++){
    const x=Math.abs(paint.position.getX(j)),y=paint.position.getY(j)
    const amount=Math.exp(-(((x-.08)/.038)**2+((y+.053)/.023)**2))
    if(paint.position.getZ(j)<.04)continue
    temp.set(skin).lerp(cheek,amount*.94)
    paint.color.setXYZ(j,temp.r,temp.g,temp.b)
  }
  for(const s of [-1,1]){
    b.oval(skin,.147*s,-.015,0,.032,.047,.021)
    b.oval(cheek,.152*s,-.013,.013,.018,.028,.01)
    const tilt=[0,s*.34,s*.083],x=.059*s
    eyes.oval(0xfff1dd,x,-.008,.133,.036,.028,.009,tilt,16)
    eyes.oval(ink,x,-.009,.143,.023,.030,.006,tilt,14)
    eyes.oval(iris,x,-.01,.146,.02,.026,.006,tilt,16)
    eyes.oval(glint,x,-.02,.149,.017,.014,.005,tilt)
    eyes.oval(0x201c2a,x,-.005,.152,.012,.021,.004,tilt)
    eyes.oval(0xfffdf8,x-.007,.006,.157,.0079,.008,.003)
    eyes.oval(0xffffff,x+.007,-.021,.156,.0039,.004,.002)
    eyes.tuft(ink,[[s*.024,.002,.149],[s*.044,.018,.151],[s*.07,.021,.142],[s*.091,.016,.129],[s*.107,.023,.118]],[.001,.0045,.0058,.004,.0002],.93)
    eyes.stroke(ink,[[s*.033,.009,.148],[s*.062,.021,.143],[s*.091,.014,.127]],.0034)
    lids.stroke(ink,[[s*.029,-.01,.146],[s*.057,-.018,.144],[s*.089,-.007,.123]],.0039)
    b.stroke(hair,[[s*.032,.044,.134],[s*.062,.052,.124],[s*.09,.045,.106]],.0039)
    if(femme)b.oval(gold,.153*s,-.061,.012,.0095,.014,.01)
  }
  b.oval(skin,0,-.041,.153,.011,.017,.011)
  b.stroke(lips,[[-.024,-.078,.144],[0,-.084,.145],[.024,-.078,.144]],.0029)
  if(owner>0) {
    const tone=new T.Color(CIVS[owner].color).multiplyScalar(.59)
    b.oval(tone,0,.104,-.043,.173,.128,.184)
    for(let s of [-1,1]){
      if(owner===2||owner===8) {
        b.stroke(tone,[[s*.09,.158,0],[s*.11,.221,.008],[s*.178,.285,.035]],.012)
        b.oval(owner===2?0xffd7ae:0xc4ffaf,s*.179,.288,.033,.032,.038,.032)
        b.oval(tone,s*.169,.028,-.029,.115,.049,.027,[-.08,0,s*.65])
      }else if(owner===3||owner===5||owner===7) {
        for(let j=0;j<3;j++)b.oval(j===1?tone:CIVS[owner].color,s*(.116+.017*j),.038+.047*j,-.09+.029*j,.056,.118-.021*j,.033,[.18+j*.05,.15,-s*(1.16-.123*j)])
        b.oval(gold,s*.106,.069,.106,.015,.016,.011)
        if(owner===7)b.oval(tone,0,.176,-.051,.047,.135,.102,[.14,0,0])
      }else{
        b.oval(tone,s*.14,.127,-.02,.049,.142,.036,[.31,.15,-s*.48])
        b.oval(gold,s*.196,.239,.01,.023,.027,.02)
        if(owner===4)for(let j=0;j<3;j++)b.oval(0xf1defe,s*(.068+.017*j),-.079+.013*j,.124-.009*j,.007,.007,.008)
      }
      b.stroke(gold,[[s*.017,.096,.126],[s*.052,.076,.144],[s*.088,.092,.126]],.007)
    }
  } else {
    b.oval(hair,0,.052,-.047,.166,.16,.158,undefined,20)
    for(let s of [-1,1]){
      b.oval(hair,s*.123,.075,.017,.046,.108,.092,[.24,0,s*.24])
      b.oval(hi,s*.129,.054,.069,.031,.08,.043,[.06,.14,s*.31])
    }
    if(femme) {
      b.oval(hair,0,-.004,-.116,.173,.176,.098)
      b.oval(hi,-.074,.129,.082,.102,.056,.082,[.1,-.43,.53])
      b.oval(hair,.054,.133,.086,.119,.061,.082,[.05,.39,-.57])
      if(i===0||k%3===0){
        b.oval(hair,-.039,.22,-.07,.093,.088,.081)
        b.oval(hi,-.079,.232,-.043,.05,.056,.057)
      }else if(k%3===1){
        for(const s of [-1,1]){
          b.oval(hair,s*.144,.146,-.038,.079,.078,.082)
          b.oval(hi,s*.165,.171,-.003,.043,.04,.048)
          b.oval(gold,s*.132,.096,.029,.037,.018,.044,[0,0,s*.45])
        }
      }else {
        b.oval(hair,0,-.092,-.146,.138,.188,.092)
        for(const s of [-1,1])b.oval(hi,s*.129,-.07,-.085,.05,.154,.072,[-.09,0,s*.106])
      }
      b.stroke(0xf2a448,[[-.157,.072,.058],[-.099,.139,.088],[0,.179,.079],[.108,.144,.05],[.163,.064,.033]],.012)
      if(i===0||k%3===0){for(let j=0;j<4;j++)b.oval(j%2?hair:hi,.124+.012*Math.sin(j*3),-.064-.043*j,-.069+.043*j,.032-.003*j,.037,.035)
      b.oval(stitch,.124,-.203,.069,.025,.019,.025)}
      for(let j=0;j<4;j++)b.oval(linen,-.135+.021*Math.cos(j*1.57),.101+.021*Math.sin(j*1.57),.107,.019,.017,.013)
      b.oval(gold,-.135,.101,.121,.014,.014,.011)
    } else {
      for(let j=0;j<8;j++){
        const a=j*TAU/8
        b.oval(j%3===0?hi:hair,.107*Math.sin(a),.121+.035*rand(k,j),.1*Math.cos(a),.062,.056,.079,[0,a,-.46])
      }
      b.oval(hair,-.057,.112,.128,.08,.044,.042,[0,-.16,.54])
      b.oval(hi,.046,.148,.124,.078,.051,.04,[.13,.3,.06])
      if(i!==1&&k%5===1) {
        b.oval(hair,.024,.2,-.006,.106,.077,.113,[-.19,.08,-.1])
        b.oval(hi,-.04,.176,.067,.091,.068,.108,[.07,.187,-.38])
      }
      if(!child&&(i===1||k%3===0)) {
        b.oval(hair,0,-.115,.025,.112,.066,.085)
        for(const s of [-1,1])b.oval(hair,s*.095,-.091,.036,.038,.064,.026,[.01,0,-s*.56])
      }
    }
  }
  if(!owner){
    const shadow=new T.Color(hair).multiplyScalar(.73)
    const sheen=new T.Color(hair).lerp(new T.Color(0xffcc9a),.175)
    for(let j=-4;j<=4;j++){
      const d=j*.028,x=d+Math.sin(j*.59+k%4)*.024
      const z=.167-d*d*2.57
      const y=(femme?.044:.056)+rand(k,j,80)*.04-.02*Math.abs(j/4)
      const path=[[d*.35,.192,.012],[d*.81,.162,z*.76],[d,.109,z],[x,y,z-.005],[x+.016,y-.019,z-.017]]
      b.tuft(j%3===1?hi:j%3===0?hair:shadow,path,[.009,.029,.024,.013,.0001],.78)
      if(j%2===0)b.stroke(sheen,[[d*.88,.145,z*.877],[d*.966,.129,z+.006],[d,.108,z+.013]],.00194,4)
    }
    for(const s of [-1,1]){
      const y=femme?-.142:-.067
      b.tuft(hair,[[.11*s,.13,.058],[.146*s,.063,.071],[.141*s,-.019,.066],[.137*s,y,.038]],[.024,.035,.021,.0005])
      for(let j=0;j<5;j++){
        const x=s*(.067+.022*j)
        b.tuft(j%2?hair:hi,[[.67*x,.158,-.08],[x,.052,-.185+j*.016],[x*1.11,-.052,-.157+j*.017],[x*1.05,y-.07*rand(k,48,j),-.119+j*.014]],[.014,.049,.037,.0005])
      }
      if(femme&&k%4!==0)b.tuft(hair,[[s*.09,.09,-.091],[s*.112,-.11,-.165],[s*.064,-.24,-.133],[s*.111,-.332,-.189]],[.038,.061,.042,.001])
    }
  }
  if(age>=12) {
    b.stroke(0xd4e8ef,[[-.167,0,-.016],[-.156,.148,-.017],[0,.227,-.039],[.156,.148,-.017],[.167,0,-.016]],.018)
    for(const s of [-1,1])b.oval(0x4ac9cd,s*.164,-.011,0,.027,.05,.05)
  }
  const face=b.finish(parent,0,child?.808:.813,.011)
  face.scale.setScalar(child?.844:.683)
  const openEyes=eyes.finish(face),closedEyes=lids.finish(face)
  closedEyes.visible=false
  face.userData={openEyes,closedEyes,offset:rand(k,64)*4.8}
  return face
}
// Only these milestones change the mesh. Occupations and routines still
// receive the exact age in the settlement simulation.
export const outfit=age=>age>=12?12:age>=4?4:age>=2?2:0
export function person(i,k,owner,age,child=false) {
  const actor=new T.Group(),body=new T.Group(),torso=new T.Group()
  actor.add(body);body.add(torso)
  const skin=owner?CIVS[owner].color:i===0?0xde955d:i===1?0xba7049:pick([0xb97146,0xf1ba82,0x854930,0xe4a66e,0x734027],k)
  const hair=i===0?0x813513:i===1?0x392119:pick([0x371f2c,0x51322b,0x913927,0x27263a,0xdba665,0x77658c,0x396277,0xe9ceb1],k>>>6)
  const flightSuits=[[0xc5dae1,0x486683,0x3adcc9],[0xf1e0b7,0xb66137,0xf8a648],[0xabbdde,0x42598b,0x58deee],[0xb7a9d4,0x504877,0xf5a3e7],[0x98d2be,0x326a71,0xcbf293],[0xe4c2c4,0x624462,0xfe7666]]
  const choice=age>=12?flightSuits:clothes
  const [cloth,trim,scarf]=choice[i<2?i:(k>>>12)%choice.length]
  const femme=i%2===0
  const b=new Sculpt(),arms=[],legs=[],shins=[],hands=[]
  b.oval(skin,0,.672,0,.038,.066,.041)
  b.cloth(cloth,[[.286,0],[.291,.129],[.345,.119],[.45,.089],[.544,.112],[.602,.14],[.631,.115],[.666,.049],[.664,.0]],.73,.029)
  if(femme){
    b.cloth(cloth,[[.224,.017],[.22,.155],[.251,.15],[.438,.092]],.812,.048)
    b.cloth(trim,[[.23,.157],[.252,.155]],.82,.048)
    b.cloth(stitch,[[.258,.1512],[.264,.15]],.821,.048)
  }else{
    b.cloth(trim,[[.29,.132],[.313,.133]],.8,.027)
    b.cloth(scarf,[[.318,.129],[.33,.128]],.8,.027)
  }
  if(age>=12){
    b.cloth(trim,[[.387,.111],[.439,.107]],.84)
    b.oval(0xc2eff9,0,.417,.088,.044,.028,.012)
    b.oval(scarf,0,.417,.096,.028,.017,.009)
    b.oval(trim,0,.515,-.098,.09,.119,.044)
    b.oval(0x39475b,0,.534,-.131,.075,.074,.025)
    b.oval(scarf,0,.539,-.152,.051,.035,.012)
    for(let j=0;j<3;j++)b.oval(j===0?gold:scarf,-.039+j*.021,.514,.089,.008,.021,.008)
  }else{
    b.cloth(leather,[[.407,.104],[.449,.102]],.831)
    b.oval(gold,0,.432,.086,.026,.021,.007)
    b.oval(leather,0,.432,.091,.015,.012,.006)
    b.stroke(leather,[[.101,.629,.05],[.04,.561,.092],[-.025,.5,.085],[-.096,.406,.06]],.016)
    b.oval(0x97572e,-.111,.372,.054,.05,.064,.039,[.01,-.3,-.1])
    b.oval(0xb57638,-.111,.397,.072,.049,.031,.031)
    b.oval(stitch,-.111,.383,.104,.009,.009,.008)
  }
  b.cloth(scarf,[[.56,.098],[.584,.147],[.607,.162],[.638,.125],[.65,.08],[.684,.074],[.682,.039]],.81,.025)
  b.cloth(trim,[[.58,.149],[.591,.154]],.83,.025)
  b.oval(gold,.068,.602,.111,.019,.019,.012)
  // Silver clasps, a split collar and a two-tone hem read at street scale.
  for(const s of [-1,1]){
    b.stroke(age>=12?scarf:gold,[[s*.074,.65,.065],[s*.058,.611,.132],[0,.577,.127]],.0048)
    if(age<12){
      b.tuft(scarf,[[s*.058,.638,-.076],[s*.106,.577,-.128],[s*.106,.45,-.119],[s*.132,.285,-.153]],[.028,.061,.057,.007],.293)
      b.stroke(stitch,[[s*.058,.659,.022],[s*.103,.628,.047],[s*.141,.592,.019]],.004)
      for(let j=0;j<5;j++)b.oval(gold,s*(.025+j*.018),.335,.096-j*.006,.005,.005,.004,undefined,6)
    }
  }
  b.finish(torso)
  torso.scale.set(child?.96:.88,1,.95)
  for(const s of [-1,1]) {
    const leg=new Sculpt()
    leg.oval(age<2?0x815239:0x394455,0,-.089,0,.057,.136,.059)
    const thigh=leg.finish(body,s*.056,.43,0)
    thigh.scale.set(.896,1.167,.94)
    legs.push(thigh)
    const boot=new Sculpt()
    boot.oval(age<4?skin:leather,0,-.073,.002,.039,.106,.041)
    boot.oval(leather,0,-.126,0,.046,.061,.046)
    boot.oval(leather,0,-.16,.024,.052,.037,.08)
    boot.oval(0x39291d,0,-.183,.026,.052,.015,.082)
    boot.oval(0xbc7442,0,-.095,0,.048,.015,.05)
    shins.push(boot.finish(thigh,0,-.17,0))
    const a=new Sculpt()
    a.oval(skin,0,-.075,0,.043,.097,.046)
    a.oval(trim,0,-.041,0,.058,.079,.061)
    a.oval(cloth,0,-.094,0,.051,.023,.054)
    const arm=a.finish(torso,s*.14,.589,0)
    arm.scale.set(.91,1.108,.91)
    arm.rotation.z=s*.16
    arms.push(arm)
    const palm=new Sculpt()
    palm.oval(skin,0,-.056,0,.036,.087,.038)
    palm.oval(leather,0,-.085,0,.039,.026,.04)
    palm.oval(skin,0,-.137,.004,.038,.048,.038)
    palm.oval(skin,-s*.023,-.13,.027,.02,.028,.017)
    for(let j=0;j<4;j++)palm.oval(skin,(j-1.5)*.013,-.171,.011,.0081,.026-Math.abs(j-1.5)*.003,.014,[.21,0,0],8)
    hands.push(palm.finish(arm,0,-.14,0))
  }
  const face=head(torso,i,k,owner,age,skin,hair,child)
  actor.userData={i,body,arms,legs,shins,hands,face,torso}
  return actor
}
export function stride(actor,t,speed,phase) {
  const {body,arms,legs,shins,hands,face,torso,i}=actor.userData
  const a=t*6.55+i*2.36
  const {openEyes,closedEyes,offset}=face.userData
  const blink=(t+offset)%4.91<.13
  closedEyes.visible=blink;openEyes.visible=!blink
  const gather=Math.sin(phase*Math.PI*2)**4*(1-speed)
  body.position.y=Math.abs(Math.sin(a))*.022*speed-.008*speed
  torso.rotation.x=.015+.082*speed+.32*gather
  torso.position.z=-Math.sin(torso.rotation.x)*.41
  torso.position.y=.044+(1-Math.cos(torso.rotation.x))*.41
  torso.rotation.y=Math.sin(a)*.081*speed
  face.rotation.y=Math.sin(t*1.54+i)*(.1+.17*(1-speed))
  face.rotation.x=Math.sin(a*.5)*.044+.065-.056*speed
  for(let j=0;j<2;j++){
    const theta=a+j*Math.PI
    const s=Math.sin(theta),c=Math.cos(theta)
    const gait=s*.413*speed
    legs[j].rotation.x=gait
    shins[j].rotation.x=.69*Math.max(0,-c)*speed
    arms[j].rotation.x=-gait-.04-.34*gather
    hands[j].rotation.x=-.27-.18*speed-.4*gather
  }
}
