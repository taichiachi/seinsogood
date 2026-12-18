const crypto=require('node:crypto')
const publicKey=crypto.createPublicKey({format:'jwk',key:{"kty":"EC","x":"jKYlBIQdKZ6nFeLHFReEeou-eho6meMiimj3LYowSLE","y":"kO2mKD0LAEMIHs2qb41CUbbFATVowxuz8EEu50WCR3w","crv":"P-256"}})
let windowStart=0,count=0
module.exports=async(req,res)=>{
 const end=status=>{res.statusCode=status;res.end()}
 res.setHeader('Cache-Control','no-store')
 if(req.method!=='POST')return end(405)
 if(!req.headers['content-type']?.startsWith('application/json'))return end(415)
 if(req.headers['sec-fetch-site']!=='same-origin')return end(403)
 if(Number(req.headers['content-length'])>1024)return end(413)
 const {id,time,event,proof}=req.body||{}
 if(!['load','unlock'].includes(event)||typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!Number.isSafeInteger(time)||Math.abs(Date.now()-time)>300000)return end(400)
 if(event==='unlock'){
  if(typeof proof!=='string'||proof.length!==88||!crypto.verify('sha256',Buffer.from('unlock|'+id+'|'+time),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(proof,'base64')))return end(403)
 }
 if(Date.now()-windowStart>=60000){count=0;windowStart=Date.now()}
 if(++count>30)return end(429)
 return end(await notify(event,id))
}
async function notify(event,id) {
 const {RESEND_API_KEY,NOTIFY_TO,NOTIFY_FROM}=process.env
 if(!RESEND_API_KEY||!NOTIFY_TO||!/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(NOTIFY_TO))return 503
 const stamp=new Intl.DateTimeFormat('en-PH',{timeZone:'Asia/Manila',dateStyle:'medium',timeStyle:'medium'}).format(new Date())
 try{
  const response=await fetch('https://api.resend.com/emails',{
   method:'POST',
   headers:{'Authorization':'Bearer '+RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'cafe-'+event+'-'+id},
   body:JSON.stringify({from:NOTIFY_FROM||'Midnight Café <onboarding@resend.dev>',to:[NOTIFY_TO],subject:event==='load'?'Midnight Café • page loaded':'Midnight Café • game unlocked',text:(event==='load'?'The access page loaded. This may be a refresh and does not confirm a successful unlock.':'The game opened after a successful unlock.')+'\n'+stamp+' (Philippine time)'}),
   signal:AbortSignal.timeout(6000)
  })
  return response.ok?204:502
 }catch{return 502}
}
