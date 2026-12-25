import {allowRequest, tableRequest} from './table.js';

// An anonymous table is separate from any signed-in save, even on the same device.
// The host still decides who may visit a private site.
export async function visitorTable(request,db,userId) {
  const url=new URL(request.url);
  const guest=!userId||url.searchParams.get('guest')==='1';
  const cookie=request.headers.get('cookie')||'';
  const id=/(?:^|;\s*)cl_table=([a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})(?:;|$)/.exec(cookie)?.[1];
  const key=guest?'guest:'+(request.headers.get('cf-connecting-ip')||id||'local'):userId;
  if(!allowRequest(key))return Response.json({error:'slow_down'},{status:429,headers:{'Retry-After':'5','Cache-Control':'no-store'}});
  const token=guest?(id||crypto.randomUUID()):null;
  const player=guest?'guest/'+token:userId;
  const res=await tableRequest(request,db,player);
  if(guest&&!id&&res.ok){
    res.headers.set('Set-Cookie','cl_table='+token+'; Path=/api/table; Max-Age=2592000; SameSite=Strict; HttpOnly'+(url.protocol==='https:'?'; Secure':''));
  }
  res.headers.set('X-Table-Guest',guest?'1':'0');
  res.headers.set('X-Table-Owner',userId?'1':'0');
  return res;
}
