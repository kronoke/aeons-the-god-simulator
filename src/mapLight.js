import * as T from 'three'
import {clamp,rand} from './core.js'
import {field,wide,mapLevel,mapRegion,mapScale} from './space.js'
import {dispose} from './shape.js'

// Each point has its own *actual* destination. The shader draws an optical
// profile at that address. No secondary star texture feeds the hit test.
const vertexShader=`
attribute vec4 beacon;
uniform float pixels;
uniform float zoom;
uniform float radius;
uniform float deepest;
uniform float time;
varying vec3 tint;
varying float gain;
varying float key;
varying float diameter;
void main(){
  vec4 p=modelViewMatrix*vec4(position,1.);
  vec3 d=p.xyz+vec3(0.,0.,radius);
  float dist=length(d)/radius;
  float strength=beacon.y;
  float layer=beacon.w;
  float magnification=zoom/max(.01,layer);
  float lift=layer<=1.?1.:smoothstep(.75,1.32,magnification);
  float depth=clamp(radius/max(.001,-p.z),.03,8.);
  float weight=layer==0.||layer==deepest?1.:1.-smoothstep(4.,14.,magnification);
  float remote=layer==0.||layer==deepest?1.-smoothstep(1.6,4.,dist):1.-smoothstep(.26,.7,dist);
  gain=lift*weight*remote*strength*(.96+.04*sin(time*1.4+beacon.z*70.));
  key=beacon.z;
  tint=color;
  diameter=clamp(beacon.x*pow(depth,.69)*pow(clamp(magnification,1.,5.),.13),1.9,118.);
  gl_PointSize=diameter*pixels;
  gl_Position=gain>.007?projectionMatrix*p:vec4(3.,3.,3.,1.);
}`
const stars=`
varying vec3 tint;
varying float diameter;
varying float key;
varying float gain;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float d=length(p);
  if(d>1.)discard;
  float r=max(.087,1.52/diameter);
  float core=1.-smoothstep(r*.34,r*1.33,d);
  float halo=exp(-d*4.3)*.57 + exp(-d*d*8.)*.13;
  float glint=(exp(-abs(p.x)*64.)+exp(-abs(p.y)*49.))*(1.-d)*(1.-d);
  vec3 c=(tint*(halo+glint*.34*smoothstep(13.,29.,diameter))+mix(tint,vec3(1.),.84)*core*1.39);
  gl_FragColor=vec4(c*gain,1.);
}`
const galaxies=`
varying vec3 tint;
varying float diameter;
varying float key;
varying float gain;
float grain(vec2 p){return fract(sin(dot(p,vec2(65.4,26.54)))*376.1);}
void main(){
  vec2 q=gl_PointCoord*2.-1.;
  float d=length(q);
  if(d>1.)discard;
  float c=cos(key*19.),s=sin(key*19.);
  vec2 p=mat2(c,s,-s,c)*q;
  float tilt=.23+.77*fract(key*5.6);
  p.y/=tilt;
  float r=length(p);
  float dust=grain(floor(50.*p)+key);
  float a=atan(p.y,p.x);
  float arms=floor(2.+fract(key*24.)*3.);
  float arm=.5+.5*cos(a*arms+(key<.54?1.:-1.)*9.8*r+1.75*key+.97*dust);
  float spin=pow(arm,4.)*smoothstep(.08,.23,r)*(.3+dust*1.4);
  float halo=exp(-d*d*5.7)*.14+exp(-d*5.2)*.12;
  float profile=mix(exp(-r*3.8),(.23+spin)*pow(max(.0,1.-r),1.42),step(.16,fract(key*8.)));
  float core=exp(-r*6.4)*1.08+(1.-smoothstep(.0,max(.087,1.67/diameter),d))*.87;
  vec3 c0=tint*(.94*profile+halo)+mix(tint,vec3(1.,.92,.77),.73)*core;
  gl_FragColor=vec4(c0*gain*(1.-smoothstep(.78,1.,d)),1.);
}`

