const assert=require('node:assert/strict');
const fs=require('fs');
const {processVefaRows,processSalesRows,flagRepeatedLots,commercialisation,segments,annotate,programGroups,summarize,VEFA}=require('../.test-build/vefa.js');
const {generateExcel}=require('../.test-build/excel.js');
const ExcelJS=require('exceljs');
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
 assert.equal(wb.getWorksheet('Actes VEFA').rowCount,acts.length+1);
 assert.equal(wb.getWorksheet('Logements retenus').rowCount,5);
 assert.ok(wb.getWorksheet('Synthèse programmes'));assert.ok(wb.getWorksheet('Par programme et année'));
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
 assert.equal(linked.length,4);
 const combined=[...va,...linked];flagRepeatedLots(combined);
 const linkedRows=combined.map(a=>annotate(a));
 const ln=id=>linkedRows.find(a=>a.id.endsWith(':'+id));
 assert.equal(ln('new').matchMethod,'Adresse exacte');
 assert.ok(ln('new').alertes.some(s=>s.includes('pendant la période')));
 assert.equal(ln('parcel').matchMethod,'Parcelle seulement');
 assert.equal(commercialisation(ln('repeat')),'Revente possible');
 assert.equal(commercialisation(ln('repeat2')),'Revente possible');
 assert.equal(commercialisation(ln('new')),'Vente à vérifier');
 assert.equal(commercialisation(annotate(ln('new'),{dateLivraison:'2025-03-01'})),'Vente avant livraison connue');
 assert.equal(commercialisation(annotate(ln('new'),{venteNeuve:'confirmee',venteSource:'Acte vendeur promoteur'})),'Vente neuf confirmée');
 assert.equal(segments(linkedRows).estimation.actes,4);
 assert.equal(programGroups(linkedRows,'adresse').length,1);
 assert.equal(programGroups(linkedRows,'parcelle').length,1);
 const wb2=new ExcelJS.Workbook();await wb2.xlsx.load(await generateExcel({...result,acts:combined},{},'adresse'));
 assert.equal(wb2.getWorksheet('Tous les actes').rowCount,7);
 assert.equal(wb2.getWorksheet('Ventes classiques').rowCount,5);
 assert.equal(wb2.getWorksheet('Actes VEFA').rowCount,3);
 console.log('Tests ventes classiques OK : adresse, parcelle, dates, lots répétés, prix séparés, Excel.');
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
