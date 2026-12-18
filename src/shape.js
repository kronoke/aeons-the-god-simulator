import * as T from 'three'
import {TAU} from './core.js'

const geo=new Map()
export function shape(type){
  if(!geo.has(type)) {
    const [name,param,bottom]=type.split(':')
    const n=Number(param)||7
    let g
    switch(name){
      case 'box':g=new T.BoxGeometry(1,1,1);break
      case 'roof':{
        g=new T.CylinderGeometry(.55,.55,1,3,1,false,Math.PI*.5)
        g.rotateX(Math.PI*.5)
        g.rotateZ(-Math.PI*.5)
        break
      }
      case 'ico':g=new T.IcosahedronGeometry(.5,Number(param)||0);break
      case 'sphere':g=new T.SphereGeometry(.5,n,Math.max(6,n/2));break
      case 'rock':g=new T.DodecahedronGeometry(.5,0);break
      case 'gem':g=new T.OctahedronGeometry(.5);break
      case 'cone':g=new T.ConeGeometry(.5,1,n);break
      case 'torus':g=new T.TorusGeometry(.5,Number(bottom)||.06,5,n);g.rotateX(Math.PI/2);break
      case 'cyl':g=new T.CylinderGeometry(bottom===undefined?.5:parseFloat(bottom),.5,1,n);break
      case 'disk':g=new T.CircleGeometry(.5,n);g.rotateX(-Math.PI/2);break
      case 'plane':g=new T.PlaneGeometry(1,1);g.rotateX(-Math.PI/2);break
      default:throw new Error(type)
    }
    if(['cone','cyl','roof'].includes(name)){
      g=g.toNonIndexed()
      g.computeVertexNormals()
    }
    g.userData.shared=true
    geo.set(type,g)
  }
  return geo.get(type)
}
export function tangent(p,d=1,turn=0){
  const up=new T.Vector3(...p).normalize()
  const right=new T.Vector3(0,1,0).cross(up)
  if(right.lengthSq()<1e-6)right.set(1,0,0)
  right.normalize()
  const down=right.clone().cross(up)
  const m=new T.Matrix4().makeBasis(right,up,down)
  if(turn)m.multiply(new T.Matrix4().makeRotationY(turn))
  m.setPosition(up.multiplyScalar(d))
  return m
}
export function sub(m,x=0,y=0,z=0,a=0,scale=1) {
  const b=new T.Matrix4().makeRotationY(a)
  b.setPosition(x,y,z)
  if(scale!==1)b.scale(new T.Vector3(scale,scale,scale))
  return b.premultiply(m)
}
export const pbr=(params={})=>new T.MeshStandardMaterial({roughness:.83,metalness:.015,...params})
export function glow(col,alpha=1) {return new T.MeshBasicMaterial({color:col,transparent:alpha<1,opacity:alpha,depthWrite:alpha>=1})}
const baseMaterials={
  matte:pbr({roughness:.94}),
  metal:pbr({roughness:.38,metalness:.55}),
  canopy:pbr({roughness:.22,metalness:.21,transparent:true,opacity:.25,depthWrite:false}),
  portGlass:pbr({roughness:.14,metalness:.28,transparent:true,opacity:.075,depthWrite:false}),
  water:pbr({roughness:.27,metalness:.08}),
  snow:pbr({roughness:.79}),
  windows:pbr({roughness:.37,metalness:.24,emissive:0x834523,emissiveIntensity:.6}),
  shine:new T.MeshBasicMaterial(),
  shade:new T.MeshBasicMaterial({transparent:true,opacity:.28,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),
  smoke:new T.MeshStandardMaterial({transparent:true,opacity:.42,roughness:1,depthWrite:false})
}
for(const m of Object.values(baseMaterials))m.userData.shared=true
const hidden=new T.Matrix4().makeScale(0,0,0)
class Subset {
  constructor(){this.items=[];this.on=true}
  get visible(){return this.on}
  set visible(value){
    if(this.on===value)return
    this.on=value
    for(const [mesh,index,frame] of this.items){
      mesh.setMatrixAt(index,value?frame:hidden)
      mesh.instanceMatrix.needsUpdate=true
    }
  }
}
export class Batch {
  constructor(){this.bins=new Map()}
  // A movable roof or one obstructing lot can be hidden independently
  // while still sharing draw calls with all the other structures.
  subset(){return this.current=new Subset()}
  add(type,color,frame,x,y,z,w,h=w,d=w,turn=0,material='matte'){
    const key=type+'|'+material
    if(!this.bins.has(key))this.bins.set(key,{type,material,meshes:[]})
    const tr=new T.Matrix4()
    if(typeof turn==='number')tr.makeRotationY(turn)
    else tr.makeRotationFromEuler(new T.Euler(...turn,'YXZ'))
    tr.scale(new T.Vector3(w,h,d))
    tr.setPosition(x,y,z)
    tr.premultiply(frame)
    this.bins.get(key).meshes.push([tr,color,this.current])
  }
  finish(parent,shadows=true) {
    const group=new T.Group()
    for(const {type,material,meshes} of this.bins.values()){
      const mesh=new T.InstancedMesh(shape(type),baseMaterials[material],meshes.length)
      const color=new T.Color()
      for(let i=0;i<meshes.length;i++){
        const [matrix,col,subset]=meshes[i]
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color.set(col))
        if(subset)subset.items.push([mesh,i,matrix])
      }
      mesh.castShadow=shadows&&!['shade','smoke','shine'].includes(material)
      mesh.receiveShadow=shadows&&material!=='shade'
      if(this.current)mesh.computeBoundingSphere()
      group.add(mesh)
    }
    if(parent)parent.add(group)
    this.bins.clear()
    this.current=null
    return group
  }
}
export function dispose(group){
  if(!group)return
  group.removeFromParent()
  group.traverse(obj=>{
    if(obj.isInstancedMesh)obj.dispose()
    if(obj.geometry&&!obj.geometry.userData.shared)obj.geometry.dispose()
    if(obj.material&&!obj.material.userData.shared){
      if(obj.material.map&&!obj.material.map.userData.shared)obj.material.map.dispose()
      obj.material.dispose()
    }
  })
}
export function line(points,color,opacity=1,closed=false) {
  const g=new T.BufferGeometry().setFromPoints(points)
  const m=new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false})
  return closed?new T.LineLoop(g,m):new T.Line(g,m)
}
export function ellipse(rx,rz,y,color,alpha,segments=160) {
  const pts=[]
  for(let i=0;i<segments;i++){
    const a=TAU*i/segments
    pts.push(new T.Vector3(rx*Math.cos(a),y,rz*Math.sin(a)))
  }
  return line(pts,color,alpha,true)
}
let lightTexture
export function haloTexture(){
  if(lightTexture)return lightTexture
  const c=document.createElement('canvas')
  c.width=c.height=128
  const ctx=c.getContext('2d')
  const gr=ctx.createRadialGradient(64,64,0,64,64,64)
  for(const [offset,alpha] of [[0,1],[.055,.96],[.13,.61],[.28,.25],[.56,.059],[.8,.014],[1,0]])gr.addColorStop(offset,'rgba(255,255,255,'+alpha+')')
  ctx.fillStyle=gr;ctx.fillRect(0,0,128,128)
  lightTexture=new T.CanvasTexture(c)
  lightTexture.userData.shared=true
  return lightTexture
}
export function halo(color,diameter,opacity=1) {
  const s=new T.Sprite(new T.SpriteMaterial({map:haloTexture(),color,opacity,transparent:true,blending:T.AdditiveBlending,depthWrite:false}))
  s.scale.set(diameter,diameter,diameter)
  return s
}
