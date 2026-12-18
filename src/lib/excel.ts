import ExcelJS from 'exceljs';
import {matchRegistry,targetForProgram,registryLabel,verifiedName,askingComparison,cleanInfo,safeUrl,type RegistryEntry,type ProgramInfo} from './programs';
import {annotate,programGroups,commercialisation,isVefa,type Result,type Annotation,type Grouping} from './vefa';
import {identification} from './reconcile';
import {marketMetrics} from './market';
type Val=string|number|Date|null;
type Col=[string,number,string?];
const EUR='#,##0 "€"';
const M2='#,##0 "€/m²"';
const DATE='dd/mm/yyyy';
const PCT='0.0%';
const iso=(s:string|null|undefined):Date|null=>s&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))?new Date(s+'T00:00:00Z'):null;
const fill=(argb:string):ExcelJS.Fill=>({type:'pattern',pattern:'solid',fgColor:{argb}});
function table(wb:ExcelJS.Workbook,name:string,title:string,subtitle:string,cols:Col[],bands:[number,number,string][],data:Val[][],freeze=1){
 const ws=wb.addWorksheet(name,{views:[{state:'frozen',xSplit:freeze,ySplit:5,showGridLines:false}],properties:{defaultRowHeight:28}});
 cols.forEach((c,i)=>{ws.getColumn(i+1).width=c[1];if(c[2])ws.getColumn(i+1).numFmt=c[2];});
 const wide=cols.length;ws.mergeCells(1,1,1,wide);ws.getCell('A1').value=title;ws.getRow(1).height=36;
 ws.getCell('A1').font={name:'Calibri',size:19,bold:true,color:{argb:'FFFFFFFF'}};ws.getCell('A1').fill=fill('FF12353B');ws.getCell('A1').alignment={vertical:'middle',indent:1};
 ws.mergeCells(2,1,2,wide);ws.getCell('A2').value=subtitle;ws.getRow(2).height=28;ws.getCell('A2').font={size:11,color:{argb:'FF345860'}};ws.getCell('A2').fill=fill('FFE7F2F1');ws.getCell('A2').alignment={vertical:'middle',indent:1,wrapText:true};
 ws.getRow(3).height=8;
 bands.forEach(([a,b,label],i)=>{if(a!==b)ws.mergeCells(4,a,4,b);const c=ws.getCell(4,a);c.value=label;c.fill=fill(i%2?'FF356B71':'FF22565C');c.font={bold:true,color:{argb:'FFFFFFFF'},size:11};c.alignment={vertical:'middle',horizontal:'left',indent:1};});ws.getRow(4).height=24;
 const header=ws.getRow(5);header.values=cols.map(c=>c[0]);header.height=43;header.eachCell(c=>{c.fill=fill('FFDBE9E8');c.font={bold:true,color:{argb:'FF173F46'},size:11};c.alignment={vertical:'middle',wrapText:true};c.border={bottom:{style:'thin',color:{argb:'FF7B9D9F'}}};});
 data.forEach((values,j)=>{const r=ws.addRow(values);r.height=name==='Programmes'?46:name==='Sources et méthode'?62:32;
 for(let k=1;k<=wide;k++){const c=r.getCell(k);c.fill=fill(j%2?'FFF2F6F6':'FFFFFFFF');c.font={name:'Calibri',size:11,color:{argb:'FF203C42'},bold:name==='Programmes'&&[1,3,6,8].includes(k)};c.alignment={vertical:'middle',wrapText:true,horizontal:typeof values[k-1]==='number'?'right':'left'};c.border={bottom:{style:'hair',color:{argb:'FFD9E4E4'}}};if(typeof values[k-1]==='string'&&cols[k-1][0].startsWith('Lien')){const url=safeUrl(values[k-1]);if(url){c.value={text:url,hyperlink:url};c.font={color:{argb:'FF14686E'},underline:true,size:10};}}}
 });
 if(data.length)ws.autoFilter={from:{row:5,column:1},to:{row:5+data.length,column:wide}};
 ws.properties.tabColor={argb:name==='Programmes'?'FF126B68':name==='Transactions'?'FF689A9C':'FFB3C9C9'};
 return ws;
}
export async function generateExcel(result:Result,annotations:Record<string,Annotation>,mode:Grouping,programInfo:Record<string,ProgramInfo>={},registry:RegistryEntry[]=[],registryWarnings:string[]=[],registryDate=''){
 const wb=new ExcelJS.Workbook();wb.creator='DVF Neuf – VEFA V6';
 const rows=result.acts.filter(t=>isVefa(t.nature)||t.nature==='Vente').map(t=>annotate({...t,referenceOnly:false},annotations[t.id]));
 const groups=programGroups(rows,mode);
 const matches=new Map(groups.map(g=>[g.key,matchRegistry(targetForProgram(g),registry)]));
 const infoFor=(key:string)=>cleanInfo(programInfo[key]);
 const titleFor=(g:typeof groups[number])=>identification(infoFor(g.key),matches.get(g.key)||[],g.title).name;
 const groupByAct=new Map(groups.flatMap(g=>g.acts.map(t=>[t.id,g] as const)));
 const zone=result.geocode.label+'  •  '+(result.params.scope==='commune'?'Commune':result.params.rayon_m+' m')+'  •  DVF : '+result.params.date_debut+' – '+result.params.date_fin;
 const summaries=groups.map(g=>{const i=infoFor(g.key),m=marketMetrics(g,i),ms=matches.get(g.key)||[],comp=askingComparison(i,m.price);return {g,i,m,ms,comp,id:identification(i,ms,g.title)};});
 const main=table(wb,'Programmes','ÉTUDE DE MARCHÉ  |  LOGEMENT NEUF',zone+'  •  '+groups.length+' groupes identifiés',
 [['Programme',34],['Adresse(s)',39],['Prix moyen acté €/m²',19,M2],['Références prix',13,'0'],['Logements totaux (voir statut)',17,'0'],['Lots restants / estimation',19,'0'],['Qualité du stock',25],['Taux acté avant livraison',19,PCT],['Qualité du taux',24],['Début commercialisation documenté',21,DATE],['Première VEFA observée',19,DATE],['Livraison effective',18,DATE],['Livraison annoncée',20],['Dernière vente neuf observée',21,DATE],['Actes VEFA économiques',17,'0'],['Ventes neuf confirmées',17,'0'],['Ventes classiques à vérifier',17,'0'],['Actes logement unitaire identifiés',19,'0'],['Date stock documenté',17,DATE],['Dernière vente à vérifier',20,DATE],['Promoteur',23],['Prix affiché documenté',19,M2],['Identification',34],['Lien source identification',36],['Clé groupe',26]],
 [[1,2,'PROGRAMME'],[3,4,'PRIX ACTÉS'],[5,9,'COMMERCIALISATION'],[10,14,'CALENDRIER'],[15,20,'INDICATEURS DVF'],[21,25,'ENRICHISSEMENT']],
 summaries.map(({g,i,m,ms,comp,id})=>[titleFor(g),g.addresses.join(' | '),m.price,m.priced,m.total??id.housing,m.stock,m.stockStatus,m.rate,m.rateStatus,iso(m.launch),iso(m.firstVefa),iso(m.delivery),m.announced,iso(m.last),g.acts.filter(t=>isVefa(t.nature)&&!t.annotation.exclude&&(t.montant===null||t.montant>1)).length,g.segments.confirmed.actesActifs,g.segments.candidates.actesActifs,m.identified,iso(m.stockAsOf),iso(g.segments.candidates.last),i.developer||null,comp.price,id.status,id.source||null,g.key]),2);
 summaries.forEach(({m,id},i)=>{const r=main.getRow(i+6);if(id.housing!==null){r.getCell(5).fill=fill(m.total!==null?'FFD2F0E3':'FFFFEBC6');r.getCell(5).note=id.status+(m.total===null?' ; volume proposé non utilisé pour le stock ou le taux.':'');}for(const [k,known] of [[6,m.stockKnown],[8,m.beforeKnown]] as const){const c=r.getCell(k);if(c.value!==null)c.fill=fill(known?'FFD2F0E3':'FFFFEBC6');}r.getCell(3).fill=fill('FFE4F2EF');});
 table(wb,'Transactions','TRANSACTIONS  |  DÉTAIL DES ACTES',zone+'  •  Toutes les mutations rattachées, y compris les actes non retenus',
 [['Programme',29],['Adresse DVF',34],['Date acte',16,DATE],['Nature DVF',24],['Qualification',25],['Type de bien',20],['Montant acte',18,EUR],['Surface retenue m²',16,'0.0'],['Prix €/m²',17,M2],['Typologie',12],['Statut prix',18],['Source surface',24],['Rattachement',22],['Lot déjà observé',17],['Parcelles',24],['Lots cadastraux',30],['ID mutation',26],['Source qualification',31],['Alertes',54]],
 [[1,3,'LOCALISATION ET DATE'],[4,10,'ACTE ET PRIX'],[11,14,'QUALITÉ'],[15,19,'TRAÇABILITÉ']],
 rows.sort((a,b)=>a.date.localeCompare(b.date)).map(t=>{const g=groupByAct.get(t.id);return [g?titleFor(g):'',t.adresse,iso(t.date),isVefa(t.nature)?'VEFA':'Vente',commercialisation(t),t.type,t.montant,t.surface,t.prixM2,t.typologie,t.statut,t.sourceSurface,t.matchMethod||'',t.repeatedLot?'Oui (à vérifier)':'',t.parcelles.join(' | '),t.lots.join(' | '),t.id,t.annotation.venteSource||'',t.alertes.join(' | ')];}),2);
 const sourceRows:Val[][]=[
 ['Méthode','Période et zone',zone,null,null],
 ['Méthode','Identification','Programmes présumés via les VEFA observées dans la période, regroupés par '+mode+'. Les programmes sans VEFA observée et ceux hors historique ne sont pas détectés.',null,null],
 ['Méthode','Prix moyen acté','Moyenne des €/m² des VEFA économiques et des premières ventes classiques confirmées. Exclut les reventes possibles, actes non qualifiés, symboliques et actes sans surface fiable. Aucun plafond de prix automatique.',null,null],
 ['Méthode','Lots restants','Vert : stock documenté daté et sourcé. Orange : total vérifié moins actes logement unitaire identifiés (indication DVF uniquement, pas un stock commercial). Une mutation peut contenir plusieurs logements et les données peuvent être incomplètes ; les réservations ne figurent pas dans DVF.',null,null],
 ['Méthode','Taux avant livraison','Vert : logements vendus avant livraison documentés / logements totaux du même périmètre, livraison effective renseignée. Orange : actes logement unitaire identifiés avant livraison / total documenté. Ce taux acté indicatif ignore les réservations et actes non identifiés ; ne constitue pas un taux définitif.',null,null],
 ['Méthode','Calendrier','Le lancement commercial réel doit être sourcé. La première VEFA (acte notarié) est une référence distincte ; la livraison annoncée diffère de la date effective. Dernière vente = dernière VEFA économique résidentielle ou première vente classique confirmée observée, non preuve de fin de commercialisation.',null,null],
 ['Méthode','Volumes','Les actes logement unitaire identifiés ont un prix exploitable ; les répétitions de lots cadastraux sont écartées du compteur indicatif. Les lots cadastraux peuvent inclure parkings et annexes ; ne pas assimiler actes ou lots cadastraux à des logements.',null,null],
 ['Méthode','Rapprochement web','Le nom et le volume proposés proviennent de résultats de recherche contenant une adresse et commune concordantes. Les extraits ne prouvent pas le périmètre commercial ; valider sur la source. Vert/vérifié seulement après validation manuelle. Les totaux proposés ne servent pas au stock ou taux.',null,null],
 ['Méthode','RNIC','Rapprochements possibles par adresse et parcelle. Les copropriétés ne sont jamais additionnées automatiquement ; le périmètre de commercialisation doit être vérifié. Consultation : '+(registryDate||'non consulté'),null,'https://www.data.gouv.fr/datasets/registre-national-dimmatriculation-des-coproprietes/'],
 ['Source','DVF','Demandes de valeurs foncières géolocalisées, actes notariés. Couverture et disponibilité à contrôler.',null,'https://www.data.gouv.fr/'],
 ...result.avertissements.map(w=>['Avertissement','DVF',w,null,null]),
 ...registryWarnings.map(w=>['Avertissement','RNIC',w,null,null]),
 ...summaries.flatMap(({g,i,ms})=>[
 ...(i.source?[['Programme',titleFor(g),'Source programme / périmètre '+(i.verified?'vérifié':'à vérifier')+(i.launch?' ; lancement '+i.launch:'')+(i.delivery?' ; livraison annoncée '+i.delivery:''),g.key,i.source]]:[]),
 ...(i.stockSource?[['Stock',titleFor(g),'Stock déclaré : '+(i.stockRemaining??'—')+' ; date : '+(i.stockAsOf||'—'),g.key,i.stockSource]]:[]),
 ...(i.beforeSource?[['Taux',titleFor(g),'Vendus avant livraison déclarés : '+(i.soldBeforeDelivery??'—'),g.key,i.beforeSource]]:[]),
 ...(i.priceSource?[['Prix affichés',titleFor(g),'Prix : '+(i.askingM2??'—')+' €/m² ; '+(i.askingCount??'—')+' offres ; '+(i.observed||'—'),g.key,i.priceSource]]:[]),
 ...(i.research?.evidence||[]).map(e=>['Web',titleFor(g),i.research!.status+' ; '+(e.name||'Nom non identifié')+' ; '+(e.housing??'—')+' logements ; '+e.excerpt,g.key,e.url]),
 ...ms.map(m=>['RNIC',titleFor(g),m.name+' ; '+m.address+' ; '+m.reason+' ; '+(m.housing??'—')+' lots habitation (non assimilés au total commercial)',g.key,m.source])])
 ];
 table(wb,'Sources et méthode','SOURCES  |  MÉTHODOLOGIE',zone,[['Rubrique',19],['Sujet / programme',34],['Méthode / éléments de preuve',100],['Clé groupe',26],['Lien source',48]],[[1,3,'CADRE ET JUSTIFICATIFS'],[4,5,'TRAÇABILITÉ']],sourceRows,1);
 return Buffer.from(await wb.xlsx.writeBuffer());
}
