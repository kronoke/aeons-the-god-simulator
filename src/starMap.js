import * as T from 'three'
import {CIVS,AGES,STARS,GALAXIES,clamp,hash,format,quantity,short,starMeta,galaxyMeta} from './core.js'
import {compact,knownAddress,galactic,solar,field,offset,address,LY,labelDistance,keyOf,mapScale,mapClamp,coordinates,galaxyShape} from './space.js'
import {reachable} from './fate.js'
import {dispose,halo,line} from './shape.js'
import {MapLight} from './mapLight.js'
import {icon} from './icons.js'
import {$,attr,esc,put} from './hud.js'

const tmp=new T.Vector3(),step=new T.Vector3(),inverse=new T.Quaternion()
const galaxyTones=[0xa3d6ff,0xf2c7f5,0xffb46f,0x8df7f7,0xffdd89,0xa3afff,0xe3aeff,0xffabc1]
const routeHue=0xffda84
const htmlButton=(op,ico,title,name='',tip='')=>'<button data-chart="'+op+'" class="'+name+'" '+(tip?attr(title,tip):'')+'>'+icon(ico,16)+esc(title)+'</button>'
const real=(u,p)=>reachable(u,p)?address(u.seed,p.g,p.s,p.ix):null
const safeReference=(u,p)=>p&&Number.isSafeInteger(p.g)?real(u,p):null

