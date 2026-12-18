const fs=require('node:fs')
const sharp=require('sharp')
const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><defs><radialGradient id="b"><stop stop-color="#24445c"/><stop offset="1" stop-color="#070f21"/></radialGradient><linearGradient id="g" x2=".7" y2="1"><stop stop-color="#fff3bc"/><stop offset=".68" stop-color="#ffd27f"/><stop offset="1" stop-color="#ad742e"/></linearGradient></defs><rect x="4" y="4" width="248" height="248" rx="53" fill="url(#b)"/><g fill="none" stroke="url(#g)"><circle cx="128" cy="128" r="79" stroke-width="6"/><ellipse cx="128" cy="128" rx="118" ry="41" transform="rotate(-30 128 128)" stroke-width="7"/></g><path fill="url(#g)" d="M128 13L142 111L206 128L142 144L128 243L114 144L50 128L114 111Z M75 72L108 98L99 108Z M180 72L158 108L148 98Z M75 184L108 158L99 148Z M180 184L158 148L148 158Z"/><circle cx="128" cy="128" r="10" fill="#1d3046"/><circle cx="206" cy="78" r="11" fill="#ffedae"/></svg>')
;(async()=>{
 const sizes=[16,24,32,48,64,128,256]
 const buffers=await Promise.all(sizes.map(size=>sharp(svg).resize(size).png().toBuffer()))
 const header=Buffer.alloc(6+16*sizes.length)
 header.writeUInt16LE(1,2);header.writeUInt16LE(sizes.length,4)
 let cursor=header.length
 sizes.forEach((size,i)=>{
   const o=6+i*16
   header[o]=header[o+1]=size&255
   header.writeUInt16LE(1,o+4);header.writeUInt16LE(32,o+6)
   header.writeUInt32LE(buffers[i].length,o+8)
   header.writeUInt32LE(cursor,o+12)
   cursor+=buffers[i].length
 })
 fs.writeFileSync('windows/Aeons.ico',Buffer.concat([header,...buffers]))
})().catch(e=>{console.error(e);process.exitCode=1})
