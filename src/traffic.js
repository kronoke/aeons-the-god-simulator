import * as T from 'three'
import {TAU,hash,rand,mix,clamp,pick} from './core.js'
import {Batch,sub,dispose} from './shape.js'
import {zones} from './urban.js'

const origin=new T.Matrix4(),pivot=new T.Object3D(),matrix=new T.Matrix4()
const dark=0x20344a,gold=0xf4b359,warm=0xffebad,cool=0x67efff
const paint=[0xc36652,0x428fa4,0x8a67ad,0xe59c43,0x589766,0xb75669,0xf6ecce]
function drawVehicle(b,k,age,index){
  const f=origin,c=pick(paint,k)
  const bus=index%4===0
  const box=(c,x,y,z,w,h,d,m='matte',a=0)=>b.add('box',c,f,x,y,z,w,h,d,a,m)
  const ell=(c,x,y,z,w,h,d,m='matte')=>b.add('sphere:8',c,f,x,y,z,w,h,d,0,m)
  if(age<9){
    for(let j=0;j<4;j++)box(j===3?0xc98743:0x975836,0,.31+.09*j,-.29,.78,.088,1.21)
    for(let s of [-1,1]){
      box(0x824124,s*.395,.51,-.3,.06,.57,1.23)
      b.add('cyl:10',0x553728,f,s*.47,.33,-.33,.64,.097,.64,[0,0,Math.PI/2])
      b.add('cyl:8',0xd39c59,f,s*.527,.33,-.33,.32,.05,.32,[0,0,Math.PI/2])
      box(0x774125,s*.26,.31,.53,.048,.054,1.03)
    }
    for(let j=0;j<5;j++)ell(j===4?gold:0xe3b464,(j%2-.5)*.34,j===4?1.02:.78,-.63+Math.floor(j/2)%2*.58,.49,.57,.61)
    ell(c,0,.72,.66,.42,.77,.34)
    ell(0xc67854,0,1.16,.66,.36,.39,.36)
    b.add('cone:8',0xffc564,f,0,1.38,.66,.67,.36,.67)
  }else{
    const len=bus?2.83:1.96,half=len/2
    box(dark,0,.28,0,1.04,.24,len)
    box(c,0,.48,0,1.09,.31,len,'metal')
    if(age>=12){
      ell(0xf3eace,0,.72,0,1.08,.74,len)
      ell(dark,0,.8,.06,1.05,.61,len*.94,'metal')
      box(c,0,1.02,0,.61,.16,len*.74)
    }else{
      box(0x597b97,0,.88,-.09,.94,.54,len-.54,'metal')
      box(c,0,1.17,-.09,1.01,.11,len-.49)
      for(let i=0;i<(bus?4:2);i++)box(0xece4ce,0,.916,(i-(bus?1.5:.5))*.62-.17,.96,.44,.075)
    }
    for(let s of [-1,1]){
      if(age<12){
        for(let a of [-1,1])b.add('cyl:8',dark,f,.52*s,.244,a*(half-.32),.47,.121,.47,[0,0,Math.PI/2])
      }else box(cool,.53*s,.31,0,.132,.067,len*.84,'shine')
      box(warm,.34*s,.48,half,.23,.12,.079,'shine')
      box(0xff7741,.363*s,.48,-half,.19,.106,.061,'shine')
    }
  }
}
function drawWalker(b,k,age){
  const f=origin,coat=pick(paint,k),skin=pick([0xf6be8b,0xbb7653,0x875138],k>>>5)
  const hair=pick([0x3d2726,0xa55031,0xce9146,0x5b3138,0x67453b],k>>>8)
  const body=b.subset()
  b.add('cyl:8:0.36',coat,f,0,.87,0,.53,.63,.4)
  b.add('sphere:8',skin,f,0,1.36,0,.53,.55,.51)
  b.add('sphere:8',hair,f,0,1.49,-.06,.58,.46,.51)
  b.add('cyl:8',age>10?cool:gold,f,0,1.108,0,.46,.083,.38)
  for(let s of [-1,1])b.add('sphere:6',dark,f,.112*s,1.37,.231,.06,.091,.054)
  const limbs=[]
  for(const side of [-1,1]){
    const leg=b.subset()
    b.add('cyl:6',dark,f,.117*side,-.237,0,.17,.53,.165)
    b.add('sphere:6',0x653924,f,.117*side,-.523,.038,.186,.16,.308)
    const arm=b.subset()
    b.add('cyl:6',coat,f,.227*side,-.18,0,.143,.42,.16,[0,0,side*.21])
    b.add('sphere:6',skin,f,.279*side,-.404,.013,.152,.189,.156)
    limbs.push({leg,arm,side})
  }
  return {body,limbs}
}
function transform(group,m){
  for(const [mesh,i,local] of group.items){
    mesh.setMatrixAt(i,matrix.multiplyMatrices(m,local))
    mesh.instanceMatrix.needsUpdate=true
  }
}
const segment=new T.Matrix4()
export class Traffic{
  constructor(parent,plan){
    const b=new Batch(),signs=new Batch()
    this.root=new T.Group()
    parent.add(this.root)
    this.units=[]
    this.markers=[]
    this.age=plan.age
    for(const h of plan.plots){
      if(!h.zone)continue
      const f=sub(origin,h.x,.189,h.z,h.a)
      const c=h.damage?0xf6503e:zones[h.zone].color
      signs.add('box',c,f,0,0,0,9.44,.059,7.73,0,'shade')
      signs.add('box',c,f,0,.053,3.86,9.45,.076,.16,0,'shine')
    }
    this.overlay=signs.finish(this.root,false)
    this.overlay.visible=false
    if(plan.ruined||plan.age<2||plan.built<10)return
    const add=(i,w,r,flow,walk)=>{
      const k=hash(plan.seed,i,w,r,walk)
      const unit=walk?drawWalker(b,k,plan.age):{body:b.subset()}
      if(!walk)drawVehicle(b,k,this.age,i)
      this.units.push({unit,w,r,walk,flow,phase:rand(k,38),i,k})
    }
    const max=this.age<8?3:this.age<12?8:11
    const ringN=clamp(Math.floor(plan.built/4),2,max)
    for(let i=0;i<ringN;i++){
      add(i,-1,22.16,plan.urban.access,false)
      this.units.at(-1).phase=i/ringN
    }
    const wards=plan.urban.wards
    for(let w=0;w<wards.length;w++){
      const d=wards[w]
      if(!d.total)continue
      if(d.total>=4&&d.flow>.19)add(w,w,-1,d.flow,false)
      for(let j=0;j<3;j++)if(d.streets[j]){
        const i=this.units.length
        add(i,w,j,d.flow,true)
        if(d.streets[j]>3)add(i+1,w,j,d.flow,true)
      }
    }
    const g=b.finish(this.root)
    for(const mesh of g.children){
      mesh.frustumCulled=false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    this.update(0,true,false)
  }
  update(t,visible,overlay){
    this.root.visible=visible
    if(!visible)return
    this.overlay.visible=overlay
    for(const {unit,w,r,i,walk,phase,flow,k} of this.units){
      const speed=walk?1.08+.54*rand(k):this.age<9?1.34:this.age<12?4.24:6.83
      const lift=walk?0:this.age>=12?.39+.046*Math.cos(t*1.81+i):.08
      let x,z,a
      if(w<0){
        a=(phase+t*speed*.96*flow/(TAU*r))*TAU
        x=Math.sin(a)*r;z=Math.cos(a)*r
        a+=Math.PI/2
      }else{
        const rot=w*TAU/4,span=walk?9.55:14.9
        const v=2*((phase+t*speed*(.37+flow*.63)/(span*2))%1)
        const along=span*(v<1?v:2-v),direction=v<1?1:-1
        const xo=walk?(along+.12)*(i%2===0?1:-1):.572*direction
        const zo=walk?-33.09-10.63*r-(i%2)*3.36:-34.36-along
        a=rot+(walk?Math.PI*.5*direction*(i%2===0?1:-1):v<1?Math.PI:0)
        x=xo*Math.cos(rot)+zo*Math.sin(rot)
        z=zo*Math.cos(rot)-xo*Math.sin(rot)
      }
      const stride=walk?Math.sin(t*speed*4.44+i):0
      pivot.position.set(x,lift+.061+.03*Math.abs(stride),z)
      pivot.rotation.set(0,a,0)
      pivot.scale.setScalar(walk?1.04:this.age<9?1:.87)
      pivot.updateMatrix()
      transform(unit.body,pivot.matrix)
      if(walk)for(const {leg,arm,side} of unit.limbs){
        transform(leg,segment.makeRotationX(stride*side*.49).setPosition(0,.609,0).premultiply(pivot.matrix))
        transform(arm,segment.makeRotationX(-stride*side*.39).setPosition(0,1.106,0).premultiply(pivot.matrix))
      }
    }
  }
  destroy(){dispose(this.root)}
}
