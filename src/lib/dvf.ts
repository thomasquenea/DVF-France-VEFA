import * as fs from 'fs';
import * as path from 'path';
import Papa from 'papaparse';
import { randomUUID, createHash } from 'crypto';

const CACHE_DIR = process.env.DVF_CACHE_DIR || '/tmp/dvf-cache';
const DATASET_URL = 'https://www.data.gouv.fr/api/1/datasets/demandes-de-valeurs-foncieres-geolocalisees/';
const TABULAR = 'https://tabular-api.data.gouv.fr/api/resources';
const VEFA_NATURE = "Vente en l'état futur d'achèvement";
const FALLBACK_IDS:Record<number,string> = {
  2021:'57ec266f-be5f-4daf-a9ce-b3af60391708',
  2022:'8e32f824-9382-40b3-b0f5-3997aa4c4351',
  2023:'c7cc1608-2e27-4754-8f59-54391ef363c6',
  2024:'e7421d40-c719-459c-a942-38d3a0a23fdf',
  2025:'b3a0c6d2-2a5a-45a3-81a8-9e860caf5e14',
  2026:'4fa87df4-ac08-447f-8460-2daed16c2cfb',
};
let catalog: {at:number; ids:Record<number,string>}|undefined;
let catalogPending: Promise<Record<number,string>>|undefined;
async function resourceIds() {
  if(catalog && Date.now()-catalog.at<3600000)return catalog.ids;
  if(catalogPending)return catalogPending;
  catalogPending=(async()=>{
    try {
      const r=await fetch(DATASET_URL,{signal:AbortSignal.timeout(10000),cache:'no-store'});
      if(!r.ok)throw Error('Catalogue DVF indisponible');
      const data=await r.json() as {resources?:{title:string;id:string;format?:string}[]};
      const ids:Record<number,string>={};
      for(const row of data.resources||[]){
        const m=row.title.match(/^DVF (20\d{2})(?:\s*\([^)]*\))?$/i);
        if(m&&/^[a-f0-9-]{36}$/.test(row.id))ids[Number(m[1])]=row.id;
      }
      if(!Object.keys(ids).length)throw Error('Aucun millésime trouvé dans le catalogue');
      const merged={...FALLBACK_IDS,...ids};
      catalog={at:Date.now(),ids:merged};
      return merged;
    } catch {return FALLBACK_IDS;}
  })();
  try{return await catalogPending;}finally{catalogPending=undefined;}
}
export interface RawDVFRow {
  id_mutation: string;
  date_mutation: string;
  numero_disposition: string;
  nature_mutation: string;
  valeur_fonciere: string;
  adresse_numero: string;
  adresse_suffixe: string;
  adresse_nom_voie: string;
  adresse_code_voie: string;
  code_postal: string;
  code_commune: string;
  nom_commune: string;
  code_departement: string;
  id_parcelle: string;
  numero_volume: string;
  lot1_numero: string;
  lot1_surface_carrez: string;
  lot2_numero: string;
  lot2_surface_carrez: string;
  lot3_numero: string;
  lot3_surface_carrez: string;
  lot4_numero: string;
  lot4_surface_carrez: string;
  lot5_numero: string;
  lot5_surface_carrez: string;
  nombre_lots: string;
  code_type_local: string;
  type_local: string;
  identifiant_local: string;
  surface_reelle_bati: string;
  nombre_pieces_principales: string;
  code_nature_culture: string;
  nature_culture: string;
  code_nature_culture_speciale: string;
  nature_culture_speciale: string;
  surface_terrain: string;
  longitude: string;
  latitude: string;
}


// Depuis octobre 2026, le découpage départemental historique a été archivé.
// Filtrer le département ET la nature VEFA côté serveur évite les exports
// départementaux trop volumineux (HTTP 403). Ne filtrer ni type ni surface ici.
function parseCsv(csv:string):RawDVFRow[] {
  const result=Papa.parse<RawDVFRow & {__id?:string}>(csv,{header:true,skipEmptyLines:'greedy',delimiter:','});
  const required=['id_mutation','date_mutation','nature_mutation','id_parcelle','code_departement','valeur_fonciere','type_local','surface_reelle_bati'];
  if(required.some(k=>!result.meta.fields?.includes(k))||result.errors.length)throw Error('CSV DVF invalide ou incomplet');
  return result.data.map(({__id,...row})=>row);
}
type TabularPage = {
  meta?: {total:number; page?:number; page_size?:number};
  data?: Array<Record<string,unknown>>;
};

function validateRows(rows:RawDVFRow[],dept:string,count:number,nature=VEFA_NATURE,communes:string[]=[]){
  if(rows.length!==count)throw Error(`Export VEFA incomplet (${rows.length}/${count} lignes)`);
  if(rows.some(r=>r.code_departement!==dept||r.nature_mutation!==nature||(communes.length>0&&!communes.includes(r.code_commune))))
    throw Error('Filtre DVF non respecté par la source');
}

