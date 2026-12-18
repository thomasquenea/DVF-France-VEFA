import {cleanInfo,type ProgramInfo} from './programs';
import {commercialisation,isVefa,summarize,type Program} from './vefa';
export function marketMetrics(g:Program,raw?:ProgramInfo){
 const i=cleanInfo(raw);
 const firstSales=g.acts.filter(t=>!t.annotation.exclude && (t.montant===null||t.montant>1) && (isVefa(t.nature)?(t.unknownLocal||t.type.split(' + ').some(x=>['Appartement','Maison','Non renseigné'].includes(x))):commercialisation(t)==='Vente neuf confirmée')).sort((a,b)=>a.date.localeCompare(b.date));
 const stats=summarize(firstSales.map(t=>({...t,referenceOnly:false})));
 const vefaDates=firstSales.filter(t=>isVefa(t.nature)).map(t=>t.date);
 const ds=[...new Set(g.acts.map(t=>t.annotation.dateLivraison).filter(d=>!!d&&/^\d{4}-\d{2}-\d{2}$/.test(d)))];
 const delivery=ds.length===1?ds[0]!:null;
 const total=i.verified&&i.housing?i.housing:null;
 // Only one identified or manually validated dwelling per eligible price act.
 // A repeated cadastral identifier is conservatively not counted a second time.
 const seen=new Set<string>();
 const identified=firstSales.filter(t=>{
   if(t.prixM2===null||t.lots.some(k=>seen.has(k)))return false;
   t.lots.forEach(k=>seen.add(k));return true;
 });
 const stockKnown=!!(i.verified&&i.stockAsOf&&i.stockSource&&i.stockRemaining!==undefined&&(total===null||i.stockRemaining<=total));
 const beforeKnown=!!(total&&delivery&&i.beforeSource&&i.soldBeforeDelivery!==undefined&&i.soldBeforeDelivery<=total);
 const beforeObserved=delivery?identified.filter(t=>t.date<delivery).length:null;
 const stockEstimate=total!==null&&identified.length>0&&identified.length<=total?total-identified.length:null;
 const rateEstimate=total&&beforeObserved!==null&&beforeObserved>0&&beforeObserved<=total?beforeObserved/total:null;
 return {price:stats.prixMoyenM2,priced:stats.actesPrixM2,actes:stats.actesActifs,identified:identified.length,total,
 stock:stockKnown?i.stockRemaining!:stockEstimate,stockStatus:stockKnown?'Documenté':stockEstimate!==null?'Indicatif DVF (pas stock réel)':'Non renseigné',
 rate:beforeKnown?i.soldBeforeDelivery!/total!:rateEstimate,rateStatus:beforeKnown?'Documenté':rateEstimate!==null?'Indicatif DVF (actes)':'Non renseigné',
 launch:i.verified&&i.launch?i.launch:null,firstVefa:vefaDates[0]||null,delivery,announced:i.verified?i.delivery||null:null,last:firstSales[firstSales.length-1]?.date||null,
 stockAsOf:stockKnown?i.stockAsOf||null:null, beforeObserved,stockKnown,beforeKnown};
}
