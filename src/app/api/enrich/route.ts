import {NextRequest,NextResponse} from 'next/server';
import {fetchRegistry} from '@/lib/rnic';
import {matchRegistry,type MatchTarget,type RegistryEntry} from '@/lib/programs';
export const maxDuration=120;
export async function POST(req:NextRequest){
 try{
   const t=await req.json() as MatchTarget;
   const validArray=(a:unknown,max:number,len:number)=>Array.isArray(a)&&a.length<=max&&a.every(x=>typeof x==='string'&&x.length<=len);
   if(!validArray(t.communes,100,5)||!t.communes.every(c=>/^(?:\d{5}|2[AB]\d{3})$/.test(c))||!validArray(t.addressKeys,40000,300)||!validArray(t.parcels,40000,30))return NextResponse.json({error:'Périmètre RNIC invalide'},{status:400});
   const communes=[...new Set(t.communes)],entries:RegistryEntry[]=[],warnings:string[]=[];
   for(let i=0;i<communes.length;i+=3){
     const rows=await Promise.all(communes.slice(i,i+3).map(async c=>{try{return await fetchRegistry(c);}catch(e){warnings.push(c+' : '+(e instanceof Error?e.message:'RNIC indisponible'));return [];}}));
     entries.push(...matchRegistry(t,rows.flat()));
   }
   return NextResponse.json({entries,warnings,checkedAt:new Date().toISOString().slice(0,10),webAvailable:!!process.env.BRAVE_SEARCH_API_KEY&&!!process.env.BRAVE_SEARCH_ACCESS_CODE});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Enrichissement impossible'},{status:500});}
}
