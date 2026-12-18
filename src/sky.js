import * as T from 'three'
import {rng, TAU, hash, clamp, worldMeta, FIRST_SEED} from './core.js'
import {fieldStar} from './space.js'
import {spherelet} from './cosmos.js'
import {halo, line, dispose} from './shape.js'

// Render a deterministic fractal sky once per viewport. Dense dust clouds sit
// behind a lighter, parallax layer of independent foreground stars.
const bgSource=`varying vec2 st;
uniform float ratio;
uniform vec2 shift;
uniform vec3 hue;
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float noise(vec2 p){
  vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);
}
float f(vec2 p){
  float a=.5,s=0.;
  for(int i=0;i<8;i++){s+=a*noise(p);p=mat2(1.65,1.21,-1.21,1.65)*p+vec2(3.75,1.98);a*=.53;}
  return s;
}
void main(){
  vec2 p=(st-.5)*vec2(ratio,1.);
  float v=f(p*3.76+vec2(.7,1.)+shift);
  float w=f(p*5.3+v*1.8);
  float n=f(p*12.1+2.5*w+54.);
  float band=exp(-pow(abs((p.y-.32*p.x)+(.18-v*.45)),2.)*14.);
  float nebula=clamp(.3+.85*w+.8*v+.5*n-1.,0.,1.)*band;
  vec3 c=vec3(.024,.036,.087);
  c+=vec3(.039,.095,.168)*(v*.29+band*w*.65);
  c+=vec3(.08,.22,.352)*nebula*nebula*.74;
  c+=vec3(.168,.044,.18)*smoothstep(.26,.81,n)*smoothstep(-.28,.56,p.x)*band*(.5*w+.04);
  c+=vec3(.16,.24,.34)*exp(-dot(p*vec2(1.12,1.),p*vec2(1.12,1.))*7.);
  c+=vec3(.095,.046,.008)*exp(-length(p+vec2(.46,-.31))*6.);
  c+=vec3(.035,.079,.108)*pow(n,3.)*nebula;
  float river=abs(p.y-.26*p.x+.12*sin(5.*p.x+.6*v)+.17*(w-.55)-.035);
  float eddies=smoothstep(.19,.73,n)*smoothstep(.11,.64,w);
  float water=.045/(.047+river*river*5.1);
  vec3 veil=mix(vec3(.089,.316,.38),vec3(.333,.106,.415),smoothstep(-.39,.53,p.x+v-.5));
  c+=veil*(water*eddies*.91+.255*nebula);
  c+=vec3(.46,.213,.145)*pow(eddies,3.4)*water*water;
  c+=vec3(.104,.045,.194)*smoothstep(.19,.64,abs(p.y+.43*p.x))*(.21+w);
  c+=vec3(.069,.156,.183)*smoothstep(.33,.75,n)*exp(-abs(river-.174)*13.);
  c+=.013*(hash(gl_FragCoord.xy+334.2)-.5);
  c*=clamp(1.-dot(st-.5,st-.5)*.82,.4,1.);
  gl_FragColor=vec4(c*hue,1.);
}`
export class Sky {
  constructor(renderer){
    this.renderer=renderer
    this.scene=new T.Scene()
    this.background=new T.Scene()
    this.painter=new T.Scene()
    this.cam=new T.OrthographicCamera(-1,1,1,-1,.01,200)
    this.cam.position.z=12
    this.backcam=new T.OrthographicCamera(-1,1,1,-1,0,2)
    this.backcam.position.z=1
    this.skyMat=new T.ShaderMaterial({uniforms:{ratio:{value:1.7},shift:{value:new T.Vector2()},hue:{value:new T.Vector3(1,1,1)}},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:bgSource,depthTest:false,depthWrite:false})
    this.painter.add(new T.Mesh(new T.PlaneGeometry(2,2),this.skyMat))
    this.texture=new T.WebGLRenderTarget(2,2,{depthBuffer:false})
    this.screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({uniforms:{sky:{value:this.texture.texture},intensity:{value:1}},vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'varying vec2 st;uniform sampler2D sky;uniform float intensity;void main(){gl_FragColor=vec4(texture2D(sky,st).rgb*intensity,1.);}',depthTest:false,depthWrite:false}))
    this.background.add(this.screen)
    this.dust=new T.Group();this.scene.add(this.dust)
    const r=rng(3571),points=[],colors=[],sizes=[]
    for(let i=0;i<5300;i++){
      const x=(r()-.5)*4.4,y=(r()-.5)*2.4
      points.push(x,y,0)
      const c=new T.Color().setHSL((r()<.13?.095:.56)+r()*.07,.6,.72+r()*.28)
      c.multiplyScalar(.18+.82*r())
      colors.push(c.r,c.g,c.b)
      sizes.push(.43+Math.pow(r(),6)*2.13)
    }
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(points,3))
    geom.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    geom.setAttribute('size',new T.Float32BufferAttribute(sizes,1))
    this.starMat=new T.ShaderMaterial({uniforms:{uTime:{value:0},pr:{value:1}},vertexColors:true,
      vertexShader:'uniform float uTime;uniform float pr;attribute float size;varying vec3 c; void main(){c=color*(.78+.22*sin(position.x*340.+uTime*(.45+fract(position.y*3.3))));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=max(1.,size*pr);}',
      fragmentShader:'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c, (1.-smoothstep(.023,.52,d))*.88);}',
      transparent:true,depthWrite:false,blending:T.AdditiveBlending
    })
    this.dust.add(new T.Points(geom,this.starMat))
    for(let i=0;i<100;i++){
      const col=i%6===0?0xffbe78:0xadddff
      const x=(r()-.5)*4,y=(r()-.5)*2.1
      const scale=.012+r()*.05
      const sprite=halo(col,scale,.33+r()*.55)
      sprite.position.set(x,y,.04)
      this.dust.add(sprite)
      if(i%3===0){
        const a=halo(col,scale,.63)
        a.position.copy(sprite.position)
        a.scale.x*=.057;a.scale.y*=1.3
        const b=a.clone()
        b.material=a.material.clone()
        b.material.rotation=Math.PI/2
        b.scale.y*=.76
        this.dust.add(a,b)
      }
    }
    this.moonSystem=new T.Group()
    this.scene.add(this.moonSystem)
    this.satellites=[]
    const key=new T.DirectionalLight(0xffeac4,3.6)
    key.position.set(-3.85,3.2,-1.64)
    this.scene.add(key,new T.AmbientLight(0x5579b1,.54))
  }
  setLocation(seed,meta) {
    this.seed=seed;this.g=meta.star.g
    const key=hash(seed,meta.star.g,382)
    if(key!==this.skyId){
      this.skyId=key
      const r=rng(key)
      const hues=[[1,1,1],[.91,1.14,.92],[1.27,.925,1.1],[1.1,1.08,.98],[1.42,.94,.98]]
      this.skyMat.uniforms.hue.value.fromArray(hues[seed===FIRST_SEED?0:key%hues.length])
      this.skyMat.uniforms.shift.value.set(seed===FIRST_SEED?0:r()*21,seed===FIRST_SEED?0:r()*18)
      this.repaint()
    }
    for(const child of [...this.moonSystem.children])dispose(child)
    const list=meta.moon?[meta.moon.parent]:meta.star.moons[meta.ix]
    this.satellites=list.map((ix,i)=>{
      const m=worldMeta(seed,meta.id,ix),parent=!!meta.moon
      const body=spherelet(m,parent?m.gas?.167:.135:clamp(.041+m.radius/43800,.047,.106))
      const orbit=new T.Group()
      this.moonSystem.add(orbit,body)
      if(m.biome==='rings')body.rotation.x=.41
      return {body,orbit,i,ix,parent,omega:parent?.0024:.014/(1+i*.64),phase:[.835,3.075,2.183,4.889,5.76][i]}
    })
    this.setOrbits()
  }
  setOrbits() {
    for(const item of this.satellites) {
      const {orbit,i}=item
      for(const child of [...orbit.children])dispose(child)
      const rx=item.rx=Math.min(1.64,this.ratio*.88)*(.988+i*.096)
      const ry=item.ry=.293+i*.055
      const tilt=item.tilt=.249+.063*Math.sin(i*3.7)
      const points=[]
      for(let j=0;j<240;j++){
        const a=j*TAU/240,x=rx*Math.cos(a),y=ry*Math.sin(a)+x*tilt
        points.push(new T.Vector3(x,y,.15))
      }
      if(!item.parent)orbit.add(line(points,0xabc4ee,.12/(1+i*.38),true))
    }
  }
  resize(w,h,dpr) {
    this.ratio=w/h
    this.cam.left=-w/h;this.cam.right=w/h
    this.cam.updateProjectionMatrix()
    this.skyMat.uniforms.ratio.value=w/h
    this.starMat.uniforms.pr.value=dpr
    this.texture.setSize(Math.min(3072,Math.round(w*dpr)),Math.min(1920,Math.round(h*dpr)))
    this.repaint()
    this.setOrbits()
  }
  repaint(){
    this.renderer.setRenderTarget(this.texture)
    this.renderer.clear()
    this.renderer.render(this.painter,this.backcam)
    this.renderer.setRenderTarget(null)
  }
  hit(x,y,w,h){
    const u=(2*x-w)/h-this.dust.position.x,v=1-2*y/h-this.dust.position.y
    const check=this.dust.children[0].geometry.getAttribute('position')
    let index=-1,best=(11/h)**2
    for(let i=0;i<check.count;i++){
      const d=(check.getX(i)-u)**2+(check.getY(i)-v)**2
      if(d<best){index=i;best=d}
    }
    for(let i=1;i<this.dust.children.length;i++){
      const p=this.dust.children[i].position,d=(p.x-u)**2+(p.y-v)**2
      if(d<(20/h)**2&&d<Math.max(best,(8/h)**2)){index=check.count+i;best=d}
    }
    if(index<0)return null
    return fieldStar(this.seed,this.g,index+1048576)
  }
  render(time,driftX,driftY,planet,zoom,dots=true){
    this.dust.visible=dots
    this.screen.material.uniforms.intensity.value=planet?1:.72
    this.starMat.uniforms.uTime.value=time
    this.dust.position.x=Math.sin(driftX*.5)*.07
    this.dust.position.y=Math.sin(driftY)*.034
    this.moonSystem.visible=planet&&zoom<2.3&&this.ratio>.9
    this.moonSystem.scale.setScalar(1+(zoom-1)*.65)
    this.moonSystem.position.x=this.dust.position.x*1.32
    for(const m of this.satellites) {
      const a=m.phase+m.omega*time,x=m.rx*Math.cos(a)
      m.body.position.set(x,m.ry*Math.sin(a)+x*m.tilt,.5)
      m.body.rotation.y=time*.032
    }
    this.renderer.render(this.background,this.backcam)
    this.renderer.render(this.scene,this.cam)
    this.renderer.clearDepth()
  }
}
