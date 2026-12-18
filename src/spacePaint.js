import * as T from 'three'
import {pbr,shape,haloTexture} from './shape.js'
import {clamp,rng,TAU} from './core.js'

// Procedural light field for reflections in the hull, lacquer and glass.
// Three filters the radiance map for each material's roughness.
export function hangarSky(){
  const w=256,h=128,texels=new Uint8Array(w*h*4)
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const lon=x/w*TAU,t=y/h
    const roof=t>.5,lamps=roof&&Math.abs(t-.72)<.04&&Math.sin(lon*8)>.08
    const strip=t>.49&&t<.57&&Math.cos(lon*6)<-.48
    const dome=roof?Math.exp(-((t-.59)**2)*32):0
    const fill=.44+.22*Math.cos(lon*2.6)
    const color=lamps?[255,243,211]:strip?[176,234,252]:[51+110*dome*fill,66+152*dome*fill,86+167*dome*fill]
    const i=(x+w*y)*4
    for(let j=0;j<3;j++)texels[i+j]=Math.round(clamp(color[j],0,255))
    texels[i+3]=255
  }
  const tex=new T.DataTexture(texels,w,h)
  tex.mapping=T.EquirectangularReflectionMapping
  tex.colorSpace=T.SRGBColorSpace;tex.needsUpdate=true
  return tex
}
export function shadowPad(parent,x,z,width,depth=width,opacity=.73,y=.038){
  const mat=new T.MeshBasicMaterial({color:0x020713,map:haloTexture(),transparent:true,opacity,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3})
  mat.map.userData.shared=true
  const p=new T.Mesh(shape('plane'),mat)
  p.position.set(x,y,z);p.scale.set(width,1,depth)
  parent.add(p)
  return p
}
export function print(width,height,draw){
  const canvas=document.createElement('canvas')
  canvas.width=width;canvas.height=height
  draw(canvas.getContext('2d'),width,height)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
export function deckSurface(){
  const tile=print(768,768,(c,w,h)=>{
    c.fillStyle='#23364a';c.fillRect(0,0,w,h)
    const r=rng(912)
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      c.save();c.translate(i*256,j*256)
      const g=c.createLinearGradient(0,0,32,256)
      g.addColorStop(0,i===1?'#607989':'#526a7d');g.addColorStop(1,i===1?'#526679':'#405369')
      const corners=[[18,2],[239,2],[254,17],[254,239],[239,254],[17,254],[2,239],[2,18]]
      c.beginPath()
      for(const [x,y] of corners)c.lineTo(x,y)
      c.closePath();c.fillStyle=g;c.fill();c.strokeStyle='#98a9b6';c.stroke()
      c.fillStyle='#3b4b5c';c.fillRect(16,227,79,7)
      c.fillStyle='#a2b6bd';c.fillRect(16,236,79,1)
      for(const a of [20,236])for(const b of [20,236]){
        c.fillStyle='#263a4d';c.beginPath();c.arc(a,b,3,0,TAU);c.fill()
      }
      for(let k=0;k<5;k++){
        c.fillStyle='#8796a5';c.fillRect(178+k*10,21,6,4)
      }
      if(i===2&&j===1){
        c.fillStyle='#223147';c.fillRect(25,62,201,74)
        for(let k=0;k<11;k++){c.fillStyle='#3e4f61';c.fillRect(29,66+6*k,192,3)}
      }
      c.restore()
    }
    for(let i=0;i<8500;i++){
      c.fillStyle=r()>.5?'#fff1':'#0001';c.fillRect(r()*w,r()*h,r()*5,.87)
    }
  })
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.repeat.set(5,5)
  return pbr({map:tile,roughness:.39,metalness:.31})
}
export function sign(parent,f,text,subline,color,w,h,night=false){
  const map=print(768,144,(ctx,width,height)=>{
    const bg=ctx.createLinearGradient(0,0,width,0)
    bg.addColorStop(0,'#0c2332');bg.addColorStop(1,'#091728')
    const accent='#'+color.toString(16).padStart(6,'0')
    ctx.fillStyle=bg;ctx.fillRect(0,0,width,height)
    ctx.fillStyle=accent
    ctx.fillRect(0,0,9,height);ctx.fillRect(width-9,0,9,height)
    ctx.fillRect(17,9,110,4);ctx.fillRect(width-127,9,110,4)
    ctx.textAlign='center';ctx.textBaseline='middle'
    ctx.fillStyle=night?'#ff9978':'#f0fbff'
    ctx.font='800 63px Manrope, Segoe UI, sans-serif'
    ctx.fillText(text.toUpperCase(),width/2,subline?53:75,width-47)
    if(subline){
      ctx.fillStyle=accent;ctx.font='800 32px Manrope, Segoe UI, sans-serif'
      ctx.fillText(subline.toUpperCase(),width/2,113,width-45)
    }
  })
  const display=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}))
  display.applyMatrix4(f);parent.add(display)
  return display
}
