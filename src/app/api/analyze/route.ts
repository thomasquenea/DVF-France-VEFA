import {NextRequest,NextResponse} from 'next/server';
import {geocodeAdresse} from '@/lib/geocode';
import {discoverDepartments} from '@/lib/geography';
import {fetchDVFRows,type RawDVFRow} from '@/lib/dvf';
import {processVefaRows,processSalesRows,flagRepeatedLots,type Req,type Result} from '@/lib/vefa';
const validDate=(s:unknown):s is string=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export const maxDuration=300;
export async function POST(req:NextRequest){
 try{
   const b=await req.json() as Partial<Req>;
   const p:Req={adresse:b.adresse||'',rayon_m:b.rayon_m??2000,date_debut:'2021-07-01',date_fin:'2026-06-30',scope:b.scope??'rayon',detecter_limitrophes:b.detecter_limitrophes??true,departements_supplementaires:b.departements_supplementaires??[]};
   if(typeof p.adresse!=='string'||p.adresse.trim().length<2||p.adresse.length>250||!validDate(p.date_debut)||!validDate(p.date_fin)||p.date_debut>p.date_fin||Number(p.date_fin.slice(0,4))-Number(p.date_debut.slice(0,4))>5||!Number.isFinite(p.rayon_m)||p.rayon_m<100||p.rayon_m>5000||!['rayon','commune'].includes(p.scope)||!Array.isArray(p.departements_supplementaires)||p.departements_supplementaires.length>8||!p.departements_supplementaires.every(d=>/^(?:\d{2}|2[AB]|97[1-6])$/.test(d)))return NextResponse.json({error:'Paramètres invalides (adresse, dates ou rayon 100–5 000 m).'}, {status:400});
   const geocode=await geocodeAdresse(p.adresse.trim());
   if(!geocode.departement||!geocode.citycode)return NextResponse.json({error:'Commune ou département non identifié.'},{status:400});
   const detection=p.scope==='rayon'&&p.detecter_limitrophes?await discoverDepartments(geocode,p.rayon_m):{codes:[geocode.departement],incomplete:false};
   const departements=[...new Set([...detection.codes,...p.departements_supplementaires])];
   const avertissements:string[]=[];
   if(detection.incomplete)avertissements.push('Détection limitrophe incomplète ; ajoutez les codes départementaux manuellement.');
   if(p.date_fin>='2026-01-01'&&p.date_debut<='2026-12-31')avertissements.push('Millésime 2026 : livraison au 16/12/2026 limitée au 30 juin.');
   const historyStart=p.date_debut;
   if(historyStart<'2022-01-01')avertissements.push('La couverture historique peut être partielle (2021 : second semestre dans la livraison actuelle).');
   const acts:Result['acts']=[];let loaded=0;
   // Complete each millésime independently to reduce peak memory.
   for(let year=Number(historyStart.slice(0,4));year<=Number(p.date_fin.slice(0,4));year++){
     const rows:RawDVFRow[]=[];
     for(const dept of departements){
       try{const response=await fetchDVFRows(dept,year);if(response.missing)avertissements.push(`DVF ${year} — ${dept} indisponible.`);else{loaded++;for(const row of response.rows)rows.push(row);}}
       catch(e){avertissements.push(`DVF ${year} — ${dept} : ${e instanceof Error?e.message:'chargement impossible'}`);}
     }
     const found=processVefaRows(rows,{...p,date_debut:historyStart},geocode);
     acts.push(...found.map(a=>({...a,referenceOnly:a.date<p.date_debut})));
   }
   if(!loaded)return NextResponse.json({error:'Aucune source DVF chargée. '+avertissements.join(' ')},{status:502});
   // Identifier tous les programmes via les VEFA avant de chercher les ventes
   // classiques dans les seules communes concernées, sur les mêmes millésimes.
   const anchors=[...acts];
   const jobs:{dept:string;year:number;communes:string[]}[]=[];
   for(const dept of departements){
     const communes=[...new Set(anchors.flatMap(a=>[a.code_commune,...(a.addressKeys||[]).map(k=>k.split('|')[0].toUpperCase())]).filter(c=>c.startsWith(dept)))].sort();
     if(!communes.length)continue;
     for(let year=Number(p.date_debut.slice(0,4));year<=Number(p.date_fin.slice(0,4));year++){
       if(!anchors.some(a=>a.code_commune.startsWith(dept)&&a.date<year+'-12-31'))continue;
       jobs.push({dept,year,communes});
     }
   }
   let ventesLoaded=0;
   // Deux exports simultanés évitent de saturer la source et la mémoire Vercel.
   for(let i=0;i<jobs.length;i+=2){
     const batch=await Promise.all(jobs.slice(i,i+2).map(async job=>{
       try{
         const r=await fetchDVFRows(job.dept,job.year,{communes:job.communes,start:p.date_debut>job.year+'-01-01'?p.date_debut:job.year+'-01-01',end:p.date_fin<job.year+'-12-31'?p.date_fin:job.year+'-12-31'});
         if(r.missing)throw Error('millésime indisponible');
         ventesLoaded++;
         return processSalesRows(r.rows,p,geocode,anchors);
       }catch(e){avertissements.push(`Ventes classiques ${job.year} — ${job.dept} : ${e instanceof Error?e.message:'chargement impossible'}`);return [];}
     }));
     acts.push(...batch.flat());
   }
   const expected=departements.length*(Number(p.date_fin.slice(0,4))-Number(historyStart.slice(0,4))+1);
   if(loaded<expected||ventesLoaded<jobs.length)avertissements.unshift(`Analyse partielle : VEFA ${loaded}/${expected} sources, ventes classiques ${ventesLoaded}/${jobs.length} sources. Les résultats peuvent sous-estimer le nombre d’actes.`);
   flagRepeatedLots(acts);
   // Les références anciennes restent disponibles pour le rattachement et dans
   // un onglet dédié ; elles ne sont pas incluses dans les statistiques période.
   avertissements.push('Tous les millésimes disponibles du 01/07/2021 au 30/06/2026 sont analysés. Les programmes sans VEFA observée ne peuvent pas être identifiés par cette méthode.');
   const result:Result={geocode,params:p,acts:acts.sort((a,b)=>a.date.localeCompare(b.date)),departements,avertissements};
   return NextResponse.json({success:true,result});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Erreur interne'},{status:500});}
}
