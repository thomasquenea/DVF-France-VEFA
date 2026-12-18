import type {Research} from './reconcile';
import type {Program} from './vefa';
export const RNIC_URL='https://www.data.gouv.fr/datasets/registre-national-dimmatriculation-des-coproprietes/';
export type RegistryEntry={id:string;name:string;commune:string;address:string;addressKeys:string[];parcels:string[];housing:number|null;construction:string;registered:string;updated:string;source:string};
export type MatchTarget={communes:string[];addressKeys:string[];parcels:string[]};
export type RegistryMatch=RegistryEntry & {score:number;reason:string};
export type ProgramInfo={research?:Research;name?:string;developer?:string;delivery?:string;launch?:string;housing?:number;stockRemaining?:number;stockAsOf?:string;stockSource?:string;soldBeforeDelivery?:number;beforeSource?:string;askingM2?:number;askingCount?:number;observed?:string;source?:string;priceSource?:string;verified?:boolean};
export type WebCandidate={title:string;url:string;description:string};
const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/œ/g,'oe').replace(/[’']/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
const abbrev:Record<string,string>={r:'rue',av:'avenue',ave:'avenue',bd:'boulevard',bld:'boulevard',all:'allee',pl:'place',rte:'route',imp:'impasse',gal:'general',gen:'general',sgt:'sergent',st:'saint',ste:'sainte',sq:'square',che:'chemin',ch:'chemin'};
function addressText(v:string){return normalize(v).split(/\s+/).map(w=>abbrev[w]||w).join(' ');}
export function normalizeKey(key:string){
 const [commune,num,suffix,street]=key.split('|');if(!commune||!num||!street)return '';
 return commune.toUpperCase()+'|'+addressText([num,suffix,street].filter(Boolean).join(' '));
}
export function registryAddressKey(commune:string,addr:string){
 // RNIC reference and complementary addresses may include a postcode and city.
 const street=String(addr||'').replace(/[,;]?\s+\d{5}\b.*$/,'').trim();
 if(!/^\d+\s*\S/.test(street))return '';
 return commune.toUpperCase()+'|'+addressText(street);
}
export const parcelKey=(p:string)=>p.toUpperCase().replace(/[^0-9A-Z]/g,'');
const unique=<T>(a:T[])=>[...new Set(a)];
export function targetForProgram(g:Program):MatchTarget{
 return {communes:unique(g.acts.map(t=>t.code_commune.toUpperCase()).filter(Boolean)),addressKeys:unique(g.acts.flatMap(t=>t.addressKeys||[t.addressKey]).filter((a):a is string=>!!a)),parcels:g.parcelles};
}
export function matchRegistry(target:MatchTarget,entries:RegistryEntry[]):RegistryMatch[]{
 const addresses=new Set(target.addressKeys.map(normalizeKey).filter(Boolean)),parcels=new Set(target.parcels.map(parcelKey)),communes=new Set(target.communes.map(c=>c.toUpperCase()));
 const found:RegistryMatch[]=[];
 for(const e of entries){
   if(!communes.has(e.commune.toUpperCase()))continue;
   const addr=e.addressKeys.some(k=>addresses.has(k)),parcel=e.parcels.some(p=>parcels.has(parcelKey(p)));
   if(!addr&&!parcel)continue;
   const score=addr&&parcel?3:parcel?2:1;
   found.push({...e,score,reason:score===3?'Adresse + parcelle':score===2?'Parcelle seule':'Adresse seule'});
 }
 return found.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
}
export function registryLabel(matches:RegistryMatch[]):string{
 if(!matches.length)return 'Aucun rapprochement RNIC';
 if(matches.length>1)return 'Plusieurs copropriétés possibles ('+matches.length+')';
 return matches[0].reason+' — à vérifier';
}
export function verifiedName(info:ProgramInfo|undefined,matches:RegistryMatch[],fallback:string){
 return info?.name?.trim()||(matches.length===1&&matches[0].score===3&&matches[0].name?matches[0].name:fallback);
}
export function safeUrl(s:unknown):string{
 if(typeof s!=='string')return '';
 try{const u=new URL(s);return (u.protocol==='https:'||u.protocol==='http:')&& !u.username&&!u.password?u.toString():'';}catch{return '';}
}
export function cleanInfo(input:unknown):ProgramInfo{
 if(!input||typeof input!=='object')return {};
 const v=input as Record<string,unknown>, text=(x:unknown)=>typeof x==='string'?x.trim().slice(0,500):'';
 const positive=(x:unknown)=>typeof x==='number'&&Number.isFinite(x)&&x>0?x:undefined;
 const count=(x:unknown)=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0?x:undefined;
 const iso=(x:unknown)=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x?x:'';
 const date=typeof v.observed==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v.observed)?v.observed:'';
 const raw=v.research as Partial<Research>|undefined;
 const evidence=Array.isArray(raw?.evidence)?raw!.evidence.slice(0,24).filter(e=>e&&safeUrl(e.url)).map(e=>({name:text(e.name),housing:count(e.housing)||null,url:safeUrl(e.url),excerpt:text(e.excerpt),addressMatched:e.addressMatched===true})): [];
 const research=raw&&typeof raw==='object'?{name:text(raw.name),housing:count(raw.housing)||null,status:text(raw.status),evidence}:undefined;
 return {research,name:text(v.name),developer:text(v.developer),delivery:text(v.delivery),launch:iso(v.launch),housing:count(v.housing)||undefined,stockRemaining:count(v.stockRemaining),stockAsOf:iso(v.stockAsOf),stockSource:safeUrl(v.stockSource),soldBeforeDelivery:count(v.soldBeforeDelivery),beforeSource:safeUrl(v.beforeSource),askingM2:positive(v.askingM2),askingCount:positive(v.askingCount),observed:date,source:safeUrl(v.source),priceSource:safeUrl(v.priceSource),verified:v.verified===true&&!!text(v.name)&&!!safeUrl(v.source)};
}
export function askingComparison(info:ProgramInfo|undefined,actPrice:number|null){
 const valid=!!info?.askingM2&&!!info.askingCount&&!!info.observed&&!!info.priceSource;
 return {price:valid?info!.askingM2!:null,delta:valid&&info?.verified&&actPrice&&actPrice>0?(info!.askingM2!/actPrice-1)*100:null};
}

// Coller prix TTC et surfaces par logement, une offre par ligne. Aucune valeur imputée.
export function parseOffers(text:string){
 const ratios:number[]=[];
 for(const raw of text.split(/\r?\n/)){
   if(!raw.trim())continue;
   const cols=raw.split(';');
   if(cols.length!==2)throw Error('Chaque ligne doit contenir prix ; surface');
   const [price,area]=cols.map(x=>Number(x.trim().replace(/\s/g,'').replace(',','.')));
   if(!Number.isFinite(price)||!Number.isFinite(area)||price<=0||area<=0)throw Error('Prix ou surface invalide : '+raw);
   ratios.push(price/area);
 }
 if(!ratios.length)throw Error('Aucune offre saisie');
 return {askingM2:ratios.reduce((a,b)=>a+b,0)/ratios.length,askingCount:ratios.length};
}
