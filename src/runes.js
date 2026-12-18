// The contest uses a small integer language. Its compiler emits only the
// opcodes below. A program has no access to the host or the simulation.
export const CODE_LIMIT=8192
export const MEMORY=n=>4097+4*n
const priority=new Map([['or',1],['and',2],['|',3],['^',4],['&',5],['==',6],['!=',6],
  ['<',7],['<=',7],['>',7],['>=',7],['<<',8],['>>',8],['+',9],['-',9],['*',10],['/',10],['%',10]])
const functions=new Map([['min',2],['max',2],['abs',1]])
const builtin=new Set(['n','k','w','h','data','mem','end','if','else','while','return','break','continue','and','or','not',...functions.keys()])
function fault(line,message){
  throw new Error('Line '+line+' · '+message)
}
function lex(source,line){
  const code=source.split('#',1)[0],tokens=[]
  const pattern=/\s+|[a-zA-Z_][a-zA-Z_0-9]*|\d+|==|!=|<=|>=|>>|<<|[()\[\],+\-*/%&|^=<>]/y
  let i=0
  while(i<code.length){
    pattern.lastIndex=i
    const m=pattern.exec(code)
    if(!m)fault(line,'Unexpected character in column '+(i+1)+'.')
    if(m[0].trim())tokens.push(m[0])
    i=pattern.lastIndex
  }
  return tokens
}
export function compile(source){
  if(typeof source!=='string'||source.length>CODE_LIMIT)throw new Error('Program too long.')
  const lines=source.replace(/\r\n?/g,'\n').split('\n')
  if(lines.length>300)throw new Error('Limit the program to 300 lines.')
  const slots=new Map(['n','k','w','h'].map((name,i)=>[name,i]))
  const blocks=[],code=[]
  let returned=false
  for(let row=0;row<lines.length;row++){
    const line=row+1,ts=lex(lines[row],line)
    if(!ts.length)continue
    let at=0
    const fail=msg=>fault(line,msg)
    const take=()=>ts[at++]
    const need=s=>{if(take()!==s)fail('Expected '+s+'.')}
    const emit=(op,arg=0)=>{code.push({op,arg,line});return code.length-1}
    const patch=(n,pos=code.length)=>{code[n].arg=pos}
    function expr(prec=0,depth=0){
      if(depth>32)fail('Expression too deep.')
      const t=take()
      if(t==='('){expr(0,depth+1);need(')')}
      else if(t==='-'||t==='not'){expr(11,depth+1);emit(t==='-'?'negate':'not')}
      else if(functions.has(t)){
        need('(')
        expr(0,depth+1)
        if(functions.get(t)===2){need(',');expr(0,depth+1)}
        need(')');emit(t)
      }else if(t==='data'||t==='mem'){
        need('[');expr(0,depth+1);need(']');emit(t)
      }else if(slots.has(t))emit('load',slots.get(t))
      else if(t&&/^[0-9]+$/.test(t)){
        const n=Number(t)
        if(n>2147483647)fail('Number exceeds the signed 32-bit range.')
        emit('const',n)
      }else if(t&&/^[a-zA-Z_]/.test(t))fail('Unknown variable “'+t.slice(0,30)+'”. Assign it first.')
      else fail('Expected a value.')
      while(at<ts.length){
        const op=ts[at],p=priority.get(op)
        if(!p||p<prec)break
        at++
        if(op==='and'||op==='or'){
          const skip=emit(op)
          expr(p+1,depth+1)
          emit('bool')
          patch(skip)
        }else{
          expr(p+1,depth+1)
          emit(op)
        }
      }
    }
    const first=take(),top=blocks.at(-1)
    if(first==='if'||first==='while'){
      if(blocks.length>=32)fail('Too many nested blocks.')
      const start=code.length
      expr()
      blocks.push({kind:first,start,exit:emit('ifZero'),breaks:[],line})
    }else if(first==='else'){
      if(top?.kind!=='if')fail('An else needs an open if.')
      const n=emit('jump')
      patch(top.exit);top.exit=n;top.kind='else'
    }else if(first==='end'){
      if(!top)fail('No open block to end.')
      blocks.pop()
      if(top.kind==='while')emit('jump',top.start)
      patch(top.exit)
      for(const n of top.breaks)patch(n)
    }else if(first==='break'||first==='continue'){
      let b=blocks.length-1
      while(b>=0&&blocks[b].kind!=='while')b--
      if(b<0)fail(first+' requires a loop.')
      if(first==='continue')emit('jump',blocks[b].start)
      else blocks[b].breaks.push(emit('jump'))
    }else if(first==='return'){
      expr();emit('return');returned=true
    }else if(first==='mem'){
      need('[');expr();need(']');need('=');expr();emit('write')
    }else{
      if(!/^[A-Za-z_]\w{0,31}$/.test(first)||builtin.has(first))fail('Use a writable variable name.')
      need('=');expr()
      if(!slots.has(first))slots.set(first,slots.size)
      if(slots.size>128)fail('Too many variables.')
      emit('store',slots.get(first))
    }
    if(at<ts.length)fail('Unexpected text after the statement.')
    if(code.length>4096)fail('Program exceeds 4,096 instructions.')
  }
  if(blocks.length)fault(blocks.at(-1).line,'Missing end.')
  if(!returned)throw new Error('The program must return an integer.')
  return {code,slots:slots.size}
}

