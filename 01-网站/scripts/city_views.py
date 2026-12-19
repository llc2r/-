"""下载公开城市词条首图和授权元数据，保留原始缩略图。无需用户位置或行程。"""
from pathlib import Path
import requests,threading,concurrent.futures,time,json,html,re,tempfile,sys,math
from urllib.parse import quote
root=Path(__file__).resolve().parents[1]
out=root/'output'/'city-views'
cache=Path(tempfile.gettempdir())/'yuanlv-public-catalog'
out.mkdir(exist_ok=True);cache.mkdir(exist_ok=True)
cities=json.loads((root/'data'/'cities.json').read_text('utf8'))
local=threading.local()
def get(url,params=None):
 if not hasattr(local,'s'):
  local.s=requests.Session()
  local.s.headers.update({'User-Agent':'YuanlvTravelAlbum/1.0 (local project, educational photo credits)'})
 for i in range(2):
  time.sleep(.42)
  r=local.s.get(url,params=params,timeout=9)
  if r.status_code not in (429,503):break
  time.sleep(max(8,int(r.headers.get('Retry-After','10'))))
 r.raise_for_status()
 return r
def save(f,data):
 f.write_text(json.dumps(data,ensure_ascii=False,indent=1),'utf8')
def discover(rows):
 result=[]
 try:
  data=get('https://zh.wikipedia.org/w/api.php',dict(action='query',format='json',prop='pageimages|coordinates',piprop='name',pilimit=30,colimit=30,redirects=1,titles='|'.join(c['name'] for c in rows))).json()['query']
  pages={j['title']:j for j in data['pages'].values()}
  aliases={j['from']:j['to'] for j in data.get('redirects',[])}
  for c in rows:
   name=c['name']
   j=pages.get(aliases.get(name,name),{})
   pos=j.get('coordinates',[c])[0]
   if math.hypot(pos['lat']-c['lat'],pos['lon']-c['lon'])>1.8:continue
   file=j.get('pageimage','')
   if not file.lower().endswith(('.jpg','.jpeg')) or re.search(r'(?i)locator|map of|flag of|位置图|位置圖|logo|emblem|location|拼图|collage|montage|satellite',file):continue
   entry=dict(id=c['id'],city=name,file=file,lat=pos['lat'],lon=pos['lon'],page='https://zh.wikipedia.org/wiki/'+quote(j['title']))
   save(cache/(c['id']+'.json'),entry)
   result.append(entry)
 except Exception as e:print('batch skipped',str(e)[:80],flush=True)
 return result

def clean(v):
 return ' '.join(html.unescape(re.sub('<[^>]*>',' ',v)).split())
def credits(batch):
 try:
  j=get('https://commons.wikimedia.org/w/api.php',dict(action='query',format='json',prop='imageinfo',iiprop='url|extmetadata',iiextmetadatafilter='Artist|LicenseShortName|LicenseUrl|Attribution|Restrictions|Credit',iiurlwidth=800,titles='|'.join('File:'+x['file'] for x in batch))).json()
  pages={p['title'].replace(' ','_'):p for p in j['query']['pages'].values()}
  for x in batch:
   info=pages.get('File:'+x['file'].replace(' ','_'),{}).get('imageinfo',[{}])[0]
   meta=info.get('extmetadata',{})
   field=lambda k:clean(meta.get(k,{}).get('value',''))
   lic=field('LicenseShortName');author=field('Attribution') or field('Artist')
   if not re.fullmatch(r'CC (BY|BY-SA) [1-4]\.0|CC BY(-SA)? 2.5|CC0|Public domain',lic) or not author or len(author)>220 or field('Restrictions'):continue
   uri=field('LicenseUrl').replace('http:','https:')
   if lic=='Public domain':uri='https://creativecommons.org/publicdomain/mark/1.0/'
   if not uri.startswith('https://creativecommons.org/'):continue
   url=info['thumburl'].split('?')[0]
   if not url.startswith(('https://upload.wikimedia.org/wikipedia/commons/','https://thumb.wikimedia.org/wikipedia/commons/')):continue
   x.update(license=lic,licenseUrl=uri,author=author,url=url,source='https://commons.wikimedia.org/wiki/File:'+quote(x['file']))
   save(cache/(x['id']+'-credit.json'),x)
 except Exception as exc:
  print('metadata',str(exc)[:100],flush=True)
  if len(batch)>1:
   n=len(batch)//2;credits(batch[:n]);credits(batch[n:])
