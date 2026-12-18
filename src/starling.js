import * as T from 'three'
import {Batch,sub,pbr,halo} from './shape.js'
import {TAU} from './core.js'

// Starling faces local +Z. Cross-sections describe the keel, canopy and
// engine shrouds in metres, shared by orbit, the hangar and the ground.
const shapes=new Map()
function skin(name,rings,flat=1,n=24){
  if(shapes.has(name))return shapes.get(name)
  const xyz=[],uv=[],tri=[]
  const curve=x=>Math.sign(x)*Math.abs(x)**flat
  for(const [k,[z,y,w,h]] of rings.entries()){
    for(let i=0;i<n;i++){
      const a=TAU*i/n
      xyz.push(w*curve(Math.cos(a)),y+h*curve(Math.sin(a)),z)
      uv.push(i/n,k/(rings.length-1))
      if(k){
        const j=(i+1)%n,l=(k-1)*n
        tri.push(l+i,l+j,l+n+i,l+n+i,l+j,l+n+j)
      }
    }
  }
  for(let i=1;i<n-1;i++){
    const last=(rings.length-1)*n
    tri.push(0,i+1,i,last,last+i,last+i+1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(tri);g.computeVertexNormals()
  g.userData.shared=true;shapes.set(name,g)
  return g
}
function sweep(name,coordinates,depth,bevel){
  if(shapes.has(name))return shapes.get(name)
  const profile=new T.Shape(coordinates.map(([x,y])=>new T.Vector2(x,y)))
  const g=new T.ExtrudeGeometry(profile,{depth,bevelSegments:3,bevelSize:bevel,bevelThickness:bevel,steps:1})
  g.translate(0,0,-depth/2)
  g.rotateX(-Math.PI/2)
  g.userData.shared=true;shapes.set(name,g)
  return g
}
export function starling(parent,{parked=false,variant=0,detail=true}={}){
  const root=new T.Group(),b=new Batch(),origin=new T.Matrix4()
  root.name='Starling'
  parent.add(root)
  const bone=0xfff2d4,ink=0x142038,slate=0x243851,orange=0xe87329,aqua=0x77f6ff,gold=0xf2b356
  const color=[0x167589,0x9a3550,0x3156af,0x1a8965,0xcd571f][variant%5]
  const accent=variant===4?0x63daed:orange
  const paints=new Map()
  const patch=(geo,c,x=0,y=0,z=0,roughness=.31,metalness=.32)=>{
    const key=[c,roughness,metalness].join('/')
    if(!paints.has(key))paints.set(key,pbr({color:c,roughness,metalness}))
    const node=new T.Mesh(geo,paints.get(key))
    node.position.set(x,y,z);node.castShadow=node.receiveShadow=true;root.add(node)
    return node
  }
  const cyl=(f,x,y,z,w,len,c,m='metal')=>b.add('cyl:24',c,f,x,y,z,w,len,w,[Math.PI*.5,0,0],m)
  const panel=(f,x,y,z,w,h,l,c,t=0,m='metal')=>b.add('box',c,f,x,y,z,w,h,l,t,m)
  const sphere=(f,x,y,z,w,h,d,c,m='metal')=>b.add('sphere:18',c,f,x,y,z,w,h,d,0,m)
  patch(skin('keel',[[-4.62,.08,.94,.59],[-4.2,.13,1.27,.76],[-2.55,.11,1.48,1.05],[-1.15,.05,1.61,1.16],[.15,0,1.6,1.05],[1.5,-.03,1.34,.92],[3,-.06,.965,.72],[4.6,-.075,.57,.47],[5.85,-.11,.239,.219],[6.14,-.1,.055,.056]],.71),bone)
  patch(skin('keel-trim',[[-4.71,-.09,.91,.17],[-2,-.11,1.58,.24],[0,-.18,1.65,.206],[2,-.23,1.24,.177],[5.84,-.17,.22,.035]],.68),color)
  patch(skin('keel-belly',[[-4,-.35,.824,.434],[-1,-.78,1.22,.475],[1,-.65,.98,.416],[4.68,-.346,.33,.204],[6.16,-.111,.018,.045]],.67),ink)
  patch(skin('canopy-base',[[-2.4,.84,.66,.42],[-1.5,.99,1,.72],[0,1.03,1.19,.84],[1.4,.93,.99,.68],[2.88,.54,.655,.334],[3.43,.391,.406,.16],[3.72,.308,.1,.14]]),gold)
  const glass=patch(skin('canopy',[[-1.87,1,.689,.397],[-1.34,1.21,1,.618],[-.6,1.27,1.13,.778],[.14,1.21,1.14,.814],[1.16,1.081,1,.73],[2.37,.768,.704,.444],[3.29,.465,.34,.207],[3.48,.444,.12,.07]]),0x11536b,0,0,0,.105,.49)
  glass.material.emissive.set(0x073b4f);glass.material.emissiveIntensity=.45
  // Raised bands, separate fairing and dorsal spine.
  patch(skin('canopy-back',[[-2.64,.767,.37,.53],[-1.81,1.06,.94,.75],[-1.37,1.2,1.051,.764],[-1.21,1.21,1.058,.769]]),color)
  patch(skin('canopy-brace',[[.02,1.24,1.172,.823],[.105,1.24,1.17,.821]]),gold)
  patch(skin('nose-tip',[[4.56,-.075,.59,.477],[5.79,-.092,.286,.263],[6.15,-.108,.1,.09]]),accent)
  patch(skin('spine',[[-5.14,.8,.13,.18],[-4.1,1.145,.373,.36],[-2.47,1.24,.444,.415],[-1.72,1.53,.38,.31]]),color)
  cyl(origin,0,.161,-4.58,1.51,.77,slate)
  cyl(origin,0,.161,-4.99,1.18,.111,ink)
  cyl(origin,0,.161,-5.055,.91,.045,aqua,'shine')
  const wing=sweep('wing',[[.84,-2.13],[2.03,-1.85],[5.76,1.17],[6.38,2.3],[6.31,2.86],[3.48,2.54],[1.04,3.62]],.23,.081)
  const band=sweep('wing-band',[[1.99,-1.76],[2.49,-1.36],[5.74,1.26],[6.24,2.46],[6.19,2.76],[5.78,2.72],[5.36,1.62],[2.33,-.62]],.063,.021)
  const rudder=sweep('rudder',[[0,-1.14],[.32,-.93],[1.68,1.238],[1.69,1.79],[.04,1.47]],.15,.061)
  const nacelle=skin('nacelle',[[-4,.06,.728,.743],[-3.81,.04,.817,.821],[-2.86,.012,.885,.904],[-1.54,0,.81,.817],[-.41,-.02,.69,.66],[.13,0,.61,.58]],.86)
  for(const s of [-1,1]){
    const side=sub(origin,s*3.14,.045,-.47)
    const edge=patch(wing,bone);edge.scale.x=s
    const stripe=patch(band,color,0,.19);stripe.scale.x=s
    const fin=patch(rudder,color,s*3.18,.56,-2.96)
    fin.rotation.z=s*1.19
    if(s<0)fin.scale.x=-1
    patch(nacelle,bone,3.14*s,.045,-.47)
    for(const [z,r,w,c] of [[-4.19,1.35,.73,slate],[-4.56,1.48,.19,gold],[-4.79,1.34,.32,ink],[-4.96,1.119,.06,aqua],[-3.54,1.765,.41,accent],[-3.21,1.81,.115,slate],[-3.02,1.823,.095,gold],[-.63,1.474,.27,color],[-.2,1.367,.47,color],[.068,1.29,.151,gold],[.161,1.125,.07,ink],[.203,.847,.045,slate],[.24,.6,.06,ink],[.276,.399,.035,aqua]]){
      cyl(side,0,0,z,r,w,c,c===aqua?'shine':'metal')
    }
    panel(side,0,.776,-1.82,.52,.25,2.461,color,[.106,0,0])
    panel(side,0,.925,-1.767,.299,.04,1.99,gold,[.106,0,0])
    cyl(side,0,.915,-2.97,.21,1.56,slate)
    if(detail){
      for(let i=0;i<21;i++){
        const t=i*TAU/21
        panel(side,Math.sin(t)*.69,Math.cos(t)*.69,-4.26,.092,.18,.46,ink,[0,0,-t])
      }
      for(let i=0;i<7;i++){
        panel(side,.81*s,-.24+.083*i,-2.611,.12,.063,.784,slate,[0,.15*s,0])
        panel(origin,.72*s,.908,-2.52-.186*i,.432,.074,.095,slate,[0,0,-.39*s])
      }
      panel(origin,.902*s,-.22,3.19,.125,.29,1.78,color,-s*.235)
      sphere(origin,1.172*s,.12,2.079,.123,.23,.37,0xfff4c9,'shine')
      panel(origin,1.56*s,.08,0,.23,.294,2.14,slate,-s*.14)
      panel(origin,4.61*s,.176,-1.69,1.029,.083,.242,gold,-s*.45)
      panel(origin,4.85*s,.192,-2.06,1.31,.094,.119,color,-s*.36)
      panel(origin,1.494*s,.359,-.363,.31,.167,1.65,accent,s*.061)
    }
    const tip=sub(origin,6.04*s,.097,-1.957,-s*.096)
    sphere(tip,0,0,0,.681,.534,2.78,color)
    cyl(tip,0,.092,.75,.263,1.79,gold)
    sphere(tip,0,.092,1.64,.214,.211,.246,s<0?0xff6d41:0x85fcef,'shine')
    if(!parked){
      const flare=halo(0x78e9ff,4.2,.59)
      flare.position.set(3.14*s,.045,-5.56);root.add(flare)
      b.add('cone:16',0x89faff,side,0,.051,-6.148,.811,2.56,.811,[-Math.PI/2,0,0],'shine')
    }
  }
  if(parked)for(const [x,z] of [[0,3.33],[-2.74,-2.391],[2.74,-2.391]]){
    const f=sub(origin,x,-1.52,z)
    panel(f,0,.374,0,.475,1.043,.52,ink,[.24,0,0])
    panel(f,0,-.121,-.204,.292,.818,.33,slate,[-.23,0,0])
    for(const s of [-1,1]){
      b.add('cyl:14',slate,f,s*.29,.07,.191,.139,1.166,.139,[.38,0,0],'metal')
      b.add('cyl:14',gold,f,s*.29,.211,.226,.186,.394,.186,[.38,0,0],'metal')
    }
    panel(f,0,-.445,0,.96,.137,1.46,slate)
    panel(f,0,-.566,0,1.01,.138,1.566,ink)
    panel(f,0,-.435,.738,.77,.081,.048,accent)
  }
  b.finish(root)
  return root
}
