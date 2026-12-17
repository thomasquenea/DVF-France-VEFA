'use client';
import {useEffect,useRef} from 'react';
import type {Program,Result} from '@/lib/vefa';
import 'leaflet/dist/leaflet.css';
export default function ProgramMap({result,programs,onSelect}:{result:Result;programs:Program[];onSelect:(key:string)=>void}){
 const ref=useRef<HTMLDivElement>(null);const callback=useRef(onSelect);callback.current=onSelect;
 const mapRef=useRef<import('leaflet').Map|null>(null);const layer=useRef<import('leaflet').LayerGroup|null>(null);
 useEffect(()=>{let canceled=false;import('leaflet').then(L=>{if(canceled||!ref.current)return;const m=L.map(ref.current).setView([result.geocode.lat,result.geocode.lon],14);mapRef.current=m;L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(m);layer.current=L.layerGroup().addTo(m);render(L);});
 function render(L:typeof import('leaflet')){draw(L,layer.current,result,programs,k=>callback.current(k));const coords=programs.flatMap(p=>p.acts.filter(t=>t.lat!==null&&t.lon!==null).map(t=>[t.lat!,t.lon!] as [number,number]));if(coords.length)mapRef.current?.fitBounds(L.latLngBounds(coords),{padding:[30,30],maxZoom:16});}
 return()=>{canceled=true;mapRef.current?.remove();mapRef.current=null;layer.current=null;};
 },[result]);
 useEffect(()=>{let canceled=false;import('leaflet').then(L=>{if(!canceled)draw(L,layer.current,result,programs,k=>callback.current(k));});return()=>{canceled=true};},[programs,result]);
 return <section className="bg-white rounded-xl border p-4 space-y-3"><h2 className="font-semibold">Carte des programmes présumés</h2><div ref={ref} className="h-[400px] rounded-lg relative z-0 bg-slate-100"/><p className="text-xs text-slate-500">Cliquez sur un point pour afficher les actes du groupe. Vert : au moins un €/m² exploitable ; orange : montant d'acte seulement. Les positions correspondent aux parcelles DVF.</p></section>
}
function draw(L:typeof import('leaflet'),layer:import('leaflet').LayerGroup|null,r:Result,groups:Program[],select:(key:string)=>void){
 if(!layer)return;layer.clearLayers();
 if(r.params.scope==='rayon')L.circle([r.geocode.lat,r.geocode.lon],{radius:r.params.rayon_m,color:'#175f62',fillOpacity:.02,dashArray:'6 6'}).addTo(layer);
 L.circleMarker([r.geocode.lat,r.geocode.lon],{radius:7,color:'#183d44',fillColor:'#fff',fillOpacity:1,weight:3}).bindTooltip('Point de recherche').addTo(layer);
 for(const p of groups){const pts=p.acts.filter(t=>t.lat!==null&&t.lon!==null);if(!pts.length)continue;
 const pt=pts[0];const color=p.segments.estimation.actesPrixM2?'#15803d':'#d97706';const label=document.createElement('span');label.textContent=p.title+' · '+p.segments.estimation.actesActifs+' acte(s) neuf potentiel · '+(p.segments.estimation.prixMoyenM2?Math.round(p.segments.estimation.prixMoyenM2).toLocaleString('fr-FR')+' €/m²':'€/m² non calculable');
 L.circleMarker([pt.lat!,pt.lon!],{radius:Math.min(16,6+Math.sqrt(pts.length)),color,fillColor:color,fillOpacity:.75,weight:2}).bindTooltip(label).on('click',()=>select(p.key)).addTo(layer);
 }
}
