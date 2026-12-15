// Offline only. Regenerate with node scripts/cafe-world-map.mjs /path/to/ne_110m_admin_0_countries.geojson
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson
// Public domain: https://www.naturalearthdata.com/about/terms-of-use/
// Regions are navigation targets, not a source of store locations.
import {readFileSync,writeFileSync} from 'node:fs';
const source=JSON.parse(readFileSync(process.argv[2],'utf8'));
const shapes={};
function group({ADM0_A3:iso,CONTINENT:continent}) {
  if(['USA','CAN','GRL','BMU'].includes(iso)) return 'north_america';
  if(['ARE','BHR','IRQ','IRN','ISR','JOR','KWT','LBN','OMN','PSE','QAT','SAU','SYR','TUR','YEM'].includes(iso)) return 'middle_east';
  if(iso==='RUS') return 'asia';
  return {Europe:'europe',Asia:'asia',Africa:'africa',Oceania:'oceania',
    'North America':'latin_america_caribbean','South America':'latin_america_caribbean'}[continent];
}
for(const {geometry,properties} of source.features) {
  const name=group(properties);
  if(!name) continue;
  const polygons=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;
  for(const [ring] of polygons) {
    // Compress higher latitudes and remove subpixel coastal turns at sidebar scale.
    const line=[];
    for(const [lon,lat] of ring){
      const x=Math.round(540+2.93*lon*(1-.17*(lat/90)**2));
      const y=Math.round(403-4*lat);
      const prev=line.at(-1);
      if(!prev||Math.hypot(prev[0]-x,prev[1]-y)>3) line.push([x,y]);
    }
    if(line.length>2) shapes[name]=(shapes[name]||'')+'M'+line.join(' ')+'Z';
  }
}
writeFileSync(new URL('../server/cafe-world.json',import.meta.url),JSON.stringify(shapes)+'\n');
