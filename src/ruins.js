import * as T from 'three'
import {TAU,clamp,hash,rng,rand,pick} from './core.js'
import {Batch,sub,shape,pbr,glow,halo,dispose} from './shape.js'
import {burning,damageLevel} from './damage.js'

// Broken structures are made in the same local frame as the originals.
// Continuous walls split into panels. A missing corner exposes the floors,
// then, at greater losses, only the jambs and foundations remain.
export function wreck(b,root,h,distant=false) {
  const d=h.damage,level=damageLevel(d)||3,r=rng(d?.seed||h.k)
  const sign=r()<.5?1:-1
  const f=sub(root,h.x,0,h.z,h.a)
  const tall=['highrise','tower','hall','port','mill','reservoir'].includes(h.kind)
  const modern=['highrise','habitat','port','reservoir'].includes(h.kind)
  const bldg=h.kind!=='field'
  const wall=new T.Color(modern?0xa3b4bf:h.wall).multiplyScalar([1,.72,.46,.22][level])
  const roof=new T.Color(h.roof).multiplyScalar(.71)
  const iron=modern?0x475560:0x593221,char=0x302426
  const floors=tall?Math.max(2,h.floors||3):h.floors||1
  const standing=level===3?0:level===2?Math.max(1,Math.floor(floors*.46)):floors
  b.add('cyl:12',0x553a2a,f,0,.036,0,8.64,.11,7.93,.21)
  b.add('box',0x3f3734,f,0,.19,0,6.48,.32,5.68)
  if(bldg){
    for(let j=0;j<standing;j++){
      const y=.28+j*2.98
      const width=level===2?2.4:4.34
      b.add('box',wall,f,-sign*(3-width/2),y+1.41,-2.57,width,2.83,.31)
      b.add('box',wall,f,-sign*2.87,y+1.4,-.12,.32,2.81,5.25)
      b.add('box',wall,f,-sign*1.99,y+1.36,2.48,2.05,2.72,.314)
      if(!distant){
        b.add('box',iron,f,-sign*1.87,y+1.48,2.653,1.35,1.42,.11)
        b.add('box',char,f,-sign*1.87,y+1.44,2.718,1.153,1.24,.03)
        b.add('box',char,f,-sign*2.91,y+1.61,2.597,.19,3.33,.19,[0,0,.06])
        b.add('box',iron,f,-sign*.75,y+1.35,2.53,.16,2.8,.16,[.08,0,.11*sign])
        for(let i=0;i<4;i++)b.add('box',i%2?char:iron,f,-sign*1.29,y+2.91,i*1.38-2.12,3.11+r()*1.68,.19,.21,[0,.025,.096*sign*r()])
      }
      if(j<standing-1||tall)b.add('box',wall,f,-sign*(2.97-width/2),y+2.92,-.06,width,.19,5.5)
    }
    if(level===1&&!tall){
      b.add('box',roof,f,-sign*1.63,standing*3+1.1,0,3.97,.29,6.24,[0,0,sign*.49])
      b.add('box',char,f,-sign*.17,standing*3+1.58,-.97,.24,.21,4.37,[0,.071,sign*.41])
      for(let i=0;i<4;i++)b.add('box',roof,f,sign*(1.13+r()),.77+r()*.8,i*.4-1.9,2.7,.19,.62,[r()*.3,0,sign*.86])
    }
    for(let i=0;i<(distant?2:7);i++){
      const a=r()*TAU,ht=.64+r()*(level===3?1.43:2.24)
      b.add('box',i%2?char:iron,f,Math.sin(a)*2.62,ht*.46,Math.cos(a)*2.33,.26,ht,.37,[r()*.67,0,sign*r()*.48],modern?'metal':'matte')
    }
  }
  for(let i=0;i<(distant?5:bldg?35:19);i++){
    const a=r()*TAU,dist=r()*4.75,sz=.28+r()*(bldg?.95:.53)
    const color=pick([wall,0x594337,roof,0x322929,0x816659,iron],Math.floor(r()*6))
    b.add(i%4?'box':'rock',color,f,Math.sin(a)*dist,(dist<2.9?.29:.05)+sz*.24+r()*.05,Math.cos(a)*dist,
      sz*(i%5===0?2.52:1.15),sz*.55,sz*.8,[r()*.55,a,r()*.82-.41])
  }
  if(d&&d.loss<d.initial&&!distant){
    for(const x of [-3.3,3.3]){
      for(const z of [-3,3])b.add('cyl:7',0xc99768,f,x,1.7,z,.19,3.4,.19)
      for(const y of [1.5,3.08])b.add('box',0xe9b461,f,x,y,0,.41,.16,6.26)
    }
    b.add('box',0xf2b977,f,0,3.13,3.15,6.95,.19,.77)
  }
}

