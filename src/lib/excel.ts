import ExcelJS from 'exceljs';
import {annotate,programGroups,summarize,groupKey,isVefa,TYPOLOGIES,type Result,type Annotation,type Grouping,type Annotated} from './vefa';
const n=(x:number|null)=>x===null?null:Math.round(x*100)/100;
function sheet(wb:ExcelJS.Workbook,name:string,head:string[],data:(string|number|null)[][]){
 const ws=wb.addWorksheet(name);
 ws.addRow(head);for(const row of data)ws.addRow(row);
 ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF173F46'}};
 ws.getRow(1).height=29;ws.getRow(1).alignment={vertical:'middle',wrapText:true};
 ws.columns.forEach((c,i)=>{c.width=Math.min(48,Math.max(14,head[i].length+4));if(i<4)c.width=Math.max(c.width,21);});
 ws.views=[{state:'frozen',ySplit:1}];
 if(data.length)ws.autoFilter={from:{row:1,column:1},to:{row:data.length+1,column:head.length}};
 for(let i=1;i<=head.length;i++) if(/€|m²/.test(head[i-1]))ws.getColumn(i).numFmt='#,##0.00';
 return ws;
}
const statsHead=['Actes détectés','Actes non exclus','Actes avec montant','Actes logement €/m²','Dont enrichis manuellement','Montant total actes (€)','Montant moyen acte (€)','Montant médian acte (€)','Prix moyen logement (€)','Prix moyen €/m²','Médiane €/m²','Prix pondéré €/m²','Surface moyenne m²','Min €/m²','Max €/m²','Premier acte','Dernier acte'];
function statsRow(ts:Annotated[]){const s=summarize(ts);return [s.actes,s.actesActifs,s.actesMontant,s.actesPrixM2,s.actesManuels,n(s.montantTotalActe),n(s.montantMoyenActe),n(s.montantMedianActe),n(s.prixMoyenActeLogement),n(s.prixMoyenM2),n(s.prixMedianM2),n(s.prixPondereM2),n(s.surfaceMoyenne),n(s.minM2),n(s.maxM2),s.first,s.last];}
export async function generateExcel(result:Result,annotations:Record<string,Annotation>,mode:Grouping){
 const wb=new ExcelJS.Workbook();wb.creator='DVF Neuf – VEFA';
 const rows=result.acts.filter(t=>isVefa(t.nature)).map(t=>annotate(t,annotations[t.id]));
 const groups=programGroups(rows,mode);
 const titles=new Map(groups.map(g=>[g.key,g.title]));
 sheet(wb,'Synthèse programmes',['Programme présumé / nommé','Clé groupe','Adresses','Parcelles',...statsHead],groups.map(g=>[g.title,g.key,g.addresses.join(' | '),g.parcelles.join(' | '),...statsRow(g.acts)]));
 sheet(wb,'Synthèse globale',['Périmètre',...statsHead],[[result.geocode.label,...statsRow(rows)]]);
 const actsHead=['Programme','Clé groupe','ID mutation','Date acte','Nature','Adresse DVF / parcelle','Commune','Parcelles','Lots identifiés','Nb lots','Type DVF','Montant acte (€)','Surface bâtie DVF m²','Carrez lot unique m²','Surface retenue m²','Source surface','Typologie','Prix logement €/m²','Statut','Distance m','Décision manuelle','Alertes'];
 const actRows=(r:Annotated[])=>r.map(t=>[titles.get(groupKey(t,mode))||'',groupKey(t,mode),t.id,t.date,t.nature,t.adresse,t.commune,t.parcelles.join(' | '),t.lots.join(' | '),t.nombreLots,t.type,t.montant,t.surfaceBatie,t.surfaceCarrez,t.surface,t.sourceSurface,t.typologie,n(t.prixM2),t.statut,t.distance===null?null:Math.round(t.distance),t.annotation.exclude?'Exclu':t.annotation.confirm?'Confirmation / '+(t.annotation.source||''):'',t.alertes.join(' | ')]);
 sheet(wb,'Actes VEFA',actsHead,actRows(rows));
 sheet(wb,'Logements retenus',actsHead,actRows(rows.filter(t=>t.statut==='retenue')));
 sheet(wb,'Actes à contrôler',actsHead,actRows(rows.filter(t=>t.statut!=='retenue')));
 sheet(wb,'Par programme et typologie',['Programme','Clé groupe','Typologie',...statsHead],groups.flatMap(g=>TYPOLOGIES.map(typo=>[g.title,g.key,typo,...statsRow(g.acts.filter(t=>t.statut==='retenue'&&t.typologie===typo))])));
 const years=Array.from({length:Number(result.params.date_fin.slice(0,4))-Number(result.params.date_debut.slice(0,4))+1},(_,i)=>Number(result.params.date_debut.slice(0,4))+i);
 sheet(wb,'Par programme et année',['Programme','Clé groupe','Année','Période',...statsHead],groups.flatMap(g=>years.flatMap(y=>['Année sélectionnée','S1 uniquement'].map(period=>[g.title,g.key,y,period,...statsRow(g.acts.filter(t=>t.date.startsWith(String(y))&&(period!=='S1 uniquement'||t.date.slice(5,10)<='06-30')))]))));
 const meta=wb.addWorksheet('Méthodologie');
 for(const [k,v] of [['Source','DVF géolocalisées — data.gouv.fr, actes notariés'],['Filtre nature',"Vente en l'état futur d'achèvement uniquement"],['Période',result.params.date_debut+' – '+result.params.date_fin],['Zone',result.geocode.label],['Périmètre',result.params.scope==='commune'?'Commune INSEE '+result.geocode.citycode:'Rayon '+result.params.rayon_m+' m'],['Départements',result.departements.join(', ')],['Regroupement',mode+' ; noms manuels prioritaires, fusion dans la même commune'],['Actes','Une mutation DVF n’est pas nécessairement un logement ; ventes groupées, commerces, parkings et actes non typés peuvent être inclus dans le montant moyen des actes.'],['Montant','Valeur foncière globale telle que publiée. Ne pas assimiler à un prix TTC net hors parkings ou à un prix de réservation.'],['Prix €/m²','Seulement un logement identifié avec surface positive, ou confirmation et surface documentée saisies manuellement. Aucun prix imputé.'],['Surface','Surface réelle bâtie DVF ; Carrez uniquement si appartement et lot unique identifiés ; saisies manuelles avec source. Ce ne sont pas nécessairement des surfaces habitables.'],['Prix moyen / pondéré','Moyenne arithmétique des €/m² individuels ; pondéré = somme montants / somme surfaces.'],['Programme','Présumé par parcelle ou adresse (pas de nom commercial DVF). Vérifier, renommer ou fusionner les groupes.'],['Couverture','2026 limitée au 30 juin au 16 décembre 2026 ; vérifier couverture et complétude, certaines ventes sans géocodage.'],...result.avertissements.map(w=>['Avertissement',w])])meta.addRow([k,v]);
 meta.getColumn(1).width=30;meta.getColumn(2).width=120;meta.getColumn(2).alignment={wrapText:true};meta.eachRow(row=>{row.height=43;row.getCell(1).font={bold:true};});
 return Buffer.from(await wb.xlsx.writeBuffer());
}
