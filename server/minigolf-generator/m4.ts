import {closeLoop} from '../../shared/woodland/course';
import {meshInstruction,validateMesh} from '../../shared/woodland/mesh';
import {createHash} from 'node:crypto';
import {z} from 'zod';

export const Brief=z.object({prompt:z.string().trim().min(4).max(480)}).strict();
export function makePlanner(request:typeof fetch=fetch){
 const cache=new Map<string,{until:number,job:Promise<unknown>}>();
 let used=0,day='';
 return async (owner:string,input:unknown,key:string,limit:number)=>{
  const {prompt}=Brief.parse(input);
  if(!key||!Number.isSafeInteger(limit)||limit<1||limit>20)throw Error('M4_DISABLED');
  const id=createHash('sha256').update(JSON.stringify([owner,prompt])).digest('hex');
  const now=Date.now(),date=new Date(now).toISOString().slice(0,10);
  for(const [k,v] of cache)if(v.until<now)cache.delete(k);
  const hit=cache.get(id);
  if(hit)return {design:await hit.job,cached:true};
  if(date!==day){day=date;used=0}
  if(used>=limit)throw Error('M4_LIMIT');
  used++;
  const job=(async()=>{
   const r=await request('https://api.minimax.io/v1/chat/completions',{
    method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({model:'MiniMax-M4',max_tokens:4096,stream:false,
     messages:[{role:'system',content:meshInstruction},{role:'user',content:prompt}]})
   });
   if(!r.ok)throw Error('M4_UNAVAILABLE');
   const choice=(await r.json()).choices?.[0];
   if(choice?.finish_reason==='length'||typeof choice?.message?.content!=='string')throw Error('M4_INCOMPLETE');
   const raw=choice.message.content.replace(/<think>[\s\S]*?<\/think>/gi,'').trim().replace(/^```(?:json)?\s*|\s*```$/gi,'');
   if(raw.length>24000)throw Error('M4_SIZE');
   const design=validateMesh(JSON.parse(raw));
   return {...design,layout:closeLoop(design.layout)}
  })();
  cache.set(id,{until:now+86400000,job});
  try{return {design:await job,cached:false}}catch(e){cache.delete(id);throw e}
 }
}
