import {timingSafeEqual} from 'crypto';
import {NextRequest,NextResponse} from 'next/server';
import {safeUrl,type WebCandidate} from '@/lib/programs';
export const maxDuration=30;
export async function POST(req:NextRequest){
 const key=process.env.BRAVE_SEARCH_API_KEY,access=process.env.BRAVE_SEARCH_ACCESS_CODE;
 if(!key||!access)return NextResponse.json({error:'Recherche web automatique non configurée. Utilisez les liens de recherche manuelle ou ajoutez BRAVE_SEARCH_API_KEY dans Vercel.'},{status:503});
 try{
   const {address,scope,code}=await req.json() as {address:unknown;scope:unknown;code:unknown};
   if(typeof code!=='string'||code.length>500||Buffer.byteLength(code)!==Buffer.byteLength(access)||!timingSafeEqual(Buffer.from(code),Buffer.from(access)))return NextResponse.json({error:'Code d’accès incorrect.'},{status:403});
   if(typeof address!=='string'||address.length<5||address.length>250||!['seloger','web'].includes(String(scope)))return NextResponse.json({error:'Adresse invalide'},{status:400});
   const query=(scope==='seloger'?'site:selogerneuf.com ':'')+'programme immobilier neuf '+address+' logements résidence';
   const url=new URL('https://api.search.brave.com/res/v1/web/search');
   url.search=new URLSearchParams({q:query,count:'12',country:'FR',search_lang:'fr',safesearch:'moderate'}).toString();
   const r=await fetch(url,{headers:{Accept:'application/json','X-Subscription-Token':key},signal:AbortSignal.timeout(15000),cache:'no-store'});
   if(!r.ok)return NextResponse.json({error:'Recherche web indisponible : HTTP '+r.status},{status:502});
   const d=await r.json();const results:WebCandidate[]=(d.web?.results||[]).slice(0,12).map((x:{title?:string;url?:string;description?:string})=>({title:String(x.title||'').slice(0,250),url:safeUrl(x.url),description:String(x.description||'').replace(/<[^>]*>/g,'').slice(0,800)})).filter((x:WebCandidate)=>x.url);
   return NextResponse.json({results,query});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Recherche impossible'},{status:500});}
}
