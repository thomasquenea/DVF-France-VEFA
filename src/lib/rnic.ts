import Papa from 'papaparse';
import {registryAddressKey,parcelKey,RNIC_URL,type RegistryEntry} from './programs';
const RESOURCE='3ea8e2c3-0038-464a-b17e-cd5c91f65ce2';
const BASE='https://tabular-api.data.gouv.fr/api/resources/';
const COLUMNS='commune,numero_immatriculation,nom_usage_copropriete,adresse_reference,numero_voie_adresse,adresse_complementaire_1,adresse_complementaire_2,adresse_complementaire_3,nombre_lots_habitation,periode_construction,date_immatriculation,date_derniere_maj,reference_cadastrale_1,reference_cadastrale_2,reference_cadastrale_3';
let resource:{id:string;at:number}|undefined;
async function resourceId(){
 if(resource&&Date.now()-resource.at<86400000)return resource.id;
 let id=RESOURCE;
 try{const r=await fetch('https://www.data.gouv.fr/api/1/datasets/registre-national-dimmatriculation-des-coproprietes/',{signal:AbortSignal.timeout(8000),cache:'no-store'});
 if(r.ok){const d=await r.json();const latest=d.resources?.find((x:{title:string;id:string})=>/actualisation quotidienne/i.test(x.title));if(latest&&/^[a-f0-9-]{36}$/.test(latest.id))id=latest.id;}}catch{}
 resource={id,at:Date.now()};return id;
}
const recent=new Map<string,{at:number;rows:RegistryEntry[]}>();
const pending=new Map<string,Promise<RegistryEntry[]>>();
function convert(row:Record<string,unknown>,resourceId:string):RegistryEntry|null{
 const s=(k:string)=>String(row[k]??'').trim();
 const commune=s('commune'),id=s('numero_immatriculation');if(!commune||!id)return null;
 const n=s('nombre_lots_habitation');
 return {id,name:s('nom_usage_copropriete'),commune,address:s('adresse_reference'),addressKeys:[...new Set(['numero_voie_adresse','adresse_reference','adresse_complementaire_1','adresse_complementaire_2','adresse_complementaire_3'].map(k=>registryAddressKey(commune,s(k))).filter(Boolean))],parcels:[1,2,3].map(i=>parcelKey(s('reference_cadastrale_'+i))).filter(Boolean),housing:n&&Number.isFinite(+n)&&+n>=0?+n:null,construction:s('periode_construction'),registered:s('date_immatriculation'),updated:s('date_derniere_maj'),source:BASE+resourceId+'/data/?'+new URLSearchParams({numero_immatriculation__exact:id,columns:COLUMNS,page_size:'1'}).toString()};
}
export async function fetchRegistry(commune:string):Promise<RegistryEntry[]>{
 if(!/^(?:\d{5}|2[AB]\d{3})$/.test(commune))throw Error('Commune invalide');
 const id=await resourceId(),key=id+':'+commune;
 const cache=recent.get(key);if(cache&&Date.now()-cache.at<86400000)return cache.rows;
 if(pending.has(key))return pending.get(key)!;
 const task=(async()=>{
   const base=BASE+id+'/data/',q=new URLSearchParams({commune__exact:commune,columns:COLUMNS});
   const h=await fetch(base+'?'+q+'&page_size=1',{signal:AbortSignal.timeout(15000),cache:'no-store'});
   if(!h.ok)throw Error('RNIC HTTP '+h.status);
   const count=(await h.json()).meta?.total;
   if(!Number.isSafeInteger(count)||count<0)throw Error('Total RNIC non vérifiable');
   if(!count)return [];
   let raw:Record<string,unknown>[];
   try{
     const r=await fetch(base+'csv/?'+q,{signal:AbortSignal.timeout(30000),cache:'no-store'});
     if(!r.ok)throw Error('CSV RNIC HTTP '+r.status);
     const p=Papa.parse<Record<string,unknown>>(await r.text(),{header:true,skipEmptyLines:'greedy',delimiter:','});
     if(p.errors.length||p.data.length!==count||!p.meta.fields?.includes('numero_immatriculation'))throw Error('CSV RNIC incomplet');
     raw=p.data;
   }catch{
     raw=[];const seen=new Set<string>();
     for(let page=1;raw.length<count;page++){
       const r=await fetch(base+'?'+q+'&page_size=200&page='+page,{signal:AbortSignal.timeout(15000),cache:'no-store'});
       if(!r.ok)throw Error('Pagination RNIC HTTP '+r.status);
       const d=await r.json();
       if(d.meta?.total!==count||d.meta?.page!==page||d.data?.length!==Math.min(200,count-raw.length))throw Error('Pagination RNIC incomplète');
       for(const entry of d.data){const k=String(entry.numero_immatriculation||'');if(!k||seen.has(k))throw Error('Identifiant RNIC dupliqué ou absent');seen.add(k);raw.push(entry);}
     }
   }
   const rows=raw.map(row=>convert(row,id)).filter((x):x is RegistryEntry=>!!x);
   if(rows.length!==count||rows.some(r=>r.commune!==commune)||new Set(rows.map(r=>r.id)).size!==count)throw Error('RNIC incomplet ou filtre non respecté');
   // Limit memory in a long-lived server instance.
   if(recent.size>=64)recent.delete(recent.keys().next().value!);
   recent.set(key,{at:Date.now(),rows});return rows;
 })();
 pending.set(key,task);try{return await task;}finally{pending.delete(key);}
}
