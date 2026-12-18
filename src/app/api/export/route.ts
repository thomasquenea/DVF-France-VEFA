import {NextRequest,NextResponse} from 'next/server';
import {generateExcel} from '@/lib/excel';
import type {RegistryEntry,ProgramInfo} from '@/lib/programs';
import type {Result,Annotation,Grouping} from '@/lib/vefa';
export async function POST(req:NextRequest){
 try{
 const {result,annotations,grouping,programInfo,registry,registryWarnings,registryDate}=await req.json() as {result:Result;annotations:Record<string,Annotation>;grouping:Grouping;programInfo?:Record<string,ProgramInfo>;registry?:RegistryEntry[];registryWarnings?:string[];registryDate?:string};
 if(!result||!Array.isArray(result.acts)||result.acts.length>100000||!result.params||!result.geocode||!['parcelle','adresse'].includes(grouping))return NextResponse.json({error:'Résultat invalide'},{status:400});
 const buffer=await generateExcel(result,annotations||{},grouping,programInfo||{},Array.isArray(registry)?registry:[],Array.isArray(registryWarnings)?registryWarnings:[],registryDate||'');
 return new NextResponse(new Uint8Array(buffer),{headers:{'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':'attachment; filename="DVF_VEFA_programmes.xlsx"'}});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Erreur export'},{status:500});}
}
