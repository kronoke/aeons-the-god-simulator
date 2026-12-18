import * as T from 'three'
import {BRUSHES,rangeOf,PAINT_LIMIT} from './sandbox.js'
import {clamp,dot} from './core.js'
import {icon} from './icons.js'
import {$,btn,put} from './hud.js'
import {denied} from './authority.js'

const floor=new T.Plane(new T.Vector3(0,1,0),0)
const tmp=new T.Vector3()
export class BrushTool {
  constructor(game){
    this.game=game
    this.size=1
    this.tool=null
    this.preview=$('brushCursor')
    this.bar=$('brushBar')
    const canvas=game.view.canvas
    // A stroke owns its pointer. A right drag and the wheel still control the camera.
    canvas.addEventListener('pointerdown',e=>{
      if(!this.tool||e.button!==0)return
      e.stopImmediatePropagation()
      if(this.stroke||!this.allowed())return
      canvas.setPointerCapture(e.pointerId)
      this.stroke={pid:e.pointerId,brush:this.tool.id,local:this.local,size:this.size,points:[]}
      this.sample(e)
    },true)
    canvas.addEventListener('pointermove',e=>{
      if(!this.tool)return
      if(this.stroke?.pid===e.pointerId)e.stopImmediatePropagation()
      this.sample(e)
    },true)
    for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
      if(!this.stroke||this.stroke.pid!==e.pointerId)return
      e.stopImmediatePropagation()
      const finish=type==='pointerup'&&this.allowed()
      if(finish)this.sample(e)
      const target=this.stroke
      this.stroke=null;this.trail()
      if(finish)this.apply(target)
    },true)
    canvas.addEventListener('pointerleave',()=>this.preview.hidden=true)
    window.addEventListener('blur',()=>{this.stroke=null;this.trail();this.preview.hidden=true})
  }
  get local(){
    const v=this.game.view
    return !!v.detail||v.nav.zoom>12
  }
  allowed(){
    const a=this.game,v=a.view
    return !(a.cinema||a.setup||a.waiting||a.panels.type||v.mode||v.flight||v.station||v.object.vacant||v.object.meta.gas)
  }
  select(id){
    const a=this.game,v=a.view
    this.close()
    a.togglePower(null)
    a.tour.stop()
    if(!this.allowed())return
    const reason=denied(a.u,'paint',{brush:id})
    if(reason){a.hud.toast(reason,'lock');return}
    const tool=BRUSHES.find(p=>p.id===id)
    if(!tool)return
    if(v.detail){
      const d=v.detail
      d.avatar?.release()
      if(d.indoor!==null){if(d.avatar)d.avatar.interact();else d.reset()}
      d.showPowers=false
    }
    this.tool=tool
    this.bar.hidden=false
    document.body.classList.add('painting')
    this.menu()
    a.refresh()
  }
  close(){
    if(!this.tool)return
    document.body.classList.remove('painting')
    this.tool=null;this.stroke=null;this.trail()
    this.bar.hidden=this.preview.hidden=true
  }
  menu(){
    const tool=this.tool
    if(!tool)return
    const animal=['fox','stag'].includes(tool.id)
    this.preview.style.setProperty('--tint',tool.color)
    this.bar.style.setProperty('--tint',tool.color)
    put(this.bar,'<div class="paintHeading">'+icon(tool.icon,19)+'<b>'+tool.name+'</b><span>'+(animal?'Click near a settlement':'Drag to paint')+' · Esc to finish</span></div>'+
      '<div class="paintRow">'+btn('data-panel="brushes"','brush','World brushes','Change brushes','iconBtn',19)+
      (animal?'':Array.from(['Small','Medium','Large'],(label,i)=>'<button data-radius="'+i+'" aria-pressed="'+(this.size===i)+'">'+label+'</button>').join(''))+
      btn('data-action="putAway"','close','Finish painting','Esc','iconBtn',16)+'</div>')
  }
  trail(){ $('brushTrail').replaceChildren() }
  sample(e){
    const v=this.game.view,x=e.clientX,y=e.clientY
    const tool=this.tool,stroke=this.stroke,local=stroke?.local??this.local
    const range=rangeOf(this.size,local)
    let point,rad
    const d=v.detail
    if(d){
      const hit=v.ray(x,y,d.cam).intersectPlane(floor,tmp)
      if(hit&&hit.length()<138){
        const projected=v.project(hit,d.cam)
        point=hit.applyMatrix4(d.plan.frame).normalize().toArray()
        rad=.5*v.h*range/d.unit/Math.tan(d.cam.fov*Math.PI/360)/Math.max(.01,projected.depth)
      }
    }else{
      point=v.object.surfacePoint(x,y)
      if(point){
        const p=tmp.fromArray(point).multiplyScalar(v.object.geo.snap(point)).applyMatrix4(v.object.group.matrix)
        rad=v.pixelRadius(range,v.project(p).depth)
      }
    }
    const animal=['fox','stag'].includes(tool.id)
    const size=animal?30:clamp(Math.round(rad*2),10,v.h*.8)
    this.preview.hidden=!point
    if(!point)return
    this.preview.style.cssText='--tint:'+tool.color+';width:'+size+'px;height:'+size+'px;left:'+x+'px;top:'+y+'px'
    if(!stroke||e.pointerId!==stroke.pid||stroke.points.length>=PAINT_LIMIT)return
    if(animal&&stroke.points.length||stroke.points.some(q=>dot(q,point)>1-.5*(range*.55)**2))return
    stroke.points.push(point)
    const spot=this.preview.cloneNode()
    spot.removeAttribute('id')
    $('brushTrail').append(spot)
  }
  apply(target){
    const a=this.game,v=a.view,u=a.u,brush=target.brush
    const res=u.intervene('paint',{id:v.id,ix:v.ix,target})
    a.hud.toast(res.description||res.reason,this.tool.icon,2150)
    if(!res.ok)return
    a.music.cue(['wildfire','snow'].includes(brush)?'wrath':'grace')
    v.object.sync(u,v.object.focus||0)
    const d=v.detail
    if(d){
      d.sync()
      if(brush==='spring')d.manifest('rain')
      if(!d.avatar&&(brush==='fox'||brush==='stag')){
        const i=d.life.members.findIndex(m=>m.guest===res.guest)
        if(i!==-1){this.close();d.followVisitor(i)}
      }
    }
    a.refresh();a.save()
  }
}