// Emissive flame tongues and embers. Charred debris is solid PBR geometry.
// Pressurized fires in orbit shed bright fragments instead of rising smoke.
const pivot=new T.Object3D(),tmp=new T.Matrix4()
function flameShape(){
  const g=new T.SphereGeometry(.5,11,10)
  const p=g.attributes.position,c=[]
  const gold=new T.Color(0xfff398),orange=new T.Color(0xff6b10)
  for(let i=0;i<p.count;i++){
    const v=p.getY(i)+.5,w=1.16-v*.87
    p.setXYZ(i,p.getX(i)*w+Math.sin(v*6.56)*v*.14,p.getY(i),p.getZ(i)*w+Math.cos(v*5.16)*v*.11)
    const rgb=gold.clone().lerp(orange,v**1.86)
    c.push(rgb.r,rgb.g,rgb.b)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(c,3))
  g.computeVertexNormals()
  return g
}
export class FireField{
  constructor(parent,sources,space=false){
    this.root=new T.Group();parent.add(this.root)
    this.space=space
    this.sources=sources
    const parts=this.parts=[]
    const make=(type,material,count)=>{
      const mesh=new T.InstancedMesh(typeof type==='string'?shape(type):type,material,count*sources.length)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false
      this.root.add(mesh)
      parts.push(mesh)
      return mesh
    }
    const geo=space?'gem':flameShape()
    const flames=make(geo,new T.MeshBasicMaterial({color:0xffffff,vertexColors:!space}),12)
    const embers=make('gem',glow(0xffcc5a),9)
    const clouds=!space&&make('ico:1',pbr({transparent:true,opacity:.34,depthWrite:false,roughness:1}),8)
    if(space)make('box',pbr({color:0xb3aaa2,metalness:.54,roughness:.48}),8)
    const gold=new T.Color()
    this.lights=[]
    for(let i=0;i<sources.length;i++){
      const {frame,seed,size}=sources[i]
      for(let j=0;j<12;j++)flames.setColorAt(i*12+j,gold.set(j%3===0?0xff8c31:j%3===1?0xffd565:0xffffc8))
      for(let j=0;j<8;j++)if(clouds)clouds.setColorAt(i*8+j,gold.set(j%2?0x463938:0x5e5553))
      if(i<18){
        const h=halo(0xff6417,size*10,.75)
        h.position.set(0,.96*size,0).applyMatrix4(frame)
        h.scale.multiplyScalar(new T.Vector3().setFromMatrixScale(frame).x)
        this.root.add(h);this.lights.push(h)
      }
    }
    this.update(0)
  }
  update(time){
    const [flames,embers,clouds]=this.parts
    for(let i=0;i<this.sources.length;i++){
      const {frame,size:s,seed}=this.sources[i]
      const t=time+(seed%490)*.22
      const slot=(mesh,index,x,y,z,w,h,d,rx,ry,rz)=>{
        pivot.position.set(x*s,y*s,z*s)
        pivot.scale.set(w*s,h*s,d*s)
        pivot.rotation.set(rx,ry,rz)
        pivot.updateMatrix()
        mesh.setMatrixAt(index,tmp.multiplyMatrices(frame,pivot.matrix))
      }
      if(this.lights[i])this.lights[i].material.opacity=.74+Math.sin(t*7.3)*.17
      for(let j=0;j<4;j++){
        const a=j*2.399+t*.37,x=j?Math.sin(a)*.72:0,z=j?Math.cos(a)*.72:0
        const h=(j?1.53:2.41)+.51*Math.sin(t*6.7+j*15)+.37*Math.cos(t*11+j)
        for(let k=0;k<3;k++){
          const w=(1.13-k*.173)*(j?.84:1)
          slot(flames,i*12+j*3+k,x+.16*Math.cos(a)*k,h*(.45-.067*k),z+.156*k,w,h*(1-.117*k),w,.22*Math.sin(t*4.5+j),a,.24*Math.cos(t*6+j))
        }
      }
      for(let j=0;j<9;j++){
        const a=j*2.399+t*.18,v=(t*.71+j*.3328+j*.109)%1,r=.24+v*(this.space?4.28:1.29)
        slot(embers,i*9+j,Math.sin(a)*r,v*4.88,Math.cos(a)*r,.09,.22*(1-v),.083,a,0,.37)
      }
      for(let j=0;j<8;j++){
        const a=j*2.399,v=(t*(this.space?.084:.231)+j/8)%1
        if(this.space){
          const r=1.1+v*6.4,w=(j%3)*.12+.14
          slot(clouds,i*8+j,Math.sin(a)*r,Math.cos(a*5)*r,Math.cos(a)*r,w*.76,w*.42,w*1.96,a+t,t*.66,a*.33)
        }else{
          const w=(1.08+2.6*v)*(1-Math.max(0,v-.78)*4.53)
          slot(clouds,i*8+j,Math.cos(t*1.7+a)*.35+v*v*3.8,1.45+v*5.27,.45*Math.sin(a+t*.71),w,w*.87,w,a,t*.91,a*.23)
        }
      }
    }
    for(const part of this.parts)part.instanceMatrix.needsUpdate=true
  }
  destroy(){dispose(this.root)}
}
export function townFires(parent,plans,t,focus){
  const entries=[]
  for(const plan of plans)for(const h of plan.damaged)if(burning(h.damage,t)){
    const y=h.kind==='field'?.16:damageLevel(h.damage)===3?.42:1.16
    const f=sub(plan.frame,h.x,y,h.z,h.a)
    entries.push({seed:h.damage.seed,frame:f,size:h.kind==='field'?.93:1.23+.69*h.damage.loss})
  }
  return entries.length?new FireField(parent,entries):null
}
