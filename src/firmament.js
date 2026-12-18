import * as T from 'three'
import {TAU,hash,rng,clamp,worldMeta} from './core.js'
import {fieldStar} from './space.js'
import {haloTexture} from './shape.js'

// Draw a distant sky from the actual camera ray. The direction is invariant
// under walking and floating-origin changes, including a first-person lens.
const domeSource=[
  'varying vec3 ray;',
  'uniform float time, night, rain, mist, clouds, ringed;',
  'uniform vec3 moon, horizon;',
  'uniform vec4 weather;', // darkness at totality, auroral activity, air, flare
  'uniform vec4 visitor;', // direction of a comet or stellar outburst, appearance
  'float H(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}',
  'float N(vec3 p){',
  ' vec3 u=floor(p),v=fract(p);v=v*v*(3.-2.*v);',
  ' return mix(mix(mix(H(u),H(u+vec3(1,0,0)),v.x),mix(H(u+vec3(0,1,0)),H(u+vec3(1,1,0)),v.x),v.y),',
  ' mix(mix(H(u+vec3(0,0,1)),H(u+vec3(1,0,1)),v.x),mix(H(u+vec3(0,1,1)),H(u+vec3(1,1,1)),v.x),v.y),v.z);',
  '}',
  'float F(vec3 p){return N(p)*.57+N(p*2.21+71.)*.26+N(p*4.41)*.124+N(p*8.9+8.)*.055;}',
  'void main(){',
  ' vec3 d=normalize(ray);float y=max(0.,d.y);',
  ' float a=smoothstep(-.06,.66,y);',
  ' vec3 day=mix(vec3(.97,.64,.55),vec3(.39,.69,.88),smoothstep(-.09,.31,y));',
  ' day=mix(day,vec3(.069,.212,.55),smoothstep(.19,.84,y));',
  ' day=mix(day,vec3(.165,.077,.42),smoothstep(.59,1.,y));',
  ' vec3 dark=mix(vec3(.145,.084,.271),vec3(.005,.019,.085),smoothstep(-.02,.61,y));',
  ' vec3 sky=mix(day,dark,max(night,weather.x*.84));',
  ' sky=mix(vec3(.004,.009,.032),sky,weather.z);',
  ' vec3 drift=vec3(.0071*time,0.,.004*time);',
  ' float f=F(d*5.+drift*.21);',
  ' float ribbon=abs(d.y-.52-.34*d.x+.093*sin(d.z*6.+time*.054)+.26*(f-.5));',
  ' float flare=(.089/(.09+32.*ribbon*ribbon))*(.35+f)*smoothstep(.06,.41,y);',
  ' sky+=mix(vec3(.22,.058,.32),vec3(.024,.345,.286),smoothstep(-.24,.64,d.x+f-.5))*flare*(.27+.85*night);',
  ' sky+=vec3(.23,.38,.31)*smoothstep(.972,1.,1.-ribbon)*smoothstep(.51,.81,f)*(.32+night);',
  ' vec3 sun=normalize(vec3(-.64,.416,-.592));',
  ' float dl=length(d-sun);',
  ' sky+=vec3(1.15,.718,.307)*(.043/(.016+dl*dl*2.)+.84*(1.-smoothstep(.052,.056,dl)))*(1.-.96*night);',
  ' sky+=weather.w*vec3(1.,.26,.08)*(.023/(.003+dl*dl*.64)+.095);',
  ' if(weather.x>.0){',
  '   float ring=exp(-abs(dl-.056)*121.);',
  '   sky+=weather.x*vec3(1.,.86,.63)*ring*(.71+.36*sin(atan(d.y-sun.y,d.x-sun.x)*31.+time*.29));',
  '   sky=mix(sky,vec3(.008,.012,.031),weather.x*(1.-smoothstep(.05,.054,dl)));',
  ' }',
  ' if(weather.y>.0){',
  '   float a=atan(d.x,d.z),p=a*11.+time*.29;float lat=.44+.111*sin(p*.57+1.4*f)+.044*sin(a*29.-time*.41);',
  '   float x=d.y-lat;float curtain=smoothstep(-.012,.049,x)*(1.-smoothstep(.015,.36,x));',
  '   float ripple=.38+.27*sin(p*7.+time*2.)+.19*cos(a*155.+3.*sin(p));',
  '   sky+=weather.y*mix(vec3(.09,1.,.59),vec3(.75,.266,.974),smoothstep(.019,.22,x))*(curtain*ripple+.67*exp(-abs(x)*56.));',
  ' }',
  ' if(visitor.w>0.){',
  '   vec3 diff=d-visitor.xyz;float m=length(diff);',
  '   vec3 heading=normalize(cross(visitor.xyz,vec3(.03,1.,-.34)));',
  '   float along=dot(diff,heading);',
  '   float h=dot(diff,cross(heading,visitor.xyz));',
  '   vec3 tint=visitor.w>1.5?vec3(.56,.82,1.):vec3(1.,.566,.265);',
  '   if(visitor.w>1.5&&m<.64&&along<0.){',
  '     float tail=smoothstep(-.55,0.,along);',
  '     float arc=abs(h+along*along*.42)/(.004-.105*along);',
  '     sky+=tail*(tint*exp(-arc*1.38)+vec3(.089,.397,.61)*exp(-abs(h)/(.004-.034*along)));',
  '   }else if(m<.24){sky+=tint*exp(-min(abs(along),abs(h))*241.)*exp(-m*21.);}',
  '   sky+=tint*.00052/(.000081+m*m);',
  ' }',
  ' vec3 r=normalize(cross(moon,vec3(0.,1.,0.)));',
  ' vec3 t=cross(r,moon);',
  ' vec2 p=vec2(dot(d,r),dot(d,t))/.139;',
  ' float m=length(p);',
  ' if(dot(d,moon)>0.&&m<3.2){',
  '   float width=1.-smoothstep(.99,1.006,m);float z=sqrt(max(0.,1.-m*m));',
  '   vec3 local=vec3(p,z);',
  '   float key=clamp(dot(local,normalize(vec3(-.875,.55,.13)))*.79+.22,0.,1.);',
  '   float swirl=F(local*3.+vec3(time*.014,0.,.22));',
  '   float belts=.5+.5*sin((p.y-.19*p.x+.35*swirl)*24.);',
  '   vec3 marble=mix(vec3(.067,.179,.37),vec3(.64,.43,.72),swirl);',
  '   marble=mix(marble,vec3(.97,.663,.35),.84*smoothstep(.4,.91,belts)*swirl);',
  '   marble=mix(marble,vec3(.2,.86,.92),smoothstep(.59,.79,swirl));',
  '   vec3 lun=mix(vec3(.52,.49,.75),vec3(.87,.89,.99),smoothstep(.378,.73,swirl));',
  '   marble=mix(lun,marble,ringed);',
  '   vec3 col=marble*(key*1.08+.04)+vec3(.234,.491,.88)*pow(1.-z,3.)+.082*sky;',
  '   sky+=vec3(.237,.349,.436)*exp(-abs(m-1.)*4.);',
  '   sky=mix(sky,col,width*(.68+.29*night));',
  '   sky+=vec3(.86,.936,1.)*(.35+.65*key)*(1.-smoothstep(.001,.028,abs(m-1.)));',
  '   vec2 q=mat2(.9397,-.342,.342,.9397)*p;',
  '   float b=length(vec2(q.x,q.y*4.81));',
  '   float rr=smoothstep(1.27,1.42,b)*(1.-smoothstep(2.,2.13,b));',
  '   float line=1.-smoothstep(.001,.024,abs(b-2.3));',
  '   float bands=rr*(.58+.24*sin(b*58.)+.17*sin(b*95.))+line*.42;',
  '   if(m>1.||q.y<0.)sky=mix(sky,vec3(1.,.839,.494),ringed*bands);',
  ' }',
  ' if(clouds>0.){',
  '   vec3 wp=d*vec3(5.,8.,5.)+drift;',
  '   float wisps=F(wp+f*1.84);',
  '   float amt=smoothstep(.44,.57,wisps+rain*.079-.081*y)*smoothstep(.0,.13,y);',
  '   float edge=smoothstep(.41,.46,wisps)*(1.-smoothstep(.48,.51,wisps));',
  '   vec3 vapor=mix(vec3(.668,.62,.81),vec3(1.,.953,.838),smoothstep(.43,.69,wisps+.076*d.y));',
  '   vapor+=vec3(.29,.18,.09)*edge;',
  '   vapor*=mix(vec3(1.),vec3(.119,.137,.251),night);',
  '   sky=mix(sky,vapor,amt*(.83-.21*night));',
  ' }',
  ' sky=mix(sky,vec3(.14,.206,.337),rain*.67);',
  ' sky=mix(horizon,sky,smoothstep(-.105,.231,d.y)*mist);',
  ' gl_FragColor=vec4(sky,1.);',
  '#include <colorspace_fragment>',
  '}'
].join('\n')

