const actionable='button:enabled, input:enabled, textarea:enabled, select:enabled, summary, [tabindex="0"]'
const available=el=>!!el?.isConnected&&el.getClientRects().length&&
  !el.closest('[inert],[hidden]')&&getComputedStyle(el).visibility!=='hidden'

// Keep keyboard navigation attached to the same command across live
// population, weather and construction updates. Never substitute a different
// command just because it occupies the same row as the old one.
export function captureFocus(root,el=document.activeElement){
  if(!el||el===root||!root.contains(el)||!el.matches(actionable))return
  const keys=Object.entries(el.dataset).filter(([key])=>!['title','desc'].includes(key))
  if(!el.id&&!keys.length)return
  return {tag:el.tagName,id:el.id,keys}
}
export function restoreFocus(root,saved){
  if(!saved)return false
  const {id,tag,keys}=saved
  for(const el of root.querySelectorAll(tag)){
    if(el.id!==id||el.disabled||!keys.every(([key,val])=>el.dataset[key]===val)||!available(el))continue
    el.focus({preventScroll:true})
    return true
  }
  return false
}
export function cycleFocus(root,e){
  if(e.key!=='Tab')return
  const items=Array.from(root.querySelectorAll(actionable)).filter(available)
  const first=items[0],last=items.at(-1)
  if(first&&(!items.includes(e.target)||e.shiftKey&&e.target===first||!e.shiftKey&&e.target===last)){
    e.preventDefault()
    ;(e.shiftKey?last:first).focus()
  }
}