// The two map scales use the very same light-year positions and ids as
// flight. The small set of census nodes only supplies ownership and lanes.
export class StarChart {
  constructor(view,u,g,all,state){
    this.view=view;this.u=u;this.seed=u.seed;this.all=all
    this.group=new T.Group()
    this.nodes=[];this.lanes=new Map();this.revision=0
    this.age=0;this.free=false
    this.names=new Map()
    view.scene.add(this.group)
    if(u.ended)return
    this.origin=safeReference(u,state?.origin)||real(u,knownAddress(view.id,-1))||real(u,{g,s:-1,ix:-1})||this.firstGalaxy()
    const valid=safeReference(u,{g:state?.g,s:-1,ix:-1})
    this.g=valid?.g??this.origin.g
    this.galaxy=address(this.seed,this.g)
    this.unit=mapScale(all?null:this.g)
    this.departure=all?this.origin.g:this.origin.g===this.g&&this.origin.s>=0?this.origin.s:null
    for(let i=0;i<(all?GALAXIES:this.g<GALAXIES?STARS:0);i++){
      if(all?u.voids.has(i):u.starLost(this.g,i))continue
      const id=all?i:this.g*STARS+i
      const meta=all?galaxyMeta(this.seed,id):starMeta(this.seed,id)
      const xyz=this.xyz(i),point=new T.Vector3(...xyz).divideScalar(this.unit)
      const col=all?galaxyTones[hash(this.seed,id,27)%galaxyTones.length]:meta.color
      this.nodes.push({id,i,meta,xyz,point,col,name:all?meta.name:meta.sun})
    }
    this.sync(u)
    this.light=new MapLight(this)
    this.free=state?.free===true
    const initial=safeReference(u,state?.chosen)
    const index=all?initial?.g:initial?.g===this.g&&initial.s>=0?initial.s:null
    const candidate=index??this.departure??this.nodes.find(n=>n.known)?.i??this.nodes[0]?.i??this.light.sparse.find(q=>!u.starLost(this.g,q.index))?.index
    this.choose(candidate,false)
    this.following=state?.following===true&&!this.free
    document.body.classList.add('charting')
  }
  firstGalaxy(){
    const {index}=field(this.seed,null,120+this.u.voids.size*4).find(q=>!this.u.voids.has(q.index))
    return address(this.seed,index)
  }
  snapshot(){return this.chosen?{g:this.g,origin:compact(this.origin),chosen:compact(this.chosen),free:this.free,following:this.following}:undefined}
  xyz(i){return this.all?galactic(this.seed,i):solar(this.seed,this.g,i)}
  destination(i){
    if(!this.names.has(i)){
      if(this.names.size>512)this.names.clear()
      this.names.set(i,this.all?address(this.seed,i):address(this.seed,this.g,i))
    }
    return this.names.get(i)
  }
  choose(i,focus=true){
    if(!Number.isSafeInteger(i)||i<0)return
    const ref={g:this.all?i:this.g,s:this.all?-1:i,ix:-1}
    if(!reachable(this.u,ref))return
    const old=this.selected
    this.following=false
    this.selected=i
    this.chosen=this.destination(i)
    if(old!==i)this.mapRoute()
    if(focus)this.recenter()
    return this.chosen
  }
  recenter(zoom){
    if(!this.chosen)return
    const nav=this.view.nav
    const next=new T.Vector3(...this.xyz(this.selected)).divideScalar(this.unit)
    if(zoom!==undefined)nav.targetZoom=zoom
    else if(next.distanceTo(nav.center)*nav.targetZoom>3)nav.targetZoom=1.72
    this.centerTo=next
    nav.track=null
  }
  mapRoute(){
    if(this.route)dispose(this.route.path)
    this.route=null
    if(this.departure==null||this.selected===this.departure)return
    const start=new T.Vector3(...this.xyz(this.departure)).divideScalar(this.unit)
    const end=new T.Vector3(...this.xyz(this.selected)).divideScalar(this.unit)
    const span=start.distanceTo(end)
    const middle=start.clone().lerp(end,.5)
    middle.y+=.21*span
    const curve=new T.QuadraticBezierCurve3(start,middle,end)
    const path=line(curve.getPoints(80),routeHue,.92)
    const spark=halo(0xffd17b,.055,1)
    path.add(spark)
    this.group.add(path);this.route={path,curve,spark}
  }
  pin(){
    const {pins}=this.view,p=this.chosen
    const i=pins.findIndex(t=>keyOf(t)===keyOf(p))
    if(i>=0)pins.splice(i,1)
    else {pins.unshift(compact(p));if(pins.length>42)pins.length=42}
  }
  sync(u){
    if(this.version===u.changed)return
    this.version=u.changed
    this.revision++
    for(const n of this.nodes){
      const sys=this.all?u.regions[n.id]:u.systems[n.id]
      const known=u.visible(sys)
      n.owner=known?sys.owner:undefined
      n.known=known;n.home=n.id===(this.all?u.observer.origin.g:u.observer.home)&&!u.observer.extinct
      n.color=known?CIVS[n.owner].color:n.col
      const contact=known&&u.known.has(sys.owner)&&!u.observer.extinct&&sys.from===-1&&sys.owner!==0
      const from=contact?(this.all?u.observer.origin.g:u.observer.home):sys?.from
      const lane=this.lanes.get(n.id)
      if(lane&&(!known||lane.from!==from||lane.contact!==contact)){
        dispose(lane.path);this.lanes.delete(n.id)
      }
      if(known&&from!==-1&&from!==n.id&&!this.lanes.has(n.id)){
        const peer=this.nodes.find(f=>f.id===from)
        if(!peer)continue
        const a=peer.point,b=n.point,m=a.clone().lerp(b,.5)
        m.y+=a.distanceTo(b)*.13
        const q=new T.QuadraticBezierCurve3(a,m,b)
        const path=line(q.getPoints(38),contact?0xffdcab:n.color,contact?.32:.43)
        const pulse=halo(n.color,.032,1)
        path.add(pulse)
        this.group.add(path)
        this.lanes.set(n.id,{pulse,q,id:n.id,path,from,contact})
      }
    }
  }
  move(nav,dt){
    const v=this.view,pressed=k=>Number(v.keys.has(k))
    if(this.free&&!v.inputBlocked){
      step.set(pressed('d')-pressed('a'),pressed('e')-pressed('q'),pressed('s')-pressed('w'))
      if(step.lengthSq()){
        this.centerTo=null;nav.track=null
        step.normalize().multiplyScalar(dt*(pressed('shift')?2.2:.55)/nav.zoom)
        step.applyQuaternion(inverse.copy(this.group.quaternion).invert())
        nav.center.add(step)
      }
    }
    if(this.centerTo){
      nav.center.lerp(this.centerTo,v.prefs.motion?1-Math.exp(-dt*8):1)
      if(nav.center.distanceTo(this.centerTo)*nav.zoom<.00001){
        nav.center.copy(this.centerTo);this.centerTo=null
      }
    }
    nav.center.fromArray(mapClamp(this.all?null:this.g,nav.center.toArray()))
  }
  zoomAt(factor,target){
    const n=this.view.nav
    const next=clamp(n.targetZoom*factor,...this.view.limits())
    if(factor>1&&target){
      const hit=this.light?.hit(...target,2)
      const rate=1-n.targetZoom/next
      if(hit){
        const anchor=this.centerTo||n.center.clone()
        this.centerTo=anchor.lerp(tmp.set(hit.x,hit.y,hit.z),rate)
      }else{
        const v=this.view
        const delta=tmp.set(target[0]/v.w*2-1,1-target[1]/v.h*2,0).unproject(v.cam)
        delta.sub(v.cam.position).multiplyScalar(-v.cam.position.z/delta.z)
        delta.z=0
        delta.applyQuaternion(inverse.copy(this.group.quaternion).invert())
        this.centerTo=(this.centerTo||n.center.clone()).addScaledVector(delta,rate*n.zoom/n.targetZoom)
      }
    }
    if(next<1.01&&factor<1)this.centerTo=new T.Vector3()
    n.targetZoom=next
    n.track=null;n.drift=0
  }
  update(time,nav,u,dt){
    if(u.ended)return
    if(this.version!==u.changed)this.sync(u)
    this.age+=dt
    this.move(nav,dt)
    for(const {pulse,q,id,path} of this.lanes.values()){
      path.visible=nav.zoom<8
      if(!path.visible)continue
      q.getPoint((time*.144+id*.136)%1,pulse.position)
      pulse.scale.setScalar(.032/nav.zoom)
    }
    if(this.route){
      this.route.curve.getPoint(this.view.prefs.motion?this.age*.37%1:.5,this.route.spark.position)
      this.route.spark.scale.setScalar(.087/nav.zoom)
    }
    this.light.update(nav,this.radius(nav),this.view.prefs.motion?this.age:time)
  }
  radius(n){return (this.all?2.45:2.75)*Math.max(1,1.27/n.aspect)/n.zoom}
  placeCamera(cam,nav){
    this.group.rotation.set(nav.pitch,nav.yaw,0,'XYZ')
    this.group.position.copy(nav.center).applyQuaternion(this.group.quaternion).negate()
    this.group.updateMatrixWorld(true)
    const r=this.radius(nav)
    cam.position.set(0,0,r)
    cam.lookAt(0,0,0)
    cam.near=r*.0008;cam.far=r*10
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld(true)
    this.light?.project()
  }
  hit(x,y){
    const hit=this.light?.hit(x,y)
    return hit?{kind:'beacon',i:hit.index}:null
  }
  starAt(x,y){
    const hit=this.hit(x,y)
    return hit?compact(this.destination(hit.i)):null
  }
  labels(nav){
    if(!this.light)return []
    const labels=[],v=this.view
    const hovered=v.pointer&&!v.inputBlocked&&!v.pointers.size?this.light.hit(...v.pointer):null
    let focus=null
    for(const n of this.light.items){
      if(n.index===this.selected)focus=n
      if(!n.visible)continue
      const high=n.index===this.selected||n===hovered
      if(!n.major&&!high&&n.index!==this.departure&&(n.radius<5.8||n.key<.81))continue
      const rank=n===hovered?9:n.index===this.selected?8:n.index===this.departure?7:n.major?.home?6:n.major?.known?5:n.major?2:0
      labels.push({x:n.sx,y:n.sy,rad:clamp(n.radius*(this.all?.66:.42),5,37),i:n.index,kind:'beacon',home:n.major?.home,active:!!n.major?.known,owner:n.major?.owner,selected:n.index===this.selected,rank:rank+n.key,major:true})
    }
    labels.sort((a,b)=>b.rank-a.rank)
    labels.length=Math.min(labels.length,Math.max(15,Math.min(36,Math.ceil(v.w*v.h/49000))))
    for(const l of labels)l.name=this.destination(l.i).name
    if(!v.cinema)this.readout(focus,hovered)
    return labels
  }
  readout(focus,hover){
    const v=this.view
    const ring=$('chartRing'),hair=$('chartHover')
    ring.hidden=!focus?.visible
    if(focus?.visible){
      const size=Math.max(38,focus.radius*(this.all?1.9:1.45))
      ring.style.cssText='left:'+focus.sx+'px;top:'+focus.sy+'px;width:'+size+'px;height:'+size+'px'
    }
    hair.hidden=!hover||focus===hover
    if(!hair.hidden){
      hair.style.transform='translate3d('+Math.round(hover.sx)+'px,'+Math.round(hover.sy)+'px,0)'
    }
    const field=this.radius(v.nav)*2*Math.tan(19*Math.PI/180)*this.unit
    put('chartDistance',labelDistance(field*.17*LY))
    put('chartCount',format(this.light.visible)+(this.all?' galaxies':' stars')+' in view')
  }
  destroy(){
    document.body.classList.remove('charting')
    this.names.clear()
    dispose(this.group)
    this.view.cam.near=.002;this.view.cam.far=650
    this.view.cam.updateProjectionMatrix()
    this.view.keys.clear()
  }