const sphere=(a,p)=>new T.Vector3(Math.sin(a)*Math.cos(p),Math.sin(p),-Math.cos(a)*Math.cos(p))
export class Firmament{
  constructor(parent,k){
    const r=rng(hash(k,4479))
    this.root=new T.Group()
    parent.add(this.root)
    this.dir=sphere(.311+r()*.153,.385+.064*r())
    const uniforms=this.uniforms={weather:{value:new T.Vector4()},visitor:{value:new T.Vector4()},night:{value:0},time:{value:0},rain:{value:0},mist:{value:1},clouds:{value:1},moon:{value:this.dir},ringed:{value:1},horizon:{value:new T.Color()}}
    const m=new T.ShaderMaterial({uniforms,vertexShader:'varying vec3 ray;void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:domeSource,depthWrite:false,side:T.BackSide})
    const dome=new T.Mesh(new T.SphereGeometry(2240,44,24),m)
    dome.renderOrder=99;dome.frustumCulled=false
    this.root.add(dome)
    const stars=[],segments=[],sizes=[]
    const dot=(dir,size)=>{
      if(dir.dot(this.dir)>.986)return false
      stars.push(dir);sizes.push(size)
      return true
    }
    for(let i=0;i<2100;i++){
      const dir=sphere(r()*TAU,Math.asin(r()*.88+.12))
      dot(dir,1.15+Math.pow(r(),12)*9.54)
    }
    for(let i=0;i<8;i++){
      const a=i*TAU/8+.073+.23*r(),ang=.31+r()*.6
      let last
      for(let j=0;j<7;j++){
        const dir=sphere(a+(j-3)*.083,ang+(r()-.5)*.16)
        if(!dot(dir,5.4+4*r()))continue
        if(last)segments.push(last.clone().multiplyScalar(1450),dir.clone().multiplyScalar(1450))
        last=dir
      }
    }
    this.stars=stars
    this.guest=sphere(-.119,.49)
    const trails=[]
    for(let i=0;i<23;i++){
      const line=new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3(),new T.Vector3(),new T.Vector3()])
      line.setAttribute('color',new T.Float32BufferAttribute([1,.94,.75,.86,.77,.62,.28,.39,.5,0,0,0],3))
      const mesh=new T.Line(line,new T.LineBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,fog:false,blending:T.AdditiveBlending}))
      mesh.frustumCulled=false
      trails.push({mesh,theta:TAU*r(),a:.29+.63*r(),phase:r(),speed:.49+r()*.38})
      this.root.add(mesh)
    }
    this.trails=trails
    const g=new T.BufferGeometry().setFromPoints(stars.map(s=>s.clone().multiplyScalar(1450)))
    g.setAttribute('radius',new T.Float32BufferAttribute(sizes,1))
    const starMat=new T.ShaderMaterial({uniforms:{night:uniforms.night,time:uniforms.time,rain:uniforms.rain},
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:'uniform float night,time,rain;attribute float radius;varying float light;void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);float h=position.y/1450.;light=smoothstep(.11,.39,h)*(.41+.56*night)*(.81+.19*sin(time*1.5+position.x))*(1.-rain);gl_PointSize=radius*(1.+night*.4);}',
      fragmentShader:'varying float light;void main(){vec2 q=abs(gl_PointCoord-.5);float glow=1.-smoothstep(.04,.49,length(q));float star=(1.-smoothstep(.01,.085,min(q.x,q.y)))*glow;gl_FragColor=vec4(1.,.879,.573,light*(.51*glow*glow+star));}'})
    this.root.add(new T.Points(g,starMat))
    const paths=this.paths=new T.LineSegments(new T.BufferGeometry().setFromPoints(segments),new T.LineBasicMaterial({color:0xffdfad,opacity:.24,transparent:true,fog:false,depthWrite:false}))
    this.root.add(paths)
    const n=232,positions=this.positions=new T.BufferAttribute(new Float32Array(3*n),3)
    const colors=new T.BufferAttribute(new Float32Array(3*n),3)
    this.wishes=Array.from({length:n},(_,i)=>{
      const a=TAU*r(),d=4+Math.sqrt(r())*27
      const c=new T.Color([0xffce68,0x9ffff3,0xffc697,0xfee3a6,0xd8b2ff][i%5])
      colors.setXYZ(i,c.r,c.g,c.b)
      return [Math.sin(a)*d,Math.cos(a)*d,r()*8.12,r()*.71+.19]
    })
    const dust=new T.BufferGeometry()
    dust.setAttribute('position',positions)
    dust.setAttribute('color',colors)
    this.motes=new T.Points(dust,new T.PointsMaterial({vertexColors:true,size:.26,map:haloTexture(),blending:T.AdditiveBlending,transparent:true,opacity:.7,depthWrite:false}))
    this.motes.frustumCulled=false
    parent.add(this.motes)
  }
  update(v,time,night,amount,dim){
    const {uniforms:u,positions:pos}=this
    this.root.position.copy(v.cam.position)
    u.night.value=night;u.time.value=time;u.rain.value=clamp(Math.max(dim,amount))
    u.horizon.value.copy(v.sky)
    const {space,climate}=v.planet.weather
    const type=space?.kind,air=clamp((climate.pressure||0)*3.27)
    u.weather.value.set(type==='eclipse'?1:0,type==='cme'&&climate.field>.08?(.77+space.level*.97)*air:0,air,type==='flare'?space.level:0)
    u.clouds.value=Number(v.view.prefs.clouds&&climate.vapour)
    u.visitor.value.set(this.guest.x,this.guest.y,this.guest.z,type==='comet'?2:type==='burst'?1:0)
    this.burst=type==='burst'?space.k:0
    for(const {mesh,theta,a,phase,speed} of this.trails){
      mesh.visible=type==='shower'
      if(!mesh.visible)continue
      const f=(time*speed+phase)%1
      mesh.material.opacity=(1-u.rain.value*.92)*Math.sin(f*Math.PI)**2
      const p=mesh.geometry.attributes.position
      for(let j=0;j<4;j++){
        const q=f-j*.124,b=a+.23-q*.48,ang=theta+q*.76
        p.setXYZ(j,1340*Math.cos(b)*Math.sin(ang),1340*Math.sin(b),-1340*Math.cos(b)*Math.cos(ang))
      }
      p.needsUpdate=true
    }
    this.paths.material.opacity=(.204+.19*night)*(1-u.rain.value)
    const m=v.meta
    if(this.principal===undefined){
      this.principal=m.moon?m.moon.parent:m.star.inner
      if(!m.moon)for(let i=m.star.inner;i<m.star.outer;i++)if(worldMeta(m.seed??v.u.seed,m.id,i).biome==='rings'){this.principal=i;break}
    }
    this.target=this.principal
    if(v.u.lost(m.id,this.target)){
      this.target=m.star.moons[m.ix]?.find(ix=>!v.u.lost(m.id,ix))??-1
    }
    u.ringed.value=this.target>=0&&this.target>=m.star.inner&&this.target<m.star.outer?1:0
    u.moon.value=this.target<0?(this.hidden??=new T.Vector3(.001,-1,0)):this.dir
    this.motes.visible=v.indoor===null&&!v.avatar?.room
    if(!this.motes.visible)return
    this.motes.material.opacity=(.68+.24*night)*(1-u.rain.value*.94)
    this.motes.material.size=.26+.09*night
    this.wishes.forEach(([x,z,a,w],i)=>{
      const phase=a+time*w*.29
      pos.setXYZ(i,x+1.5*Math.sin(phase),.16+1.98*(1+Math.sin(phase*1.49+i)),z+1.5*Math.cos(phase))
    })
    pos.needsUpdate=true
  }
  hit(v,x,y){
    const line=v.view.ray(x,y,v.cam),ray=line.direction
    if(ray.y<.133||v.indoor!==null||v.avatar?.room)return null
    const bounds=this.bounds??=new T.Box3()
    for(const h of v.plan.obstacles){
      if(!h.finished||h.kind==='field'||h.kind==='park')continue
      const tall=['port','highrise','tower','mill','hall'].includes(h.kind)
      bounds.min.set(h.x-3.51,0,h.z-3.51)
      bounds.max.set(h.x+3.51,tall?Math.max(15,3*(h.floors||1)):5.8+2.59*((h.floors||1)-1),h.z+3.51)
      if(line.intersectsBox(bounds))return null
    }
    const m=v.meta
    if(this.burst&&ray.dot(this.guest)>.9992)return fieldStar(v.u.seed,m.star.g,this.burst)
    if(this.target>=0&&ray.dot(this.dir)>.9903)return {g:m.star.g,s:m.star.s,ix:this.target}
    let best=1-.5*(.015*v.cam.fov/72)**2,index=-1
    for(let i=0;i<this.stars.length;i++){
      const d=ray.dot(this.stars[i])
      if(d>best){index=i;best=d}
    }
    return index<0?null:fieldStar(v.u.seed,m.star.g,index+74498)
  }
}
