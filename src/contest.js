import {hash,rng} from './core.js'
import {compile,run} from './runes.js'

const tasks=[
  {title:'An empty sky',prize:'Shared power',limit:36,base:120,
   description:'A relay charges k units per star. Return the total energy left over after charging each star separately. A star with less than k contributes zero.',
   brief:'The sample program counts dim stars. Fix the comparison and the amount added.',
   inputs:'1 to 4,096 stars. Both k and each energy reading are between 0 and 1,000.',
   hint:'Only stars brighter than k have energy left. For a reading of 9 and k of 4, add 5 to the total.',
   examples:[[[2,9,4,7],4],[[1,0,2],3],[[7,7],0]],
   start:['# Repair the two marked lines','total = 0','i = 0','while i < n','    if data[i] < k     # which stars contribute?','        total = total + 1    # how much?','    end','    i = i + 1','end','return total']},
  {title:'The relay line',prize:'Full control',limit:60,base:160,
   description:'Some stars interfere with their neighbors. Choose any number of stars from a line. No two chosen positions may be adjacent. Return the largest possible sum of their energy. You may choose none.',
   brief:'Choosing the brightest star first can fail. The two ends of [6, 9, 6] give 12.',
   inputs:'1 to 4,096 stars with signed energy readings from −1,000 to 1,000. The first and last positions are separate ends.',
   hint:'Keep the best answer for one position back and two positions back. At each star compare taking it and skipping it. Use max(a, b) to choose.',
   examples:[[[6,9,6]],[[1,2,3,1]],[[-7,-2,-5]],[[4,1,1,9,1]]],
   start:['# Read from the left end of the line','i = 0','while i < n','    # Decide whether to include data[i]','    i = i + 1','end','return 0']},
  {title:'The last horizon',prize:'Legendary',limit:132,base:240,
   description:'Each reading is the height of a column of light, one unit wide. Find the largest rectangle that fits under consecutive columns. Return its area, the number of columns multiplied by the shortest height in that interval.',
   brief:'For [2, 1, 5, 6, 2, 3], the rectangle under 5 and 6 has area 10. A single column also counts.',
   inputs:'1 to 8,192 heights between 0 and 4,096. Brute force will exceed the operation limit.',
   examples:[[[2,1,5,6,2,3]],[[4,4,4]],[[9,0,9]],[[3,2,1]]],
   start:['# Find the largest area','best = 0','','return best']},
  {title:'Out of time',prize:'Legendary',limit:390,base:550,
   description:'Each signal carries its arrival date. Count the pairs of indices i and j for which i < j but data[i] > data[j]. Equal dates do not count. Return the number of pairs.',
   brief:'For [3, 1, 2], the first signal is later than both others. The answer is 2.',
   inputs:'1 to 8,192 readings between 0 and 4,095. Brute force will exceed the operation limit.',
   examples:[[[3,1,2]],[[5,4,3,2,1]],[[1,1,1]],[[2,4,1,3,5]]],
   start:['# Count pairs that arrived out of order','pairs = 0','','return pairs']}
]
export const prizes=tasks.slice(0,3).map(t=>t.prize)
export const taskIndex=(signal,tier)=>tier<2?tier:2+(hash(signal.evidence,signal.attempt,5090)%2)
export const exercise=(signal,tier)=>tasks[taskIndex(signal,tier)]
export const budgetFor=(task,n)=>task.base+task.limit*n
function excess(data,k){return data.reduce((sum,n)=>sum+Math.max(0,n-k),0)}
function relay(data){
  let a=0,b=0
  for(const energy of data)[a,b]=[b,Math.max(b,a+energy)]
  return b
}
function horizon(data){
  const stack=[]
  let best=0
  for(let i=0;i<=data.length;i++){
    const height=data[i]||0
    let start=i
    while(stack.length&&stack.at(-1).height>height){
      const h=stack.pop()
      start=h.start
      best=Math.max(best,(i-start)*h.height)
    }
    if(height&&stack.at(-1)?.height!==height)stack.push({start,height})
  }
  return best
}
function inverted(data){
  const counts=new Int32Array(4097)
  let result=0
  for(let i=data.length-1;i>=0;i--){
    for(let j=data[i];j>0;j-=j&-j)result+=counts[j]
    for(let j=data[i]+1;j<counts.length;j+=j&-j)counts[j]++
  }
  return result
}
const answer=[excess,relay,horizon,inverted]
export function samples(a,tier){
  const index=taskIndex(a,tier)
  return tasks[index].examples.map(([data,k=0])=>({data,k,expected:answer[index](data,k)}))
}
function* hiddenCases(a,index){
  const r=rng(hash(a.evidence,a.attempt,index,1094))
  const max=index<2?1000:index===2?4096:4095
  const input=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
  const random=()=>Math.floor(r()*(max+1))
  const specials=[[0],[max],[1,1],[max,0,max],[0,max,0,0],Array(47).fill(max),input(38,i=>i),input(38,i=>37-i)]
  if(index===1)specials.push([-1],[-1,1000,-1,110,-500,119],[4,5,4,1,10],[-1,-3,-1000])
  for(const data of specials)yield {data,k:index===0?random():0}
  if(!index)yield {data:[10,1000,1,1000,4],k:1000}
  for(let i=0;i<23;i++){
    const n=i<8?3+Math.floor(r()*17):41+Math.floor(r()*222)
    const k=index===0?random():0
    const data=input(n,()=>{
      const v=i%7===0?Math.floor(r()*4):random()
      return index===1&&r()<.36?-v:v
    })
    yield {data,k}
  }
  const n=index<2?4096:8192
  yield {data:input(n,random),k:index?0:0}
  yield {data:input(n,i=>i%2?max:1),k:index?0:77}
  yield {data:input(n,i=>Math.floor(i*(max+1)/n)),k:index?0:533}
  yield {data:input(n,i=>max-Math.floor(i*(max+1)/n)),k:index?0:849}
}
export function grade(a,tier,source,submit=false){
  let program
  try{program=compile(source)}
  catch(error){return {ok:false,checked:0,hidden:false,rows:[],message:error.message}}
  const index=taskIndex(a,tier),task=tasks[index]
  let checked=0,peak=0
  const rows=[]
  const verify=(entry,hidden)=>{
    const {data,k}=entry
    const budget=budgetFor(task,data.length)
    let result
    try{result=run(program,entry,budget)}
    catch(e){return {ok:false,checked,hidden,rows,message:e.message}}
    const expected=entry.expected??answer[index](data,k)
    const ok=result.value===expected
    if(!hidden)rows.push({...result,ok,expected,budget})
    if(!ok)return {ok:false,checked,hidden,rows,message:hidden?'A hidden signal returned the wrong value. Check boundary cases.':'Example '+rows.length+' expected '+expected+' and received '+result.value+'.'}
    peak=Math.max(peak,result.ops/budget)
    checked++
    return null
  }
  for(const example of samples(a,tier)){
    const issue=verify(example,false)
    if(issue)return issue
  }
  if(submit)for(const entry of hiddenCases(a,index)){
    const issue=verify(entry,true)
    if(issue)return issue
  }
  return {ok:true,checked,hidden:submit,rows,peak,message:submit?'All '+checked+' signals passed.':'All examples passed. Submit to test the hidden signals.'}
}