def download(x):
 f=out/(x['id']+'.jpg')
 if not f.exists():
  try:
   r=get(x['url'].replace('https://upload.wikimedia.org/wikipedia/commons/thumb/','https://thumb.wikimedia.org/wikipedia/commons/thumb/'))
   if r.content.startswith(b'\xff\xd8\xff') and len(r.content)<1500000:f.write_bytes(r.content)
  except Exception as e: print('photo',x['city'],str(e)[:50],flush=True)
def index():
 # 保留其他电脑打包时的署名，不依赖某一台电脑的临时目录。
 manifest=out/'credits.json'
 data=json.loads(manifest.read_text('utf8')) if manifest.exists() else {}
 data={k:v for k,v in data.items() if (out/(k+'.jpg')).exists()}
 for f in sorted(cache.glob('*-credit.json')):
  x=json.loads(f.read_text('utf8'))
  if (out/(x['id']+'.jpg')).exists() and x['id'] not in data:data[x['id']]=x
 save(out/'credits.json',data);print('photos',len(data),flush=True)
# 对未得到开放照片的城市查询同一词条的英语版本，不用模糊搜索。
def supplement():
 rows=[c for c in cities if not (cache/(c['id']+'-credit.json')).exists()]
 for i in range(0,len(rows),18):
  chunk=rows[i:i+18]
  try:
   data=get('https://zh.wikipedia.org/w/api.php',dict(action='query',format='json',prop='langlinks',lllang='en',lllimit=40,redirects=1,titles='|'.join(c['name'] for c in chunk))).json()['query']
   names={p['title']:p['langlinks'][0]['*'] for p in data['pages'].values() if p.get('langlinks')}
   alias={r['from']:r['to'] for r in data.get('redirects',[])}
   matched={names[alias.get(c['name'],c['name'])]:c for c in chunk if alias.get(c['name'],c['name']) in names}
   if not matched:continue
   js=get('https://en.wikipedia.org/w/api.php',dict(action='query',format='json',prop='pageimages|coordinates',piprop='name',pilimit=30,colimit=30,titles='|'.join(matched))).json()['query']
   batch=[]
   for page in js['pages'].values():
    c=matched.get(page['title'])
    if not c:continue
    file=page.get('pageimage','')
    coord=page.get('coordinates',[c])[0]
    if math.hypot(c['lat']-coord['lat'],c['lon']-coord['lon'])>1.5:continue
    if not file.lower().endswith(('.jpg','.jpeg')) or re.search(r'(?i)map|flag|logo|seal|emblem|location|collage|montage|satellite',file):continue
    batch.append(dict(id=c['id'],city=c['name'],file=file,lat=coord['lat'],lon=coord['lon'],page='https://en.wikipedia.org/wiki/'+quote(page['title'])))
   if batch:credits(batch)
   for e in batch:
    if 'url' in e:download(e);print(e['city'],e['file'],flush=True)
  except Exception as e:print(str(e)[:80],flush=True)
 index()


if __name__=='__main__':
 if 'supplement' in sys.argv:supplement();sys.exit()
 if 'index' in sys.argv:index();sys.exit()
 existing=out/'credits.json'
 if existing.exists():
  for key,value in json.loads(existing.read_text('utf8')).items():
   if re.fullmatch(r'(tc|pf|sup)\d+',key) and (out/(key+'.jpg')).exists():save(cache/(key+'-credit.json'),value)
 priority={p['city_id'] for p in json.loads((root/'data'/'editor_picks.json').read_text('utf8'))}
 cities.sort(key=lambda c:(c['id'] not in priority,c['id'][:2]!='su'))
 with concurrent.futures.ThreadPoolExecutor(2) as pictures:
  for i in range(0,len(cities),16):
   group=cities[i:i+16]
   entries=[cache/(e['id']+'-credit.json') for e in group]
   batch=discover([c for c,f in zip(group,entries) if not f.exists()]) if not all(f.exists() for f in entries) else []
   if batch:credits(batch)
   for f in entries:
    if f.exists():pictures.submit(download,json.loads(f.read_text('utf8')))
   print('processed',i+len(group),flush=True);index()
 index()

