'use client';
import {useState} from 'react';
import {askingComparison,cleanInfo,parseOffers,registryLabel,safeUrl,targetForProgram,type RegistryMatch,type ProgramInfo,type WebCandidate} from '@/lib/programs';
import {identification,reconcileResults} from '@/lib/reconcile';
import {marketMetrics} from '@/lib/market';
import type {Program} from '@/lib/vefa';
const input='w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white';
const button='inline-block rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';
const fmt=(n:number|null)=>n===null?'—':Math.round(n).toLocaleString('fr-FR')+' €/m²';
export default function ProgramSources({group,matches,info,webAvailable,save}:{group:Program;matches:RegistryMatch[];info?:ProgramInfo;webAvailable:boolean;save:(v:ProgramInfo)=>void}){
 const [draft,setDraft]=useState<ProgramInfo>(info||{});
 const [address,setAddress]=useState(group.addresses.find(a=>!a.startsWith('Parcelle '))||group.title);
 const [code,setCode]=useState('');
 const [results,setResults]=useState<WebCandidate[]>([]);
 const [offers,setOffers]=useState(''),[offersError,setOffersError]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState(false);
 const patch=(p:Partial<ProgramInfo>)=>{setDraft(v=>({...v,...p}));setSaved(false);};
 const candidate=identification(draft,matches,group.title);
 const compare=askingComparison(cleanInfo(draft),marketMetrics(group, draft).price);
 async function lookup(scope:'seloger'|'web'){
   setBusy(true);setError('');setResults([]);
   try{const r=await fetch('/api/program-search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({address,scope,code})});const d=await r.json();if(!r.ok)throw Error(d.error);setResults(d.results||[]);if(!draft.verified){const research=reconcileResults(d.results||[],targetForProgram(group).addressKeys,[...new Set(group.acts.map(t=>t.commune))],matches.map(m=>m.name).filter(Boolean));patch({research});}}
   catch(e){setError(e instanceof Error?e.message:'Recherche impossible');}finally{setBusy(false);}
 }
 function query(scope:'seloger'|'web'){return 'https://www.google.com/search?q='+encodeURIComponent((scope==='seloger'?'site:selogerneuf.com ':'')+'programme immobilier neuf '+address);}
 return <div className="rounded-xl border bg-slate-50 p-4 space-y-4">
  <div><h3 className="font-semibold text-lg">Programme · calendrier et commercialisation</h3><p className="text-sm text-slate-600">Candidats issus du registre des copropriétés (RNIC). Plusieurs copropriétés peuvent partager une parcelle : ne pas leur attribuer les actes sans vérification.</p></div>
  <div className="border rounded-lg bg-white p-3 text-sm space-y-2"><p className="font-semibold">Proposition de rapprochement</p><p>{candidate.name} · {candidate.housing??'—'} logements / lots d'habitation</p><p className="text-xs text-amber-700">{candidate.status}. Vérifier le périmètre et distinguer le total de l'opération du nombre réellement commercialisé.</p>{candidate.source&&!info?.verified&&<button type="button" className={button} onClick={()=>patch({name:candidate.name,housing:candidate.housing??undefined,source:candidate.source,verified:false})}>Reprendre nom et volume pour validation</button>}{draft.research?.evidence.map((e,i)=><div key={i} className="text-xs border-t pt-2"><a className="underline text-teal-800" href={e.url} target="_blank" rel="noreferrer">{e.name||'Source web'} · {e.housing??'—'} logements</a><p>{e.excerpt}</p>{e.name&&e.housing!==null&&<button type="button" className={button+' mt-1'} onClick={()=>patch({name:e.name,housing:e.housing??undefined,source:e.url,verified:false})}>Retenir cette source</button>}</div>)}</div>
  <div className="text-sm font-semibold text-slate-700">{registryLabel(matches)}</div>
  {matches.length>0&&<div className="grid gap-2 sm:grid-cols-2">{matches.map(m=><div key={m.id} className="border rounded-lg bg-white p-3 text-sm space-y-1">
    <p className="font-semibold">{m.name||'(Nom non renseigné)'}</p>
    <p className="text-slate-600">{m.address}</p>
    <p>{m.housing??'—'} lots d'habitation · {m.construction||'Construction non renseignée'}</p>
    <p className="text-xs text-slate-500">{m.id} · {m.reason} · Immatriculation {m.registered||'—'}</p>
    <a className="underline text-teal-800 text-xs" href={m.source} target="_blank" rel="noreferrer">Source RNIC</a>
    {m.name&&<button type="button" className={button+' mt-2'} onClick={()=>patch({name:m.name,housing:m.housing??undefined,source:m.source,verified:false})}>Proposer nom et volume RNIC</button>}
  </div>)}</div>}
  <div className="space-y-2"><label className="text-sm block">Adresse pour la recherche<select className={input+' mt-1'} value={address} onChange={e=>setAddress(e.target.value)}>{Array.from(new Set([address,...group.addresses.filter(a=>!a.startsWith('Parcelle '))])).map(a=><option key={a}>{a}</option>)}</select></label>
   <div className="flex flex-wrap gap-2"><a className={button} href={query('seloger')} target="_blank" rel="noreferrer">SeLoger Neuf</a><a className={button} href={query('web')} target="_blank" rel="noreferrer">Sites promoteurs / web</a></div>
   {webAvailable?<div className="flex flex-wrap items-end gap-2"><label className="text-xs flex-1">Code d'accès recherche web<input className={input+' mt-1'} type="password" value={code} onChange={e=>setCode(e.target.value)}/></label><button type="button" className={button} disabled={busy||!code} onClick={()=>lookup('seloger')}>Chercher SeLoger</button><button type="button" className={button} disabled={busy||!code} onClick={()=>lookup('web')}>Chercher sur le web</button></div>:<p className="text-xs text-slate-500">Recherche web intégrée optionnelle via clé Brave Search et code d'accès Vercel. Les liens ci-dessus fonctionnent sans clé.</p>}
   {busy&&<p className="text-sm">Recherche en cours…</p>}{error&&<p className="text-sm text-red-700">{error}</p>}
   {results.map(r=><div className="border rounded-lg bg-white p-3 text-sm" key={r.url}><a href={r.url} target="_blank" rel="noreferrer" className="font-semibold text-teal-800 underline">{r.title}</a><p className="text-slate-600">{r.description}</p><button className={button+' mt-2'} type="button" onClick={()=>patch({name:r.title,source:r.url,verified:false})}>Reprendre le titre et la source</button></div>)}
  </div>
  <form className="space-y-3 border-t pt-3" onSubmit={e=>{e.preventDefault();save(cleanInfo(draft));setSaved(true);}}>
   <div className="grid sm:grid-cols-2 gap-3">
    <label className="text-sm">Nom commercial (à vérifier)<input className={input+' mt-1'} value={draft.name||''} onChange={e=>patch({name:e.target.value,verified:false})}/></label>
    <label className="text-sm">Promoteur<input className={input+' mt-1'} value={draft.developer||''} onChange={e=>patch({developer:e.target.value})}/></label>
    <label className="text-sm">Livraison annoncée ou documentée<input className={input+' mt-1'} placeholder="T4 2026" value={draft.delivery||''} onChange={e=>patch({delivery:e.target.value})}/></label>
    <label className="text-sm">Total logements commercialisés (même périmètre)<input className={input+' mt-1'} type="number" min="1" step="1" value={draft.housing??''} onChange={e=>patch({housing:e.target.value?+e.target.value:undefined,verified:false})}/></label>
    <label className="text-sm sm:col-span-2">Lien source du programme<input className={input+' mt-1'} type="url" value={draft.source||''} onChange={e=>patch({source:e.target.value,verified:false})}/></label>
    <label className="text-sm">Date de lancement commercial documentée<input className={input+' mt-1'} type="date" value={draft.launch||''} onChange={e=>patch({launch:e.target.value})}/></label>
    <label className="text-sm">Stock restant documenté (logements)<input className={input+' mt-1'} type="number" min="0" step="1" value={draft.stockRemaining??''} onChange={e=>patch({stockRemaining:e.target.value?+e.target.value:undefined})}/></label>
    <label className="text-sm">Date du stock restant<input className={input+' mt-1'} type="date" value={draft.stockAsOf||''} onChange={e=>patch({stockAsOf:e.target.value})}/></label>
    <label className="text-sm">Lien source stock<input className={input+' mt-1'} type="url" value={draft.stockSource||''} onChange={e=>patch({stockSource:e.target.value})}/></label>
    <label className="text-sm">Logements vendus avant livraison (documentés)<input className={input+' mt-1'} type="number" min="0" step="1" value={draft.soldBeforeDelivery??''} onChange={e=>patch({soldBeforeDelivery:e.target.value?+e.target.value:undefined})}/></label>
    <label className="text-sm">Lien source ventes avant livraison<input className={input+' mt-1'} type="url" value={draft.beforeSource||''} onChange={e=>patch({beforeSource:e.target.value})}/></label>
    <label className="text-sm">Prix moyen affiché (€/m²)<input className={input+' mt-1'} type="number" min="1" step="any" value={draft.askingM2??''} onChange={e=>patch({askingM2:e.target.value?+e.target.value:undefined})}/></label>
    <label className="text-sm">Nombre d'offres observées<input className={input+' mt-1'} type="number" min="1" step="1" value={draft.askingCount??''} onChange={e=>patch({askingCount:e.target.value?+e.target.value:undefined})}/></label>
    <label className="text-sm">Date d'observation des prix<input className={input+' mt-1'} type="date" value={draft.observed||''} onChange={e=>patch({observed:e.target.value})}/></label>
    <label className="text-sm">Lien prix affichés<input className={input+' mt-1'} type="url" value={draft.priceSource||''} onChange={e=>patch({priceSource:e.target.value})}/></label>
   </div>
   <details className="text-sm"><summary className="cursor-pointer">Calculer le prix affiché moyen à partir de plusieurs offres</summary><p className="text-xs text-slate-500 mt-1">Une ligne par logement, sous la forme prix en euros ; surface en m². Vérifiez que les mêmes lots ne sont pas saisis deux fois.</p><textarea className={input+' mt-2'} rows={3} value={offers} onChange={e=>setOffers(e.target.value)} placeholder={'450000;42\n620000;59'}/><button type="button" className={button+' mt-1'} onClick={()=>{try{patch(parseOffers(offers));setOffersError('');}catch(e){setOffersError(e instanceof Error?e.message:'Erreur');}}}>Calculer moyenne des €/m²</button>{offersError&&<p className="text-red-700">{offersError}</p>}</details>
   <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={!!draft.verified} disabled={!draft.name?.trim()||!safeUrl(draft.source)} onChange={e=>patch({verified:e.target.checked})}/> J'ai vérifié que les données et les sources concernent le même périmètre commercial (hors logements non commercialisés le cas échéant).</label>
   <div className="grid sm:grid-cols-3 gap-2 text-sm">
    <div className="rounded-lg bg-white p-3"><p className="text-slate-500">Prix moyen acté neuf</p><p className="font-semibold">{fmt(marketMetrics(group, draft).price)}</p></div>
    <div className="rounded-lg bg-white p-3"><p className="text-slate-500">Prix affiché documenté</p><p className="font-semibold">{fmt(compare.price)}</p></div>
    <div className="rounded-lg bg-white p-3"><p className="text-slate-500">Écart affiché / acté</p><p className="font-semibold">{compare.delta===null?'—':compare.delta.toFixed(1)+' %'}</p></div>
   </div>
   <p className="text-xs text-slate-500">Pour calculer le taux, renseignez aussi la date de livraison effective dans le détail du programme. Sans stock sourcé, le stock théorique est un indicateur DVF uniquement. </p><p className="text-xs text-slate-500">Le prix affiché est une observation saisie, pas un prix de transaction. Renseigner le nombre d'offres, la date et la source et vérifier le périmètre pour calculer l'écart. Les lots RNIC ne sont pas automatiquement additionnés ni assimilés au nombre total du programme.</p>
   <button className="bg-teal-800 text-white rounded-lg px-4 py-2 text-sm" type="submit">Enregistrer les informations</button>{saved&&<span className="ml-3 text-sm text-green-700">Enregistré pour cet export.</span>}
  </form>
 </div>;
}