// Repli sur la pagination JSON officielle si le CSV est refusé ou incomplet.
// Contrôle des identifiants de lignes, du total et de la stabilité de la pagination.
async function fetchPages(base:string,query:URLSearchParams,count:number):Promise<RawDVFRow[]>{
  const pageSize=200;
  const rows:RawDVFRow[]=[];
  const seen=new Set<string>();
  for(let page=1;rows.length<count;page++){
    const params=new URLSearchParams(query);
    params.set('page_size',String(pageSize));
    params.set('page',String(page));
    const r=await fetch(base+'?'+params,{signal:AbortSignal.timeout(20000),cache:'no-store'});
    if(!r.ok)throw Error(`Pagination VEFA : HTTP ${r.status} (page ${page})`);
    const data=await r.json() as TabularPage;
    if(data.meta?.total!==count||data.meta?.page!==page||
       !data.data||data.data.length!==Math.min(pageSize,count-rows.length))
      throw Error(`Pagination VEFA incomplète (page ${page})`);
    for(const entry of data.data){
      const {__id,...fields}=entry;
      if(__id===null||__id===undefined||seen.has(String(__id)))
        throw Error('Pagination VEFA : identifiants de lignes manquants ou dupliqués');
      seen.add(String(__id));
      rows.push(Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v==null?'':String(v)])) as unknown as RawDVFRow);
    }
  }
  return rows;
}
const pending=new Map<string,Promise<{rows:RawDVFRow[];missing:boolean}>>();
export async function fetchDVFRows(dept:string,year:number,options?:{communes:string[];start?:string;end?:string}):Promise<{rows:RawDVFRow[];missing:boolean}> {
  if(!/^(?:[0-9]{2}|2[AB]|97[1-6])$/.test(dept)||!Number.isInteger(year))throw Error('Département ou année invalide');
  const id=(await resourceIds())[year];
  if(!id)return {rows:[],missing:true};
  fs.mkdirSync(CACHE_DIR,{recursive:true});
  // Séparer le cache VEFA du cache historique toutes mutations.
  const communes=[...new Set(options?.communes||[])].sort();
  if(options&&(!communes.length||communes.some(c=>!/^\d{5}$|^2[AB]\d{3}$/.test(c))))throw Error('Communes invalides');
  const nature=options?'Vente':VEFA_NATURE;
  const start=options?.start||year+'-01-01',end=options?.end||year+'-12-31';
  const suffix=options?'vente_'+createHash('sha256').update(JSON.stringify([communes,start,end])).digest('hex').slice(0,24):'vefa-v2';
  const cachePath=path.join(CACHE_DIR,`geo-dvf-${suffix}_${id}_${dept}.csv`);
  if(pending.has(cachePath))return pending.get(cachePath)!;
  const task=(async()=>{
    if(fs.existsSync(cachePath)&&Date.now()-fs.statSync(cachePath).mtimeMs<86400000) {
      try {
        const rows=parseCsv(fs.readFileSync(cachePath,'utf8'));
        validateRows(rows,dept,rows.length,nature,communes);
        return {rows,missing:false};
      }catch {fs.rmSync(cachePath,{force:true});}
    }
    const query=new URLSearchParams({code_departement__exact:dept,nature_mutation__exact:nature});
    if(options){
      query.set('code_commune__in',communes.join(','));
      query.set('date_mutation__greater',start);
      query.set('date_mutation__less',end);
    }
    const base=`${TABULAR}/${id}/data/`;
    const headParams=new URLSearchParams(query);
    headParams.set('page_size','1');
    const head=await fetch(base+'?'+headParams,{signal:AbortSignal.timeout(30000),cache:'no-store'});
    if(!head.ok)throw Error(`API tabulaire VEFA : HTTP ${head.status}`);
    const info=await head.json() as TabularPage;
    const count=info.meta?.total;
    if(typeof count!=='number'||!Number.isSafeInteger(count)||count<0)throw Error('Nombre de lignes VEFA inconnu');
    if(count===0)return {rows:[],missing:false};
    // Les ventes classiques sont plus nombreuses : scinder les requêtes volumineuses
    // avant tout export CSV, en deux périodes disjointes (bornes inclusives).
    if(options&&count>25000&&start<end){
      const midpoint=new Date(Math.floor((Date.parse(start)+Date.parse(end))/2/86400000)*86400000).toISOString().slice(0,10);
      const next=new Date(Date.parse(midpoint)+86400000).toISOString().slice(0,10);
      const a=await fetchDVFRows(dept,year,{communes,start,end:midpoint});
      const b=await fetchDVFRows(dept,year,{communes,start:next,end});
      const rows=[...a.rows,...b.rows];
      validateRows(rows,dept,count,nature,communes);
      return {rows,missing:false};
    }
    let csv:string;
    let rows:RawDVFRow[];
    try {
      const r=await fetch(base+'csv/?'+query,{signal:AbortSignal.timeout(60000),cache:'no-store'});
      if(!r.ok)throw Error(`Export VEFA : HTTP ${r.status}`);
      csv=await r.text();
      rows=parseCsv(csv);
      validateRows(rows,dept,count,nature,communes);
    }catch(exportError){
      try{
        rows=await fetchPages(base,query,count);
        validateRows(rows,dept,count,nature,communes);
        csv=Papa.unparse(rows);
      }catch(pageError){
        throw Error(`${exportError instanceof Error?exportError.message:'Export VEFA impossible'} ; ${pageError instanceof Error?pageError.message:'Pagination impossible'}`);
      }
    }
    const temp=cachePath+'.'+randomUUID()+'.tmp';
    try{fs.writeFileSync(temp,csv);fs.renameSync(temp,cachePath);}finally{fs.rmSync(temp,{force:true});}
    return {rows,missing:false};
  })();
  pending.set(cachePath,task);
  try{return await task;}finally{pending.delete(cachePath);}
}
