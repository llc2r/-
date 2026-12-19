// 只读检查。坐标来自原城市库，不开启定位，也不写入用户打卡或账户。
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const out=join(import.meta.dirname,'../output');
const html=readFileSync(join(out,'yuanlv.html'),'utf8');
function extract(start,end){
 const i=html.indexOf(start),j=html.indexOf(end,i);
 assert(i>=0&&j>i);return html.slice(i,j);
}
const D=JSON.parse(readFileSync(join(import.meta.dirname,'../data/cities.json'),'utf8'));
const G=JSON.parse(readFileSync(join(import.meta.dirname,'../data/china_provinces.geojson'),'utf8'));
const geom=extract('function distanceKm','function arrivalStatus');
const check=Function('D','G',geom+';return closestCity')({cities:D},G);
let matches=0,uncertain=0;
for(const c of D){
 const coords={latitude:c.lat,longitude:c.lon,accuracy:10};
 const result=check(coords);
 if(result.city?.id===c.id)matches++;else uncertain++;
 assert(!check({...coords,accuracy:1000}).city);
}
assert.equal(D.length,472);
const catalog=JSON.parse(extract('/* CITY_CREDITS */','/* END_CREDITS */').split('*/')[1]);
for(const [id,x] of Object.entries(catalog)){
 assert(D.some(c=>c.id===id&&c.name===x.city));
 assert(x.author&&x.source.startsWith('https://commons.wikimedia.org/wiki/File:')&&x.licenseUrl.startsWith('https://creativecommons.org/'));
 const file=join(out,'city-views',id+'.jpg');assert(existsSync(file));
 const jpg=readFileSync(file);assert.equal(jpg.readUInt16BE(0),65496);assert(jpg.includes(Buffer.from([255,217])));
}
// 只检查驻留判定发出的回调，不触发存储函数。
const control=extract('function cancelArrival','function pauseArrival')+extract('function geoError','function geoAskNow');
const run=Function('D','G','coords',geom+control+`
let time=0,arrivalRun=0,arrivalTimer=0,arrivalSample=null,nearCity=null,count=0,task;
const Date={now:()=>time},settings={geoAllow:true,autoLight:true},state={checkins:[]},document={hidden:false},window={isSecureContext:true};
const navigator={geolocation:{getCurrentPosition:fn=>fn({coords,timestamp:time})}},geoOptions={};
const setTimeout=fn=>{task=fn},clearTimeout=()=>{},arrivalStatus=()=>{},acceptArrival=()=>count++;
locate();
for(const t of [20000,40000,60000]){
 time=t;if(count)throw Error('过早触发');task();
}
return count;
`);
const origin=D.find(c=>c.name==='成都市');
const coords={latitude:origin.lat,longitude:origin.lon,accuracy:30,speed:0};
assert.equal(run({cities:D},G,coords),1);
assert.equal(run({cities:D},G,{...coords,speed:15}),0);
assert.equal(run({cities:D},G,{...coords,accuracy:800}),0);
console.log({matches,uncertain,licensedPhotos:Object.keys(catalog).length,arrivalChecks:'ok'});
