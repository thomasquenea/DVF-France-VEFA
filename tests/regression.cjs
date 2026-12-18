const assert=require('node:assert/strict');
const fs=require('fs');
const {processVefaRows,processSalesRows,flagRepeatedLots,commercialisation,segments,annotate,programGroups,summarize,VEFA}=require('../.test-build/vefa.js');
const {generateExcel}=require('../.test-build/excel.js');
const {marketMetrics}=require('../.test-build/market.js');
const {reconcileResults,extractHousing,identification}=require('../.test-build/reconcile.js');
const ExcelJS=require('exceljs');
const {matchRegistry,registryAddressKey,normalizeKey,registryLabel,verifiedName,askingComparison,parseOffers}=require('../.test-build/programs.js');
const req={adresse:'Paris',rayon_m:2000,date_debut:'2024-01-01',date_fin:'2026-06-30',scope:'commune',detecter_limitrophes:false,departements_supplementaires:[]};
const g={lat:48.86,lon:2.34,citycode:'75056',city:'Paris',label:'Paris',departement:'75',score:1,postcode:'75000'};
const row=(id,o={})=>({id_mutation:id,date_mutation:'2026-01-10',numero_disposition:'1',nature_mutation:VEFA,valeur_fonciere:'400000',adresse_numero:'10',adresse_suffixe:'',adresse_nom_voie:'RUE TEST',code_postal:'75001',code_commune:'75101',nom_commune:'Paris 1',code_departement:'75',id_parcelle:'75101000AB0001',type_local:'Appartement',surface_reelle_bati:'50',nombre_pieces_principales:'2',nombre_lots:'1',lot1_numero:'1',latitude:'48.86',longitude:'2.34',...o});
(async()=>{
 const raw=[row('a'),row('b',{type_local:'',surface_reelle_bati:'',valeur_fonciere:'300000',lot1_numero:'2'}),row('c',{nature_mutation:'Vente'}),row('d',{type_local:'Appartement',lot1_numero:'3'}),row('d',{type_local:'Appartement',lot1_numero:'4'}),row('e',{type_local:'Local industriel. commercial ou assimilé'}),row('f',{surface_reelle_bati:'',lot1_surface_carrez:'40',lot1_numero:'5'}),row('g',{id_parcelle:'75101000AB0002',adresse_numero:'12',surface_reelle_bati:'40',valeur_fonciere:'200000'}),row('h',{type_local:'',surface_reelle_bati:'',adresse_numero:'',adresse_nom_voie:'',id_parcelle:'75101000AB0003'}),row('h',{type_local:'',surface_reelle_bati:'',adresse_numero:'',adresse_nom_voie:'',id_parcelle:'75101000AB0003'})];
 const acts=processVefaRows(raw,req,g);
 assert.equal(acts.length,7);
 const rows=acts.map(a=>annotate(a));const get=id=>rows.find(a=>a.id.endsWith(':'+id));
 assert.equal(get('a').prixM2,8000);
 assert.equal(get('b').prixM2,null);assert.equal(get('b').montant,300000);
 assert.equal(get('d').prixM2,null);assert.equal(get('d').manualAllowed,false);
 assert.equal(get('e').manualAllowed,false);
 assert.equal(get('f').prixM2,10000);
 assert.equal(get('f').sourceSurface,'Carrez DVF (lot unique)');
 assert.equal(get('h').prixM2,null);
 assert.equal(annotate(get('b'),{confirm:true,surface:30}).prixM2,null);
 const annotations={'2026:b':{confirm:true,surface:30,source:'Acte vérifié',typologie:'T1',programme:'Résidence test'},'2026:g':{programme:'Résidence test'}};
 const enriched=acts.map(a=>annotate(a,annotations[a.id]));
 assert.equal(annotate(get('b'),annotations['2026:b']).prixM2,10000);
 assert.equal(annotate(get('d'),{confirm:true,surface:50,source:'Acte'}).prixM2,null);
 assert.equal(annotate(get('a'),{exclude:true}).prixM2,null);
 assert.equal(summarize(rows).actesPrixM2,3);
 assert.equal(summarize(rows).prixMoyenM2,(8000+10000+5000)/3);
 assert.equal(programGroups(enriched,'parcelle').find(p=>p.title==='Résidence test').acts.length,2);
 assert.equal(programGroups(rows,'parcelle').length,3);
 const result={geocode:g,params:req,acts,departements:['75'],avertissements:[]};
 const buf=await generateExcel(result,annotations,'parcelle');
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(buf);
 assert.equal(wb.getWorksheet('Transactions').rowCount,acts.length+5);
 assert.deepEqual(wb.worksheets.map(s=>s.name),['Programmes','Transactions','Sources et méthode']);
 assert.ok(wb.getWorksheet('Programmes').getRow(5).values.includes('Prix moyen acté €/m²'));
 const va=processVefaRows([row('anchor',{date_mutation:'2024-06-01',lot1_numero:'10'}),row('anchor2',{date_mutation:'2026-03-01',lot1_numero:'15'})],req,g);
 const salesRaw=[
   row('new',{nature_mutation:'Vente',date_mutation:'2025-01-03',lot1_numero:'11',id_parcelle:'75101000AB0009'}),
   row('repeat',{nature_mutation:'Vente',date_mutation:'2025-01-04',lot1_numero:'10'}),
   row('repeat2',{nature_mutation:'Vente',date_mutation:'2025-02-04',lot1_numero:'11',id_parcelle:'75101000AB0009'}),
   row('other',{nature_mutation:'Vente',date_mutation:'2025-01-05',adresse_numero:'13',id_parcelle:'75101000AB9999'}),
   row('before',{nature_mutation:'Vente',date_mutation:'2024-01-01',lot1_numero:'99'}),
   row('parking',{nature_mutation:'Vente',date_mutation:'2026-04-04',type_local:'Dépendance'}),
   row('parcel',{nature_mutation:'Vente',date_mutation:'2026-05-04',adresse_numero:'',adresse_nom_voie:'',lot1_numero:'14'}),
 ];
 const linked=processSalesRows(salesRaw,req,g,va);
 assert.equal(linked.length,5);
 const combined=[...va,...linked];flagRepeatedLots(combined);
 const linkedRows=combined.map(a=>annotate(a));
 const ln=id=>linkedRows.find(a=>a.id.endsWith(':'+id));
 assert.equal(ln('new').matchMethod,'Adresse exacte');
 assert.ok(ln('new').alertes.some(s=>s.includes('pendant la période')));
 assert.equal(ln('parcel').matchMethod,'Parcelle seulement');
 assert.equal(commercialisation(ln('repeat')),'Revente possible');
 assert.equal(commercialisation(ln('repeat2')),'Revente possible');
 assert.equal(commercialisation(ln('parking')),'Vente hors logement');
 assert.equal(commercialisation(ln('new')),'Vente à vérifier');
 assert.equal(commercialisation(annotate(ln('new'),{dateLivraison:'2025-03-01'})),'Vente avant livraison connue');
 assert.equal(commercialisation(annotate(ln('new'),{venteNeuve:'confirmee',venteSource:'Acte vendeur promoteur'})),'Vente neuf confirmée');
 assert.equal(segments(linkedRows).estimation.actes,4);
 assert.equal(programGroups(linkedRows,'adresse').length,1);
 assert.equal(programGroups(linkedRows,'parcelle').length,1);
 const wb2=new ExcelJS.Workbook();await wb2.xlsx.load(await generateExcel({...result,acts:combined},{},'adresse'));
 assert.equal(wb2.getWorksheet('Transactions').rowCount,12);
 // Programme livré : les VEFA historiques restent des références, et les actes
 // classiques de la période sont tous visibles. Le prix symbolique reste hors moyenne.
 const historic=processVefaRows([row('hist',{date_mutation:'2023-08-10',valeur_fonciere:'800000'})],{...req,date_debut:'2021-01-01'},g).map(a=>({...a,referenceOnly:true}));
 const inPeriod=processVefaRows([row('symbol',{date_mutation:'2026-03-02',valeur_fonciere:'1'})],req,g);
 const linkedHistoric=processSalesRows([row('sale24',{nature_mutation:'Vente',date_mutation:'2024-07-12',lot1_numero:'88'}),row('sale1',{nature_mutation:'Vente',date_mutation:'2025-01-01',valeur_fonciere:'1',lot1_numero:'99'})],req,g,[...historic,...inPeriod]);
 assert.equal(linkedHistoric.length,2);
 const hr=[...historic,...inPeriod,...linkedHistoric].map(a=>annotate(a));
 const sg=segments(hr);
 assert.equal(sg.vefa.actes,1);
 assert.equal(sg.vefa.prixMoyenM2,null);
 assert.equal(sg.estimation.actes,1);
 assert.equal(sg.ventes.actes,2);
 assert.equal(sg.ventes.montantMoyenActe,400000);
 assert.equal(programGroups(hr,'parcelle')[0].historicalCount,1);
 const wh=new ExcelJS.Workbook();await wh.xlsx.load(await generateExcel({...result,acts:[...historic,...inPeriod,...linkedHistoric]},{},'parcelle'));
 assert.equal(wh.getWorksheet('Transactions').rowCount,9);
 assert.ok(wh.getWorksheet('Programmes').rowCount>=6);
 const fallback=processVefaRows([row('geo-known'),row('geo-missing',{latitude:'',longitude:'',lot1_numero:'5'})],{...req,scope:'rayon'},g);
 assert.equal(fallback.length,2);
 assert.ok(fallback.find(a=>a.id.endsWith('geo-missing')).alertes.some(s=>s.includes('Position reprise')));
 console.log('Tests historique, actes symboliques, ventes hors logement et géocodage parcellaire OK.');
 console.log('Tests ventes classiques OK : adresse, parcelle, dates, lots répétés, prix séparés, Excel.');
 const target={communes:['75101'],addressKeys:['75101|10||rue test'],parcels:['75101000AB0001']};
 const registry=[{id:'A1',name:'Résidence A',commune:'75101',address:'10 r Test 75001 Paris',addressKeys:[registryAddressKey('75101','10 r Test 75001 Paris')],parcels:['75101-000-AB-0001'],housing:20,construction:'2022',registered:'2022-10-01',updated:'2026-01-01',source:'https://data.gouv.fr/'},
 {id:'A2',name:'Résidence B',commune:'75101',address:'10 rue Test',addressKeys:[registryAddressKey('75101','10 rue Test')],parcels:['75101000AB0001'],housing:30,construction:'2022',registered:'2022-10-01',updated:'2026-01-01',source:'https://data.gouv.fr/'},
 {id:'A3',name:'Autre',commune:'75101',address:'11 rue Test',addressKeys:[registryAddressKey('75101','11 rue Test')],parcels:['75101000AB9999'],housing:10,construction:'2022',registered:'',updated:'',source:'https://data.gouv.fr/'}];
 const matched=matchRegistry(target,registry);
 assert.equal(matched.length,2);assert.equal(matched[0].score,3);
 assert.equal(registryLabel(matched),'Plusieurs copropriétés possibles (2)');
 assert.equal(verifiedName(undefined,matched,'Groupe DVF'),'Groupe DVF');
 assert.equal(verifiedName(undefined,matched.slice(0,1),'Groupe DVF'),'Résidence A');
 const pi={name:'Programme test',developer:'Promoteur test',verified:true,source:'https://example.com/',askingM2:10000,askingCount:2,observed:'2026-12-18',priceSource:'https://example.com/prix'};
 assert.equal(askingComparison({...pi,verified:false},8000).delta,null);
 assert.equal(askingComparison(pi,8000).delta,25);
 assert.equal(parseOffers('450000;45\n600000;60').askingM2,10000);
 const w5=new ExcelJS.Workbook();await w5.xlsx.load(await generateExcel(result,annotations,'parcelle',{'P:75101000AB0001':pi},registry,[],'2026-12-18'));
 assert.ok(w5.getWorksheet('Sources et méthode').rowCount>=15);
 assert.ok(w5.getWorksheet('Programmes').getRow(5).values.includes('Prix affiché documenté'));
 const mg=programGroups(va.map(a=>annotate(a,{dateLivraison:'2026-06-01'})),'parcelle')[0];
 const noTotal=marketMetrics(mg);assert.equal(noTotal.stock,null);assert.equal(noTotal.rate,null);
 const estimate=marketMetrics(mg,{...pi,housing:20});assert.equal(estimate.stock,18);assert.equal(estimate.rate,0.1);assert.equal(estimate.stockKnown,false);
 const verified=marketMetrics(mg,{...pi,housing:20,stockRemaining:0,stockAsOf:'2026-12-18',stockSource:'https://example.com/stock',soldBeforeDelivery:16,beforeSource:'https://example.com/sales',launch:'2023-01-01'});
 assert.equal(verified.stock,0);assert.equal(verified.rate,0.8);assert.equal(verified.stockKnown,true);assert.equal(verified.beforeKnown,true);assert.equal(verified.launch,'2023-01-01');
 assert.equal(verified.last,'2026-03-01');
 const w6=new ExcelJS.Workbook();await w6.xlsx.load(await generateExcel({...result,acts:va},Object.fromEntries(va.map(a=>[a.id,{dateLivraison:'2026-06-01'}])),'parcelle',{[mg.key]:{...pi,housing:20,stockRemaining:0,stockAsOf:'2026-12-18',stockSource:'https://example.com/stock',soldBeforeDelivery:16,beforeSource:'https://example.com/sales'}}));
 assert.equal(w6.getWorksheet('Programmes').getCell('F6').value,0);assert.equal(w6.getWorksheet('Programmes').getCell('H6').value,0.8);assert.equal(w6.getWorksheet('Programmes').getCell('H6').numFmt,'0.0%');assert.ok(w6.getWorksheet('Programmes').getCell('L6').value instanceof Date);
 const webA={title:'Résidence : Les Jardins',url:'https://promoteur.example.com/les-jardins',description:'À Paris, 10 rue Test. La résidence comprend 48 logements.'};
 const webB={...webA,url:'https://annonces.example.org/les-jardins'};
 const research=reconcileResults([webA,webB],['75101|10||rue test'],['Paris'],[]);
 assert.equal(research.name,'Les Jardins');assert.equal(research.housing,48);assert.match(research.status,/2 domaines/);
 assert.equal(extractHousing('Il reste 12 logements disponibles.'),null);
 assert.equal(extractHousing('La résidence compte 12 logements disponibles.'),null);
 assert.equal(reconcileResults([webA],['75101|11||rue test'],['Paris'],[]).housing,null);
 assert.equal(reconcileResults([webA,{...webB,description:'À Paris, 10 rue Test. La résidence comprend 80 logements.'}],['75101|10||rue test'],['Paris'],[]).housing,null);
 assert.equal(identification(undefined,matched,'DVF').housing,null);
 assert.equal(identification(undefined,[matched[0]],'DVF').housing,20);
 assert.equal(identification({research},[],'DVF').housing,48);
 assert.equal(marketMetrics(mg,{research}).total,null);
 const cross=identification({research},[{...matched[0],name:'Les Jardins',housing:48}],'DVF');assert.match(cross.status,/web \+ RNIC/);
 assert.equal(identification({research},[{...matched[0],name:'Les Jardins',housing:30}],'DVF').housing,null);
 const w7=new ExcelJS.Workbook();await w7.xlsx.load(await generateExcel({...result,acts:va},{},'parcelle',{[mg.key]:{research}}));
 assert.equal(w7.getWorksheet('Programmes').getCell('A6').value,'Les Jardins');
 assert.equal(w7.getWorksheet('Programmes').getCell('E6').value,48);
 assert.equal(w7.getWorksheet('Programmes').getCell('F6').value,null);
 assert.equal(w7.getWorksheet('Programmes').getCell('E6').fill.fgColor.argb,'FFFFEBC6');
 assert.equal(w7.getWorksheet('Programmes').getCell('X6').value.hyperlink,webA.url);
 console.log('Tests V7 : concordance, nombre de logements, adresse erronée, stock non confondu avec total, conflits et RNIC OK.');
 console.log('Tests V6 : 3 onglets, stock documenté zéro, taux, qualité, dates Excel OK.');
 console.log('Tests V5 : normalisation RNIC, ambiguïtés, prix affichés, Excel OK.');
 if(process.env.DVF_REAL_CSV){
   const Papa=require('papaparse');
   const {data}=Papa.parse(fs.readFileSync(process.env.DVF_REAL_CSV,'utf8'),{header:true,skipEmptyLines:'greedy'});
   const parsed=data.map(({__id,...r})=>r);
   const real=processVefaRows(parsed,req,g);
   const stats=summarize(real.map(a=>annotate(a)));
   console.log('Jeu officiel :',parsed.length,'lignes,',stats.actes,'actes VEFA,',stats.actesPrixM2,'actes logement avec €/m²,',programGroups(real.map(a=>annotate(a)),'parcelle').length,'groupes présumés');
   assert.equal(real.length,105);
   assert.ok(real.every(t=>t.nature===VEFA));
 }
 console.log('Tests VEFA OK : filtre exact, données manquantes, dédoublonnage, vente groupée, Carrez, annotations, regroupement, Excel.');
})().catch(e=>{console.error(e);process.exitCode=1;});