const hues=[0x7bb8ff,0x9bd4ff,0x8bf7f4,0xffb685,0xffdfc0,0xe697ba,0xb9b2ff,0xf2c3ff,0xffd16c,0x5c92fb]
const baseHue=(seed,index)=>hues[wide(seed,index,637)%hues.length]
export class MapLight{
  constructor(chart){
    this.chart=chart
    this.g=chart.all?null:chart.g
    this.unit=mapScale(this.g)
    this.seed=chart.seed
    this.color=new T.Color()
    this.cache=new Map()
    this.sparse=field(this.seed,this.g,chart.all?5900:26100)
    this.mat=new T.ShaderMaterial({
      vertexColors:true,vertexShader,fragmentShader:chart.all?galaxies:stars,
      transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,
      uniforms:{pixels:{value:1},zoom:{value:1},radius:{value:3},deepest:{value:chart.all?1024:512},time:{value:0}}
    })
    const obj=this.obj=new T.Points(new T.BufferGeometry(),this.mat)
    obj.frustumCulled=false
    chart.group.add(obj)
    this.items=[]
  }
  region(level,pos){
    const prev=this.cache.get(level)
    if(prev&&pos.every((v,i)=>Math.abs(v-prev.pos[i])<prev.data.size*2.5))return prev.data
    const data=mapRegion(this.seed,this.g,pos,level,10)
    this.cache.set(level,{pos,data})
    this.dirty=true
    return data
  }
  update(nav,radius,time){
    const c=this.chart
    const p=nav.center.toArray().map(x=>x*this.unit)
    const zoom=nav.zoom
    const level=mapLevel(this.g,zoom)
    if(level!==this.level||this.selection!==c.selected||c.revision!==this.revision)this.dirty=true
    const start=Math.max(0,level-2)
    for(let i=start;i<=level+1&&i<=(c.all?10:9);i++)if(zoom>=.70*2**i)this.region(i,p)
    const includeSparse=zoom<14
    if(this.dirty||includeSparse!==this.includeSparse){
      this.level=level;this.selection=c.selected;this.revision=c.revision;this.includeSparse=includeSparse
      const added=new Set(),items=[]
      const append=(index,xyz,layer,major=null)=>{
        if(added.has(index))return
        if(c.all?c.u.voids.has(index):c.u.starLost(this.g,index))return
        added.add(index)
        const key=wide(c.seed,index,787)
        const n=rand(key,106),v=rand(key,78),s=rand(key,112)
        const tint=major?.color||baseHue(c.seed,index)
        const strong=major?.known||index===c.selected
        const final=layer===(c.all?1024:512)
        const scale=layer?(c.all?(layer>1?8+46*v**7:4+28*v**8):(layer>1?6+29*v**6:3+19*v**6))*(final?2.3:1):c.all?39+24*v:32+10*n
        const gain=layer?(c.all?.19+.61*s**2+.27*v**4:.15+.56*s**2)*(layer>1?1.32:.86)*(final?1.35:1):strong?1.17:.85
        items.push({index,x:xyz[0]/this.unit,y:xyz[1]/this.unit,z:xyz[2]/this.unit,layer,tint,scale,gain,key:n,major})
      }
      for(const n of c.nodes)append(n.i,n.xyz,0,n)
      for(const i of [c.selected,c.departure])if(i!=null&&!added.has(i))append(i,c.xyz(i),0)
      if(includeSparse)for(const q of this.sparse)append(q.index,q.xyz,1)
      for(let i=start;i<=level+1;i++){
        const region=this.cache.get(i)
        if(!region||zoom<.70*2**i)continue
        for(const q of region.data.list)append(q.index,q.xyz,2**i)
      }
      this.items=items
      const size=items.length
      const point=new Float32Array(3*size),color=new Float32Array(3*size),beacon=new Float32Array(4*size)
      for(let i=0;i<size;i++){
        const p=items[i]
        point[i*3]=p.x;point[i*3+1]=p.y;point[i*3+2]=p.z
        this.color.set(p.tint).convertLinearToSRGB().toArray(color,i*3)
        beacon[i*4]=p.scale;beacon[i*4+1]=p.gain;beacon[i*4+2]=p.key;beacon[i*4+3]=p.layer
      }
      this.obj.geometry.dispose()
      const geo=this.obj.geometry=new T.BufferGeometry()
      geo.setAttribute('position',new T.BufferAttribute(point,3))
      geo.setAttribute('color',new T.BufferAttribute(color,3))
      geo.setAttribute('beacon',new T.BufferAttribute(beacon,4))
      this.dirty=false
    }
    const uniforms=this.mat.uniforms
    uniforms.pixels.value=c.view.renderer.getPixelRatio()*clamp(Math.min(c.view.h,c.view.w/1.3)/900,.28,1.6)
    uniforms.zoom.value=zoom;uniforms.radius.value=radius;uniforms.time.value=time
  }
  // Reuse the same projected positions for clicks, wheel focus, tooltips
  // and the labels. Nothing is randomly assigned after clicking an image.
  project(){
    const c=this.chart,{w,h,cam,nav}=c.view
    const matrix=this.matrix??=new T.Matrix4()
    const e=matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(c.group.matrixWorld).elements
    const center=nav.center,z=nav.zoom,rad=cam.position.z
    const scale=clamp(Math.min(h,w/1.3)/900,.28,1.6)
    this.visible=0
    for(const p of this.items){
      const x=p.x,y=p.y,b=p.z
      const depth=e[3]*x+e[7]*y+e[11]*b+e[15]
      p.visible=false
      if(depth<=cam.near)continue
      const sx=(1+(e[0]*x+e[4]*y+e[8]*b+e[12])/depth)*w*.5
      if(sx<0||sx>w)continue
      const sy=(1-(e[1]*x+e[5]*y+e[9]*b+e[13])/depth)*h*.5
      if(sy<0||sy>h)continue
      const ratio=z/(p.layer||.01)
      const d2=((x-center.x)**2+(y-center.y)**2+(b-center.z)**2)/(rad*rad)
      if(p.layer&&p.layer!==this.mat.uniforms.deepest.value?(d2>.45||ratio<.82||ratio>13.5):d2>15.8)continue
      p.visible=true;p.sx=sx;p.sy=sy
      p.radius=clamp(p.scale*clamp(rad/depth,.03,8)**.69*clamp(ratio,1,5)**.13,1.9,118)*scale*.5
      this.visible++
    }
  }
  hit(x,y,extra=0){
    let best=Infinity,hit=null
    for(const p of this.items){
      if(!p.visible)continue
      const d2=(p.sx-x)**2+(p.sy-y)**2
      const r=p.radius*(this.chart.all?.62:.28)
      if(d2>(Math.max(4,r)+extra)**2)continue
      const rank=d2/(1+Math.min(30,r**1.3))
      if(rank<best){best=rank;hit=p}
    }
    return hit
  }
  destroy(){dispose(this.obj);this.cache.clear()}
}
