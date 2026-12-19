// 将已下载、可追溯的城市图目录嵌入单页，不重新生成页面的其他部分。
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
const root=join(import.meta.dirname,'../output'),file=join(root,'yuanlv.html');
const data=JSON.parse(readFileSync(join(root,'city-views','credits.json'),'utf8'));
for(const [id,v] of Object.entries(data)){
 if(!/^(?:tc|pf|sup)\d+$/.test(id)||!v.author||!v.source.startsWith('https://commons.wikimedia.org/wiki/File:')||!v.licenseUrl.startsWith('https://creativecommons.org/')||!existsSync(join(root,'city-views',id+'.jpg')))throw Error('请检查图片来源 '+id);
}
const src=readFileSync(file,'utf8');
const start='/* CITY_CREDITS */',end='/* END_CREDITS */',a=src.indexOf(start),b=src.indexOf(end);
if(a<0||b<a)throw Error('找不到城市影集');
writeFileSync(file,src.slice(0,a+start.length)+JSON.stringify(data).replaceAll('<','\\u003c')+src.slice(b));
console.log('已嵌入 '+Object.keys(data).length+' 份城市图片署名。');
