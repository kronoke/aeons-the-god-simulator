import * as T from 'three'
import {Batch,dispose,pbr} from './shape.js'
import {Sculpt} from './people.js'
import {terrainPaint} from './surface.js'
import {landscapePaint,firepit} from './villageArt.js'
import {Weather} from './weather.js'

// The first visit changes the lighting for the entire planet. Queue those
// shader variants while the player is looking at the globe. Use the actual
// material factories but no live scene, settlement, residents or history.
export function prepareStreetLighting(renderer,camera){
  if(!renderer.extensions.has('KHR_parallel_shader_compile'))return null
  const scene=new T.Scene()
  scene.fog=new T.FogExp2(0xfce1af,0)
  const sun=new T.DirectionalLight()
  sun.castShadow=true
  scene.add(sun,new T.DirectionalLight(),new T.HemisphereLight())
  const fire=firepit(scene,true)
  new Weather(scene,0)
  const batch=new Batch()
  const frame=new T.Matrix4()
  for(const type of ['matte','shade','shine'])batch.add('box',0xffffff,frame,0,0,0,1,1,1,0,type)
  batch.finish(scene)
  const part=new Sculpt()
  part.oval(0xffffff,0,0,0,1,1,1,undefined,6)
  part.finish(scene)
  const {soil,ocean}=terrainPaint(true,false)
  const ground=landscapePaint({value:new T.Vector4()})
  for(const material of [soil,ocean,ground,pbr(),pbr({side:T.DoubleSide})]){
    // The renderer needs the number of color channels to choose the correct
    // shader. No geometry is drawn or uploaded for these samples.
    const g=new T.BufferGeometry()
    if(material.vertexColors)g.setAttribute('color',new T.Float32BufferAttribute([],material===ground?4:3))
    scene.add(new T.Mesh(g,material))
  }
  // compile queues work without waiting for a graphics driver status read.
  // Keep the materials until a real street has acquired the compiled programs.
  renderer.compile(scene,camera)
  fire.group.visible=false
  renderer.compile(scene,camera)
  return ()=>dispose(scene)
}