  summary(){
    const v=this.view,u=this.u,p=this.chosen
    if(!p)return
    const saved=v.pins.some(t=>keyOf(t)===keyOf(p))
    const r=p.mapped?(this.all?u.regions[p.g]:u.systems[p.id]):null
    const sys=r&&u.visible(r)?r:null
    const dist=Math.hypot(...offset(this.seed,this.origin,p))
    const here=this.selected===this.departure
    const title=this.all?'Universe':this.galaxy.name
    const up=this.all?'':htmlButton('up','back','Universe','chartBack','Backspace · See all galaxies')
    const info=this.all?(p.mapped?'Charted galaxy':'Frontier galaxy'):p.mapped?'Charted star':'Frontier star'
    const count=this.all?galaxyShape(this.seed,p.g).type+(sys?' · '+quantity(sys.count,'settled star'):''):quantity(p.star.count,'planet')+' · '+quantity(p.star.satellites.length,'moon')
    const note=sys?CIVS[sys.owner].name+' · '+(this.all?'Connected':short(sys.planets.reduce((n,w)=>n+w.pop,0))+' residents'):(p.mapped?'No known settlements':'Survey region')
    let html='<div class="mapScale">'+up+'<button data-panel="atlas" '+attr('Open atlas','A · Browse the civilization network.')+'>'+icon(this.all?'universe':'galaxy',17)+'<span>'+esc(title)+'</span>'+icon('down',13)+'</button></div>'
    html+='<div class="courseSheet"><div class="caps">'+info+'</div><h2>'+esc(p.name)+'</h2><div class="orbitCount">'+icon(this.all?'galaxy':'planet',16)+esc(count)+'</div>'
    html+='<div class="routeOrigin">'+(here?icon('locate',15)+'You are here':icon('arrow',15)+'<span>'+esc(this.origin.name)+'</span><strong>'+labelDistance(dist)+'</strong>')+'</div>'
    html+='<div class="regionInfo">'+esc(note)+'</div><button class="coordinate" data-chart="book" '+attr('Location code','Open your locations or enter a code from this universe.')+'>'+esc(coordinates(p))+icon('forward',13)+'</button>'
    html+='<div class="courseActions">'+htmlButton('enter',this.all?'galaxy':'system',this.all?'Explore stars':'Open system','plot','Enter · Open the selected destination')+htmlButton('focus','locate','Focus','','Center and zoom in on your selection')+'</div>'
    html+='<div class="courseActions">'+htmlButton('fly','rocket','Fly here','','V · Fly to this destination')+htmlButton('pin',saved?'check':'star',saved?'Saved':'Save','','Keep this address in your saved locations')+'</div></div>'
    html+='<div class="mapShelf">'+htmlButton('book','compass','Locations')+htmlButton('random','spark','Surprise me')+
      '<button data-panel="divinity">'+icon('universe',16)+'Powers</button><button data-panel="species">'+icon('tribe',16)+'Species</button></div>'
    html+='<div class="mapLinks"><button data-action="origin">'+icon('home',15)+'Home</button><button data-panel="atlas">'+icon('book',15)+'Atlas</button><button data-panel="leaders">'+icon('crown',15)+'Top 10</button></div>'
    const seen=u.regions.filter(r=>u.visible(r)).length
    html+='<div class="chartCensus"><button data-panel="ages">'+icon(AGES[u.observer.age].icon,15)+AGES[u.observer.age].name+'</button>'+
      '<div><span>Galaxies <b>'+seen+'</b></span> <span>Known species <b>'+u.seen.size+'</b></span></div></div>'
    put('summary',html)
    put('recent','');put('quick','')
    put('chartControls','<button data-chart="free" aria-pressed="'+this.free+'">'+icon('compass',17)+'Free camera'+' <kbd>X</kbd></button>'+
      '<div>'+(this.free?'<b>WASD</b> Move &nbsp; <b>Q E</b> Down / up &nbsp; <b>Shift</b> Boost':'<b>Drag</b> Orbit &nbsp; <b>Right drag</b> Pan &nbsp; <b>Wheel</b> Zoom')+'</div>')
  }
  command(game,op){
    const v=this.view,p=this.chosen
    this.following=false
    if(!p)return
    const cross=op==='up'
    if(op==='enter'&&this.all||cross){
      const g=cross?this.g:p.g
      const id=g<GALAXIES?g*STARS:v.id
      const chart={g,origin:compact(this.origin),free:this.free}
      if(cross)chart.chosen=compact(this.galaxy)
      game.open(cross?3:2,id,starMeta(this.seed,id).kind,{chart})
      return
    }
    if(op==='enter')return game.openDestination(p)
    if(op==='fly')return game.startFlight(p)
    if(op==='pin')this.pin()
    if(op==='free'){
      this.free=!this.free;v.keys.clear()
      v.canvas.focus({preventScroll:true})
    }
    if(op==='book'){game.panels.open('locations');return}
    if(op==='focus')this.recenter(Math.min(v.nav.targetZoom*2.7,v.limits()[1]))
    if(op==='random'){
      const candidates=this.light.sparse
      let i=Math.floor(Math.random()*candidates.length)
      for(let j=0;j<candidates.length;j++){
        const {index}=candidates[i++%candidates.length]
        if(index!==this.selected&&this.choose(index,false))break
      }
      this.recenter(1.64)
    }
    if(op==='focus'||op==='random')v.canvas.focus({preventScroll:true})
    game.refresh();game.save()
  }
}
