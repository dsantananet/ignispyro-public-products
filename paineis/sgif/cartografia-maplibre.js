window.ignispyroIniciarMapLibre = (() => {
  'use strict';
  const baseUrl='https://cdn.jsdelivr.net/npm/maplibre-gl@5.9.0/dist/';
  const jsIntegrity='sha384-81ppUWZZO+pveTPk4qU9cZuScEFULHfuOMHVJHFZ7xVBlWQTG1zsPrVIMGAl1WMb', cssIntegrity='sha384-gNYNsUmuZqDYiT3gbirWTV5K7rt71RoveS/yXAaU09d4ZUmeDVTD3XoqB6uJAIFR';
  function loadEngine(){
    return new Promise((resolve,reject)=>{
      const css=document.createElement('link'), lib=document.createElement('script');
      css.rel='stylesheet';css.href=baseUrl+'maplibre-gl.css';css.integrity=cssIntegrity;css.crossOrigin='anonymous';
      lib.src=baseUrl+'maplibre-gl.js';lib.integrity=jsIntegrity;lib.crossOrigin='anonymous';
      let cssOk=false,jsOk=false;
      const timer=setTimeout(()=>reject(new Error('engine timeout')),4500);
      const done=()=>{if(cssOk&&jsOk){clearTimeout(timer);resolve(window.maplibregl)}};
      css.onload=()=>{cssOk=true;done()};lib.onload=()=>{jsOk=true;done()};
      css.onerror=lib.onerror=()=>{clearTimeout(timer);reject(new Error('engine unavailable'))};
      document.head.append(css,lib);
    });
  }
  return async ({features,metric,base,town,status,source,key,names,cuts,colors,num,whole,syncTown})=>{
    if(!('WebGL2RenderingContext' in window))throw Error('WebGL2 unavailable');
    const ml=await loadEngine(); if(!ml?.Map)throw Error('no MapLibre');
    const extent=[[-9.57,36.91],[-6.16,42.18]];
    const map=new ml.Map({container:'open-map',style:{version:8,sources:{},layers:[{id:'claro',type:'background',paint:{'background-color':'#edf2f2'}}]},bounds:extent,fitBoundsOptions:{padding:22},minZoom:4,maxZoom:18,scrollZoom:false,attributionControl:{compact:true}});
    return await new Promise((resolve,reject)=>{
      const loader=setTimeout(()=>fail(new Error('map timeout')),5000);
      const fail=err=>{clearTimeout(loader);map.remove();reject(err)};
      map.once('load',()=>{
        clearTimeout(loader);
        try{
          const data={type:'FeatureCollection',features:features.map(f=>({...f,properties:{code:f.properties.code,name:f.properties.name,
            ignicoes:f.properties.v[0],queimas:f.properties.v[1],queimadas:f.properties.v[2]}}))};
          const value=()=>['get',metric.value];
          const bins=()=>['case',['==',value(),null],'#e1e6e9',['step',['number',value(),0],colors[0],cuts[metric.value][0],colors[1],cuts[metric.value][1],colors[2],cuts[metric.value][2],colors[3]]];
          map.addSource('municipios',{type:'geojson',data});
          map.addLayer({id:'municipios-poligonos',type:'fill',source:'municipios',paint:{'fill-color':bins(),'fill-opacity':0.8}});
          map.addLayer({id:'municipios-limites',type:'line',source:'municipios',paint:{'line-color':'#183f46','line-width':0.8}});
          map.addLayer({id:'municipio-selecao',type:'line',source:'municipios',filter:['==',['get','code'],''],paint:{'line-color':'#0d2428','line-width':3}});
          map.addControl(new ml.NavigationControl({showCompass:false}),'top-right');
          map.addControl(new ml.ScaleControl({unit:'metric'}),'bottom-left');
          const restore=()=>map.fitBounds(extent,{padding:20,duration:0});
          const legend=()=>{const t=cuts[metric.value];key.textContent='Classes: < '+t[0]+'; '+t[0]+'–'+(t[1]-1)+'; '+t[1]+'–'+(t[2]-1)+'; ≥ '+t[2]+'. Cinzento: sem valor divulgado.';};
          function pick(zoom){
            const f=data.features.find(v=>v.properties.code===town.value);
            map.setFilter('municipio-selecao',['==',['get','code'],town.value]);
            if(!f){status.textContent='Selecione um município no mapa ou na lista.';if(zoom)restore();return;}
            const n=f.properties[metric.value];
            status.textContent=f.properties.name+' · '+names[metric.value]+': '+(n===null?'sem valor divulgado':num.format(n));
            if(zoom){
              const points=f.geometry.coordinates.flat(f.geometry.type==='MultiPolygon'?2:1);
              const bounds=new ml.LngLatBounds();for(const p of points)bounds.extend(p);
              if(!bounds.isEmpty())map.fitBounds(bounds,{maxZoom:12,padding:30,duration:0});
            }
          }
          function raster(){
            if(map.getLayer('fundo'))map.removeLayer('fundo');
            if(map.getSource('fundo'))map.removeSource('fundo');
            const b=base.value;source.textContent='';
            if(b!=='plain'){
              const osm=b==='osm';
              const band=b==='rgb'?'Ortos2025-RGB':'Ortos2025-IRG';
              const url=osm?'https://tile.openstreetmap.org/{z}/{x}/{y}.png':'https://geo.dgterritorio.gov.pt/wms/ortos2025?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS='+band+'&STYLES=&FORMAT=image/jpeg&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}';
              map.addSource('fundo',{type:'raster',tiles:[url],tileSize:256,maxzoom:19,bounds:[-9.60,36.85,-6.05,42.2],attribution:osm?'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>':'<a href="https://snig.dgterritorio.gov.pt/rndg/srv/api/records/96d83932-f957-40d6-a2ea-3a25751c4b2d">DGT · Ortofoto 2025</a> · <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>'});
              map.addLayer({id:'fundo',type:'raster',source:'fundo'},'municipios-poligonos');
            }
            map.setPaintProperty('municipios-poligonos','fill-opacity',b==='plain'?0.8:0.43);
          }
          map.on('error',e=>{if(e.sourceId==='fundo')source.textContent='Algumas imagens não carregaram. Os limites e indicadores continuam disponíveis.';});
          map.on('click','municipios-poligonos',e=>{const code=e.features?.[0]?.properties?.code;if(code){syncTown(code);pick(false)}});
          map.on('mouseenter','municipios-poligonos',()=>{map.getCanvas().style.cursor='pointer'});
          map.on('mouseleave','municipios-poligonos',()=>{map.getCanvas().style.cursor=''});
          town.onchange=()=>pick(true);metric.onchange=()=>{map.setPaintProperty('municipios-poligonos','fill-color',bins());legend();pick(false)};
          base.onchange=raster;whole.onclick=()=>{town.value='';pick(false);restore()};
          legend();pick(Boolean(town.value));if(base.value!=='plain')raster();
          document.getElementById('open-map').dataset.engine='maplibre';
          resolve(map);
        }catch(e){fail(e)}
      });
    });
  };
})();
