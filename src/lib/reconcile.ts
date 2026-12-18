import {normalizeKey,safeUrl,type RegistryMatch,type ProgramInfo,type WebCandidate} from './programs';
export type Evidence={name:string;housing:number|null;url:string;excerpt:string;addressMatched:boolean};
export type Research={name:string;housing:number|null;status:string;evidence:Evidence[]};
const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const includes=(s:string,t:string)=>!!t&&(' '+norm(s)+' ').includes(' '+norm(t)+' ');
const domain=(url:string)=>{try{return new URL(url).hostname.replace(/^www\./,'').split('.').slice(-2).join('.')}catch{return ''}};
const titleName=(s:string,cities:string[])=>{
 const t=s.replace(/<[^>]*>/g,'').split(/\s+[|–—-]\s+|\s*\|\s*/)[0].trim();
 // Accept explicit programme or residence labels, not arbitrary search titles.
 const m=t.match(/^(?:programme(?: immobilier)?(?: neuf)?|résidence)\s*[:«„"“]\s*(.+?)[»"”]?$/i)||t.match(/^résidence\s+([^:|]{3,70})$/i);
 let name=m?.[1]?.trim()||'';
 if(!name&&cities.some(c=>includes(s,c))){const label=t.match(/^programme(?: immobilier)? neuf\s+(.+?)\s+[àa]\s+/i);name=label?.[1]?.trim()||'';
 if(!name&&t!==s.trim()&&!cities.some(c=>includes(t,c))&&!/^(programme|immobilier|vente|appartement|logement|achat|neuf|à partir)\b/i.test(t))name=t;}
 return name.length<=80&&!/^(neuve?|immobili[eè]re?|de logements|à vendre)\b/i.test(name)&&!/\d{2,}|appartements?|logements?|vente|prix|immobilier|promoteur|se loger|seloger|programme neuf/i.test(name)?name:'';
};
export function extractHousing(text:string):number|null{
 // Require explicit composition or total; do not read available listings as total.
 const re=/(?:programme|r[ée]sidence|ensemble immobilier|op[ée]ration|immeuble)\s+(?:[\wÀ-ÿ’'-]+\s+){0,7}?(?:comprend|compte|comporte|totalise|se compose de|est compos[ée]e? de|de|comptera)\s+(?:au total\s+)?(\d{1,4})\s+(?:logements|appartements)\b|(?:au total|nombre total de logements\s*:)\s*(\d{1,4})\s*(?:logements|appartements)?/gi;
 const ns=new Set<number>();
 for(const m of text.matchAll(re)){
   const tail=text.slice(m.index!+m[0].length,m.index!+m[0].length+45);
   if(/^(?:\s*[,;:-]?\s*)(?:encore\s+)?(?:disponibles|restants|à vendre|en vente|sociaux|locatifs|en accession|réservés|vendus)/i.test(tail))continue;
   const n=Number(m[1]||m[2]);if(n>0&&n<=5000)ns.add(n);
 }
 return ns.size===1?[...ns][0]:null;
}
export function reconcileResults(results:WebCandidate[],keys:string[],cities:string[],registryNames:string[]):Research {
 const streets=keys.map(normalizeKey).filter(Boolean).map(k=>k.split('|')[1]);
 const evidence:Evidence[]=[];
 for(const r of results){
   const url=safeUrl(r.url);if(!url)continue;
   const excerpt=r.description.replace(/<[^>]*>/g,'').slice(0,800);
   const full=r.title+' '+excerpt;
   const addressMatched=streets.some(s=>includes(full,s))&&cities.some(c=>includes(full,c));
   if(!addressMatched)continue;
   const named=registryNames.filter(n=>n.length>=4&&includes(full,n));
   const name=named.length===1?named[0]:named.length===0?titleName(r.title,cities):'';
   const housing=extractHousing(excerpt);
   if(name||housing!==null)evidence.push({name,housing,url,excerpt,addressMatched});
 }
 const named=evidence.filter(e=>!!e.name);
 const names=new Set(named.map(e=>norm(e.name)));
 const pairs=named.filter(e=>e.housing!==null);
 const counts=new Set(evidence.map(e=>e.housing).filter(n=>n!==null));
 if(names.size>1||counts.size>1)return {name:'',housing:null,status:'Sources contradictoires / périmètre à vérifier',evidence};
 if(names.size===1&&pairs.length){
   const distinct=new Set(pairs.map(e=>domain(e.url))).size;
   return {name:pairs[0].name,housing:pairs[0].housing,status:distinct>=2?'Concordance web (2 domaines) — à valider':'Source web unique — à valider',evidence};
 }
 return {name:names.size===1?named[0].name:'',housing:null,status:evidence.length?'Identification partielle — à vérifier':'Aucun couple nom / total trouvé',evidence};
}
export function identification(info:ProgramInfo|undefined,ms:RegistryMatch[],fallback:string){
 if(info?.verified)return {name:info.name||fallback,housing:info.housing??null,status:'Périmètre vérifié',source:info.source||''};
 if(info?.research?.name&&info.research.housing!==null){
   const r=info.research,exact=ms.filter(m=>m.score===3&&norm(m.name)===norm(r.name));
   const cross=exact.length===1&&exact[0].housing===r.housing;
   const conflict=exact.length===1&&exact[0].housing!==null&&exact[0].housing!==r.housing;
   const manualChange=!!info.name&&norm(info.name)!==norm(r.name)||info.housing!==undefined&&info.housing!==r.housing;
   const status=manualChange?'Saisie modifiée — à vérifier':conflict?'Écart web / RNIC — à vérifier':ms.length>1?'Plusieurs copropriétés — périmètre à vérifier':cross?'Concordance web + RNIC — à valider':r.status;
   return {name:info.name||r.name,housing:conflict&&!manualChange?null:info.housing??r.housing,status,source:manualChange?info.source||'':r.evidence.find(e=>e.name===r.name&&e.housing===r.housing)?.url||''};
 }
 if(info?.research?.status.startsWith('Sources contradictoires'))return {name:info.name||fallback,housing:info.housing??null,status:info.research.status,source:''};
 const match=ms.length===1&&ms[0].score===3?ms[0]:null;
 // A shared parcel never justifies adding several condominium totals.
 if(match&&match.name&&!info?.name)return {name:match.name,housing:match.housing,status:'RNIC : copropriété, périmètre à vérifier',source:match.source};
 return {name:info?.name||info?.research?.name||fallback,housing:info?.housing??null,status:info?.name?'Saisie non validée':ms.length>1?'Plusieurs copropriétés — à vérifier':info?.research?.status||'Non identifié',source:info?.source||''};
}
