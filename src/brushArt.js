import * as T from 'three'
import {TAU,rng,dot,clamp} from './core.js'
import {Batch,dispose,pbr,sub,tangent} from './shape.js'
import {marksAt,inSeason} from './sandbox.js'
import {FireField} from './ruins.js'

const colors={orchard:0x84cf77,snow:0xd8f3ff,spring:0x57d9cc,wildfire:0x481d23}
const base=new T.Vector3()
const convert=(frame,x,z)=>base.set(x,0,z).applyMatrix4(frame).normalize().toArray()

// Paint follows the graded terrain at both camera scales. The outer ring
// feathers into the surface, without any change to paths or house entrances.
function stain(m,anchor,geo,tri,r){
  const rings=[0,.36,.73,1],n=16
  const color=new T.Color(colors[m.id])
  const radii=Array.from({length:n},()=>.94+.18*r())
  const start=tri.p.length/3
  rings.forEach((ring,j)=>{
    for(let i=0;i<n;i++){
      const d=m.radius*ring*radii[i],a=i/n*TAU
      const q=convert(anchor,d*Math.cos(a),d*Math.sin(a)),h=geo.snap(q)+.000047
      const alpha=(m.id==='snow'?.95:m.id==='spring'?.54:.73)*[1,1,.73,0][j]
      tri.p.push(...q.map(v=>v*h));tri.n.push(...q)
      tri.c.push(color.r,color.g,color.b,alpha)
      if(!j)continue
      const last=start+(j-1)*n,p=last+i,k=last+(i+1)%n
      tri.i.push(p,k+n,p+n)
      if(j>1)tri.i.push(p,k,k+n)
    }
  })
}
function blossom(b,f,k,r){
  b.add('cyl:6:0.28',0x6a463d,f,0,.34,0,.112,.85,.112)
  const tint=[0xe98fa7,0xffc5d1,0xffddd2,0xe9b7f9,0xc39bd9]
  for(let i=0;i<5;i++){
    const crown=i===4,a=i*TAU/4
    const g=sub(f,0,0,0,a)
    const size=.45+.22*r()
    if(!crown)b.add('cyl:6:0.28',0x744238,g,.127,.511,0,.062,.39,.062,[0,0,-.81])
    b.add('ico:1',tint[(k+i)%tint.length],g,crown?0:.233,crown?.961:.63+.11*r(),0,size,size*.846,size,.58*r())
    if(!crown)b.add('gem',0xffda87,g,.267,.316+.16*r(),0,.053,.086,.053,0,'shine')
  }
}
export class BrushArt {
  sync(planet,u,changed){
    const {meta,geo,sites,surface}=planet
    const marks=marksAt(u,meta.id,meta.ix).filter(m=>colors[m.id]&&inSeason(m,u.t))
    const key=marks.map(m=>m.k).join(',')
    if(this.key===key&&!changed)return
    dispose(this.root);this.root=null;this.fire=null;this.key=key
    if(!marks.length)return
    const root=this.root=new T.Group()
    surface.add(root)
    const b=new Batch(),tri={p:[],n:[],i:[],c:[]},fires=[]
    for(const m of marks){
      const r=rng(m.k),anchor=tangent(m.point)
      const nearby=sites.slice(0,planet.settlements.length).some((p,i)=>dot(p,m.point)>1-.5*(m.radius+(i?.043:.075))**2)
      stain(m,anchor,geo,tri,r)
      const count=m.id==='orchard'?clamp(Math.floor(m.radius*186),2,9):m.id==='spring'?12:6
      for(let i=0;i<count;i++){
        const d=m.radius*Math.sqrt(r()),a=TAU*r()
        const p=convert(anchor,d*Math.cos(a),d*Math.sin(a))
        if(!nearby&&geo.sample(...p).f<0)continue
        const anchorAt=tangent(p,geo.snap(p),a)
        const size=clamp(m.radius*.64,.0026,nearby?.0054:.021)*(.69+.45*r())
        const f=sub(anchorAt,0,0,0,0,size)
        if(m.id==='orchard')blossom(b,f,m.k+i,r)
        if(m.id==='snow'){
          const g=sub(f,0,0,0,1.77*r())
          for(let j=-1;j<=1;j++)b.add('gem',j?0x95cefa:0xc2f5ff,g,j*.069,.112,0,.091,.285+r()*.16,.085,[0,0,-j*.35],'metal')
        }
        if(m.id==='spring'){
          b.add('gem',i%2?0xdffff2:0x6bd6ff,f,0,r()*1.6+.38,0,.034,.16,.034,.6,'shine')
        }
        if(!i&&m.id==='wildfire'&&fires.length<72)fires.push({frame:anchorAt,seed:m.k,size})
      }
    }
    const g=new T.BufferGeometry()
    for(const [n,key,d] of [['position','p',3],['normal','n',3],['color','c',4]])g.setAttribute(n,new T.Float32BufferAttribute(tri[key],d))
    g.setIndex(tri.i)
    const land=new T.Mesh(g,pbr({vertexColors:true,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}))
    land.receiveShadow=true
    root.add(land)
    b.finish(root)
    if(fires.length)this.fire=new FireField(root,fires)
  }
}
