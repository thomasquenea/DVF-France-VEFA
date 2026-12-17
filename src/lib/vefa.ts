import type { RawDVFRow } from './dvf';
import type { GeocodeResult, Typologie } from './types';

export type Scope = 'rayon'|'commune';
export type Grouping = 'parcelle'|'adresse';
export type Req = {adresse:string; rayon_m:number; date_debut:string; date_fin:string; scope:Scope; detecter_limitrophes:boolean; departements_supplementaires:string[]};
export type Act = {
 id:string; date:string; nature:string; montant:number|null; adresse:string; addressKey:string|null; commune:string; code_commune:string; parcelles:string[]; lots:string[]; nombreLots:number; type:string; surfaceBatie:number|null; surfaceCarrez:number|null; surfaceAuto:number|null; sourceAuto:string|null; typologieAuto:Typologie; lat:number|null; lon:number|null; distance:number|null;
 autoEligible:boolean; manualAllowed:boolean; alertes:string[];
};
export type Annotation = {programme?:string; exclude?:boolean; confirm?:boolean; surface?:number; source?:string; typologie?:Typologie};
export type Annotated = Act & {annotation:Annotation; surface:number|null; sourceSurface:string|null; typologie:Typologie; prixM2:number|null; statut:'retenue'|'a_verifier'|'hors_echantillon'|'exclue'};
export type Result = {geocode:GeocodeResult; params:Req; acts:Act[]; departements:string[]; avertissements:string[]};
export const VEFA = "Vente en l'état futur d'achèvement";
export const TYPOLOGIES:Typologie[]=['T1','T2','T3','T4','T5+','Inconnu'];
const clean=(v:unknown)=>String(v??'').trim();
const normalized=(v:unknown)=>clean(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").toLowerCase().replace(/\s+/g,' ');
export const isVefa=(v:unknown)=>normalized(v)===normalized(VEFA)||normalized(v)==="vente en etat futur d'achevement";
const num=(v:unknown)=>{const s=clean(v);if(!s)return null;const n=Number(s.replace(',','.'));return Number.isFinite(n)?n:null;};
const positive=(v:unknown)=>{const n=num(v);return n!==null&&n>0?n:null;};
const unique=<T>(a:T[])=>[...new Set(a)];
const keyOf=(r:RawDVFRow)=>r.date_mutation.slice(0,4)+':'+r.id_mutation;
const typo=(p:number|null):Typologie=>p===null||p<1?'Inconnu':p>=5?'T5+':('T'+Math.floor(p)) as Typologie;
const rad=(v:number)=>v*Math.PI/180;
export function distance(lat:number,lon:number,lat2:number,lon2:number){const a=Math.sin(rad(lat2-lat)/2)**2+Math.cos(rad(lat))*Math.cos(rad(lat2))*Math.sin(rad(lon2-lon)/2)**2;return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(Math.max(0,1-a)));}
export function matchesCommune(code:string,target:string){
 if(code===target)return true;
 return (target==='75056'&&/^751\d\d$/.test(code)) || (target==='69123'&&/^6938[1-9]$/.test(code)) || (target==='13055'&&/^132\d\d$/.test(code));
}
function address(r:RawDVFRow){return [r.adresse_numero,r.adresse_suffixe,r.adresse_nom_voie,r.code_postal,r.nom_commune].map(clean).filter(Boolean).join(' ');}
function addressKey(r:RawDVFRow){return clean(r.adresse_numero)&&clean(r.adresse_nom_voie)&&clean(r.code_commune)?[r.code_commune,r.adresse_numero,r.adresse_suffixe,r.adresse_nom_voie].map(normalized).join('|'):null;}
function lotInfo(r:RawDVFRow){
 const obj=r as unknown as Record<string,unknown>;
 const out:{key:string;surface:number|null}[]=[];
 for(let i=1;i<=5;i++){
   const lot=clean(obj['lot'+i+'_numero']??obj['lot_'+i+'_numero']);
   if(lot)out.push({key:[r.id_parcelle,clean(r.numero_volume),lot].join('/'),surface:positive(obj['lot'+i+'_surface_carrez']??obj['lot_'+i+'_surface_carrez'])});
 }
 return out;
}
export function processVefaRows(rows:RawDVFRow[],req:Req,g:GeocodeResult):Act[]{
 const scoped=new Map<string,RawDVFRow[]>();
 for(const r of rows){
   if(!isVefa(r.nature_mutation)||!r.id_mutation||r.date_mutation<req.date_debut||r.date_mutation>req.date_fin)continue;
   const la=num(r.latitude),lo=num(r.longitude);
   if(req.scope==='commune'?!matchesCommune(r.code_commune,g.citycode):la===null||lo===null||distance(g.lat,g.lon,la,lo)>req.rayon_m)continue;
   const k=keyOf(r);const a=scoped.get(k)||[];a.push(r);scoped.set(k,a);
 }
 const groups=new Map<string,RawDVFRow[]>();
 for(const r of rows){if(!r.id_mutation)continue;const k=keyOf(r);if(!scoped.has(k))continue;const a=groups.get(k)||[];a.push(r);groups.set(k,a);}
 const result:Act[]=[];
 for(const [id,raw] of groups){
   // Remove exact repeated rows, but never silently accept ambiguous identical apartment rows.
   const all=[...new Map(raw.map(r=>[JSON.stringify(r),r])).values()];
   const local=[...new Map(all.map((r,i)=>[r.identifiant_local?'local:'+r.identifiant_local:'row:'+i,r])).values()];
   const apts=local.filter(r=>r.type_local==='Appartement'), other=local.filter(r=>clean(r.type_local)&&!['Appartement','Dépendance'].includes(r.type_local));
   const candidates=scoped.get(id)!;
   const first=candidates.find(r=>r.type_local==='Appartement')||candidates.find(r=>addressKey(r))||candidates[0];
   const amounts=unique(all.map(r=>positive(r.valeur_fonciere)).filter((v):v is number=>v!==null));
   const montant=amounts.length===1?amounts[0]:null;
   const dispositions=unique(all.map(r=>clean(r.numero_disposition)).filter(Boolean));
   const parcelles=unique(all.map(r=>clean(r.id_parcelle)).filter(Boolean)).sort();
   const types=unique(all.map(r=>clean(r.type_local)).filter(Boolean));
   const lots=all.flatMap(lotInfo), lotKeys=unique(lots.map(l=>l.key));
   const nombreLots=Math.max(0,...all.map(r=>num(r.nombre_lots)||0),lotKeys.length);
   const duplication=raw.filter(r=>r.type_local==='Appartement'&&!r.identifiant_local).length>all.filter(r=>r.type_local==='Appartement'&&!r.identifiant_local).length;
   const alertes:string[]=[];
   const conflict=all.some(r=>!isVefa(r.nature_mutation))||amounts.length!==1||dispositions.length>1;
   if(conflict)alertes.push('Mutation complexe : nature, disposition ou montant non univoque ; montant non ventilé.');
   if(other.length)alertes.push('Local non appartement présent : '+unique(other.map(r=>r.type_local)).join(', ')+'.');
   if(apts.length>1)alertes.push('Plusieurs appartements dans le même acte : prix unitaire non isolable.');
   if(duplication)alertes.push('Lignes appartement identiques sans identifiant local : doublon à contrôler.');
   if(!apts.length)alertes.push('Type appartement non renseigné ou non identifiable.');
   if(parcelles.length>1)alertes.push('Plusieurs parcelles dans le même acte : rattachement au programme à vérifier.');
   const surfaceBatie=apts.length===1?positive(apts[0].surface_reelle_bati):null;
   const carrezValues=unique(lots.filter(l=>l.surface!==null).map(l=>l.surface!));
   const surfaceCarrez=nombreLots===1&&lotKeys.length===1&&carrezValues.length===1?carrezValues[0]:null;
   // Carrez = a separately labelled alternative, only when one identified apartment and one lot.
   const surfaceAuto=surfaceBatie??(apts.length===1?surfaceCarrez:null);
   const sourceAuto=surfaceBatie?'Surface réelle bâtie DVF':surfaceAuto?'Carrez DVF (lot unique)':null;
   if(!surfaceAuto)alertes.push('Surface exploitable non renseignée : aucun prix au m² automatique.');
   const uncertainLots=nombreLots>2 || (nombreLots>1&&apts.length===0) || (nombreLots>1 && local.some(r=>!clean(r.type_local)));
   if(uncertainLots)alertes.push('Composition des lots à vérifier (vente groupée ou annexes possibles).');
   if(apts.length===1&&types.includes('Dépendance'))alertes.push('Dépendance incluse dans le prix global, non dans la surface logement.');
   const insideApartment=apts.length===0 || candidates.some(r=>r.type_local==='Appartement');
   const onlyDependance=types.length===1&&types[0]==='Dépendance'&&!all.some(r=>!clean(r.type_local));
   const hardBlock=conflict||other.length>0||apts.length>1||onlyDependance||!insideApartment;
   if(!insideApartment)alertes.push('Appartement hors périmètre.');
   const autoEligible=!hardBlock&&apts.length===1&&surfaceAuto!==null&&!duplication&&!uncertainLots&&parcelles.length<=1;
   const manualAllowed=!hardBlock;
   const la=num(first.latitude),lo=num(first.longitude);
   const addr=addressKey(first)?address(first):('Parcelle '+(parcelles[0]||'non identifiée')+(first.nom_commune?' · '+first.nom_commune:''));
   result.push({id,date:first.date_mutation,nature:VEFA,montant: conflict?null:montant,adresse:addr||('Parcelle '+(parcelles[0]||'non identifiée')),addressKey:addressKey(first),commune:first.nom_commune,code_commune:first.code_commune,parcelles,lots:lotKeys,nombreLots,type:types.join(' + ')||'Non renseigné',surfaceBatie,surfaceCarrez,surfaceAuto,sourceAuto,typologieAuto:apts.length===1?typo(num(apts[0].nombre_pieces_principales)):'Inconnu',lat:la,lon:lo,distance:la===null||lo===null?null:distance(g.lat,g.lon,la,lo),autoEligible,manualAllowed,alertes});
 }
 return result.sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
}
export function annotate(act:Act,annotation:Annotation={}):Annotated{
 const manual=act.manualAllowed&&annotation.confirm===true&&typeof annotation.surface==='number'&&Number.isFinite(annotation.surface)&&annotation.surface>0&&annotation.surface<=10000&&!!annotation.source?.trim();
 const surface=manual?annotation.surface!:act.surfaceAuto;
 const sourceSurface=manual?'Manuel — '+annotation.source:act.sourceAuto;
 const eligible=act.montant!==null&&surface!==null&&surface>0&&(manual||act.autoEligible);
 const statut=annotation.exclude?'exclue':eligible?'retenue':act.manualAllowed?'a_verifier':'hors_echantillon';
 return {...act,annotation,surface,sourceSurface,typologie:manual&&annotation.typologie?annotation.typologie:act.typologieAuto,prixM2:eligible&&statut==='retenue'?act.montant!/surface!:null,statut};
}
export function groupKey(t:Annotated,mode:Grouping){
 const manual=t.annotation.programme?.trim();
 if(manual)return 'M:'+t.code_commune+':'+normalized(manual);
 if(mode==='adresse'&&t.addressKey)return 'A:'+t.addressKey;
 if(t.parcelles.length===1)return 'P:'+t.parcelles[0];
 if(mode==='parcelle'&&t.addressKey&&t.parcelles.length===0)return 'A:'+t.addressKey;
 return 'I:'+t.id; // never group all missing or multi-parcel acts into one fictitious program
}
const mean=(a:number[])=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null;
const median=(a:number[])=>{const s=[...a].sort((a,b)=>a-b);return s.length?(s[Math.floor((s.length-1)/2)]+s[Math.ceil((s.length-1)/2)])/2:null;};
export function summarize(rows:Annotated[]){
 const active=rows.filter(t=>t.statut!=='exclue');
 const priced=active.filter(t=>t.prixM2!==null);
 const amounts=active.map(t=>t.montant).filter((n):n is number=>n!==null);
 const prices=priced.map(t=>t.prixM2!);
 const surface=priced.reduce((s,t)=>s+t.surface!,0);
 const total=priced.reduce((s,t)=>s+t.montant!,0);
 return {actes:rows.length,actesActifs:active.length,actesMontant:amounts.length,actesPrixM2:priced.length,actesManuels:priced.filter(t=>t.sourceSurface?.startsWith('Manuel')).length,
 montantMoyenActe:mean(amounts),montantMedianActe:median(amounts),montantTotalActe:amounts.length?amounts.reduce((a,b)=>a+b,0):null,
 prixMoyenActeLogement:mean(priced.map(t=>t.montant!)),prixMoyenM2:mean(prices),prixMedianM2:median(prices),prixPondereM2:surface?total/surface:null,
 surfaceMoyenne:mean(priced.map(t=>t.surface!)),minM2:prices.length?Math.min(...prices):null,maxM2:prices.length?Math.max(...prices):null,
 first:active.map(t=>t.date).sort()[0]||null,last:active.map(t=>t.date).sort().slice(-1)[0]||null};
}
export function programGroups(rows:Annotated[],mode:Grouping){
 const map=new Map<string,Annotated[]>();
 for(const t of rows){const key=groupKey(t,mode);const arr=map.get(key)||[];arr.push(t);map.set(key,arr);}
 return [...map.entries()].map(([key,acts])=>{
   const addresses=unique(acts.map(t=>t.adresse)).sort();
   const parcelles=unique(acts.flatMap(t=>t.parcelles)).sort();
   const title=acts[0].annotation.programme?.trim()||(key.startsWith('P:')?(addresses.find(x=>!x.startsWith('Parcelle '))||'Parcelle '+parcelles[0]):addresses[0]||key);
   return {key,title,addresses,parcelles,acts,stats:summarize(acts)};
 }).sort((a,b)=>b.stats.actes-a.stats.actes||a.title.localeCompare(b.title));
}
export type Program=ReturnType<typeof programGroups>[number];
