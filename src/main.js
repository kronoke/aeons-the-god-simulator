import {Game} from './game.js'
import {Universe} from './sim.js'
import {mark} from './icons.js'
const loading=document.querySelector('#loading')
loading.querySelector('.loadMark').innerHTML=mark
async function start(){
  try{
    const game=new Game()
    await game.start()
    if(__DEV__){
      window.game=game
      window.show=(t=0,mode=0,id=0,ix=2,zoom=1,time=0)=>{
        if(game.setup)game.setup.commit()
        const u=game.u
        game.clock.paused=true
        u.step(Math.max(0,t-u.t))
        game.notice=null;game.unlocked=null
        game.open(mode,id,ix,null,false)
        const view=game.view
        if(zoom!==1&&mode===0)view.focusSurface(view.object.sites[0],zoom,true)
        else view.nav.zoom=view.nav.targetZoom=zoom
        game.visualTime=time
        game.refresh()
        view.draw(time,u,.1)
        return [game.u.observer.age,view.nodes.length,view.renderer.info.render]
      }
    }
  }catch(e) {
    console.error(e)
    loading.querySelector('small').textContent='Unable to start the 3D view. Enable hardware acceleration and WebGL 2, then reopen the game.'
  }
}
requestAnimationFrame(()=>requestAnimationFrame(start))