// One opcode costs one operation. Jumps, memory accesses and arithmetic all
// count. In particular even a loop with an empty body consumes its budget.
export function run({code,slots},{data,k=0,w=0,h=0},budget){
  const n=data.length
  if(n>8192||!Number.isSafeInteger(budget)||budget<0||budget>4000000)throw new Error('Invalid program input.')
  const vars=new Int32Array(slots),seen=new Uint8Array(slots)
  vars.set([n,k,w,h]);seen.fill(1,0,4)
  const mem=new Int32Array(MEMORY(n)),stack=new Int32Array(256)
  let pc=0,sp=0,ops=0
  while(pc<code.length){
    const {op,arg,line}=code[pc++]
    if(++ops>budget)fault(line,'Operation budget exceeded. Try a faster algorithm.')
    if(sp<0||sp>=stack.length-1)fault(line,'Invalid expression.')
    let a,b
    switch(op){
      case 'jump':pc=arg;break
      case 'ifZero':if(!stack[--sp])pc=arg;break
      case 'const':stack[sp++]=arg;break
      case 'load':if(!seen[arg])fault(line,'Variable has no value on this path.')
        stack[sp++]=vars[arg];break
      case 'store':vars[arg]=stack[--sp];seen[arg]=1;break
      case 'write':
        b=stack[--sp];a=stack[--sp]
        if(a<0||a>=mem.length)fault(line,'Memory index out of bounds.')
        mem[a]=b;break
      case 'data':case 'mem':{
        const input=op==='data'?data:mem
        a=stack[sp-1]
        if(a<0||a>=input.length)fault(line,op+' index out of bounds.')
        stack[sp-1]=input[a];break
      }
      case 'and':case 'or':
        a=stack[--sp]
        if(op==='and'?!a:!!a){stack[sp++]=a?1:0;pc=arg}
        break
      case 'bool':stack[sp-1]=stack[sp-1]?1:0;break
      case 'not':stack[sp-1]=stack[sp-1]?0:1;break
      case 'negate':stack[sp-1]=-stack[sp-1];break
      case 'abs':stack[sp-1]=Math.abs(stack[sp-1]);break
      case 'return':return {value:stack[--sp],ops}
      default:
        b=stack[--sp];a=stack[sp-1]
        if(!b&&(op==='/'||op==='%'))fault(line,'Division by zero.')
        switch(op){
          case '+':a+=b;break
          case '-':a-=b;break
          case '*':a=Math.imul(a,b);break
          case '/':a=Math.trunc(a/b);break
          case '%':a%=b;break
          case '&':a&=b;break
          case '^':a^=b;break
          case '|':a|=b;break
          case '<<':a<<=b;break
          case '>>':a>>=b;break
          case '<':a=a<b;break
          case '<=':a=a<=b;break
          case '>':a=a>b;break
          case '>=':a=a>=b;break
          case '==':a=a===b;break
          case '!=':a=a!==b;break
          case 'max':a=Math.max(a,b);break
          case 'min':a=Math.min(a,b);break
          default:fault(line,'Unknown instruction.')
        }
        stack[sp-1]=a
    }
  }
  throw new Error('Program finished without a return value.')
}
