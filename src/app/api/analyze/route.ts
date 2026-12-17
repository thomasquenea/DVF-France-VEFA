import {NextRequest,NextResponse} from 'next/server';
import {geocodeAdresse} from '@/lib/geocode';
import {discoverDepartments} from '@/lib/geography';
import {fetchDVFRows,type RawDVFRow} from '@/lib/dvf';
import {processVefaRows,type Req,type Result} from '@/lib/vefa';
const validDate=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export const maxDuration=300;
export async function POST(req:NextRequest){
 try{
   const b=await req.json() as Partial<Req>;
   const p:Req={adresse:b.adresse||'',rayon_m:b.rayon_m??2000,date_debut:b.date_debut??'2024-01-01',date_fin:b.date_fin??'2026-06-30',scope:b.scope??'rayon',detecter_limitrophes:b.detecter_limitrophes??true,departements_supplementaires:b.departements_supplementaires??[]};
   if(typeof p.adresse!=='string'||p.adresse.trim().length<2||p.adresse.length>250||!validDate(p.date_debut)||!validDate(p.date_fin)||p.date_debut>p.date_fin||Number(p.date_fin.slice(0,4))-Number(p.date_debut.slice(0,4))>5||!Number.isFinite(p.rayon_m)||p.rayon_m<100||p.rayon_m>5000||!['rayon','commune'].includes(p.scope)||!Array.isArray(p.departements_supplementaires)||p.departements_supplementaires.length>8||!p.departements_supplementaires.every(d=>/^(?:\d{2}|2[AB]|97[1-6])$/.test(d)))return NextResponse.json({error:'Paramètres invalides (adresse, dates ou rayon 100–5 000 m).'}, {status:400});
   const geocode=await geocodeAdresse(p.adresse.trim());
   if(!geocode.departement||!geocode.citycode)return NextResponse.json({error:'Commune ou département non identifié.'},{status:400});
   const detection=p.scope==='rayon'&&p.detecter_limitrophes?await discoverDepartments(geocode,p.rayon_m):{codes:[geocode.departement],incomplete:false};
   const departements=[...new Set([...detection.codes,...p.departements_supplementaires])];
   const avertissements:string[]=[];
   if(detection.incomplete)avertissements.push('Détection limitrophe incomplète ; ajoutez les codes départementaux manuellement.');
   if(p.date_fin>='2026-01-01'&&p.date_debut<='2026-12-31')avertissements.push('Millésime 2026 : livraison au 16/12/2026 limitée au 30 juin.');
   if(p.date_debut<'2022-01-01')avertissements.push('La couverture historique peut être partielle (2021 : second semestre dans la livraison actuelle).');
   const acts:Result['acts']=[];let loaded=0;
   // Complete each millésime independently to reduce peak memory.
   for(let year=Number(p.date_debut.slice(0,4));year<=Number(p.date_fin.slice(0,4));year++){
     const rows:RawDVFRow[]=[];
     for(const dept of departements){
       try{const response=await fetchDVFRows(dept,year);if(response.missing)avertissements.push(`DVF ${year} — ${dept} indisponible.`);else{loaded++;for(const row of response.rows)rows.push(row);}}
       catch(e){avertissements.push(`DVF ${year} — ${dept} : ${e instanceof Error?e.message:'chargement impossible'}`);}
     }
     acts.push(...processVefaRows(rows,p,geocode));
   }
   if(!loaded)return NextResponse.json({error:'Aucune source DVF chargée. '+avertissements.join(' ')},{status:502});
   const result:Result={geocode,params:p,acts:acts.sort((a,b)=>a.date.localeCompare(b.date)),departements,avertissements};
   return NextResponse.json({success:true,result});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Erreur interne'},{status:500});}
}
