// 远旅个人服务，Node 24+，仅用内置模块。只提供声明过的资源，数据库位于站点之外。
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createServer as httpsServer} from 'node:https';
import {DatabaseSync} from 'node:sqlite';
import {createHash, randomBytes, scrypt, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync,readFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';

const env=process.env, port=Number(env.YUANLV_PORT||4178);
const tls=!!(env.YUANLV_CERT&&env.YUANLV_KEY);
const host=tls?(env.YUANLV_HOST||'127.0.0.1'):'127.0.0.1';
const proxied=!!env.YUANLV_ORIGIN&&!tls;
const origin=(tls||proxied)?new URL(env.YUANLV_ORIGIN).origin:'http://127.0.0.1:'+port;
if((tls||proxied)&&!origin.startsWith('https://'))throw Error('请输入 HTTPS 站点地址');
const root=join(import.meta.dirname,'../output');
const dir=env.YUANLV_DATA_DIR||join(env.LOCALAPPDATA||homedir(),'Yuanlv','private');
mkdirSync(dir,{recursive:true,mode:0o700});
const db=new DatabaseSync(join(dir,'journeys.sqlite'));
db.exec(`
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=3000;
 CREATE TABLE IF NOT EXISTS members(
 id TEXT PRIMARY KEY,account TEXT NOT NULL UNIQUE,salt TEXT NOT NULL,verifier BLOB NOT NULL,
 revision INTEGER DEFAULT 0,book TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(
 token TEXT PRIMARY KEY,member TEXT REFERENCES members(id) ON DELETE CASCADE,expires INTEGER);
 CREATE TABLE IF NOT EXISTS history(
 member TEXT REFERENCES members(id) ON DELETE CASCADE,revision INTEGER,stamp INTEGER,book TEXT,
 PRIMARY KEY(member,revision));
`);
const random=()=>randomBytes(32).toString('hex');
const digest=s=>createHash('sha256').update(s).digest('hex');
const derive=(pw,salt)=>promisify(scrypt)(pw,salt,64,{N:131072,r:8,p:1,maxmem:192*1024**2});
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const max=24*1024**2,life=7*24*3600;
let attempts=[],busy=0;
async function body(req){
 if(req.headers.origin!==origin||req.headers['content-type']!=='application/json')fail(403,'仅接受本站请求');
 let n=0;const chunks=[];
 for await(const part of req){n+=part.length;if(n>max)fail(413,'本册超过 24 MB，请导出备份后精简票根');chunks.push(part)}
 try{const obj=JSON.parse(Buffer.concat(chunks));if(obj&&typeof obj==='object')return obj}catch{}
 fail(400,'请检查数据格式');
}
const image=v=>!v||typeof v==='string'&&/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/=]+$/.test(v);
function validate({profile,state,tickets}){
 if(!profile||typeof profile.nickname!=='string'||!profile.nickname.trim()||profile.nickname.length>60||!image(profile.avatar)||
 !state||!['trips','checkins','custom','bucket_list'].every(k=>Array.isArray(state[k]))||
 !Array.isArray(tickets)||tickets.length>80||tickets.some(t=>!t||!image(t.photoSmall)||!image(t.thumb))||
 state.checkins.some(c=>!c||typeof c.id!=='string'||typeof c.city_id!=='string'||typeof(c.note??'')!=='string')||
 new Set(state.checkins.map(c=>c.id)).size!==state.checkins.length)fail(400,'行迹、资料或票根格式有误');
}
// 乐观并发控制，旧标签页不可直接覆盖新版本。保留最近五次快照。
function commit(member,book,revision){
 db.exec('BEGIN IMMEDIATE');
 try{
  const prev=db.prepare('SELECT revision, book FROM members WHERE id=?').get(member);
  if(prev.revision!==revision)fail(409,'其他页面已更新，请先导出本页副本再刷新');
  db.prepare('INSERT INTO history VALUES(?,?,?,?)').run(member,revision,Date.now(),prev.book);
  db.prepare('DELETE FROM history WHERE member=? AND revision<=?').run(member,revision-5);
  db.prepare('UPDATE members SET book=?,revision=revision+1 WHERE id=?').run(book,member);
  db.exec('COMMIT');return revision+1;
 }catch(e){db.exec('ROLLBACK');throw e}
}
async function handle(req,res){
 const path=req.url.split('?')[0],get=req.method==='GET';
 res.setHeader('Cache-Control','no-store');
 res.setHeader('X-Content-Type-Options','nosniff');
 res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Permissions-Policy','geolocation=(self), camera=(), microphone=()');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
 function send(type,data,status=200){res.writeHead(status,{'Content-Type':type});res.end(data)}
 const json=v=>send('application/json; charset=utf-8',JSON.stringify(v));
 try{
  if(req.headers.host!==new URL(origin).host||(proxied&&req.headers['x-forwarded-proto']!=='https'))fail(403,'请使用启动提示中的地址');
  if(get&&['/','/yuanlv.html'].includes(path)){
   const html=await readFile(join(root,'yuanlv.html'),'utf8');
   return send('text/html; charset=utf-8',html.replace('<html lang="zh-CN">','<html lang="zh-CN" data-service="local">'));
  }
  if(get&&/^\/city-views\/(?:[a-zA-Z0-9_-]+\.jpg|credits\.json)$/.test(path)){
   const bytes=await readFile(join(root,path));
   if(path.endsWith('.jpg'))res.setHeader('Cache-Control','public,max-age=604800');
   return send(path.endsWith('jpg')?'image/jpeg':'application/json',bytes);
  }
  if(get&&path==='/api/health')return json({name:'YUANLV',ready:db.prepare('SELECT 1 AS ok').get().ok===1});
  if(!path.startsWith('/api/'))fail(404,'没有此页面');
  const cookie=(req.headers.cookie||'').match(/(?:^|; *)yl_session=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
  const setCookie=(v,seconds)=>res.setHeader('Set-Cookie','yl_session='+v+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+seconds+((tls||proxied)?'; Secure':''));
  const key=digest(cookie);
  const data=get?{}:await body(req);
  if(req.method==='POST'&&['/api/register','/api/login'].includes(path)){
   attempts=attempts.filter(t=>Date.now()-t<60000);
   if(attempts.length>=12||busy>=2)fail(429,'操作频繁，请稍后重试');
   attempts.push(Date.now());
   const account=String(data.account||'').trim().toLowerCase(),password=data.password;
   if(account.length>180||!/^([^\s@]+@[^\s@]+\.[^\s@]+|\+?\d{7,18})$/.test(account)||typeof password!=='string'||password.length<10||password.length>256)fail(400,'请输入邮箱或手机号，密码需 10 至 256 位');
   const signUp=path==='/api/register';
   let user=db.prepare('SELECT id,salt,verifier FROM members WHERE account=?').get(account);
   const salt=signUp?random():user?.salt||random();
   busy++;let secret;
   try{secret=await derive(password,salt)}finally{busy--}
   if(signUp){
    const name=String(data.nickname||'').trim();
    if(!name||name.length>60)fail(400,'请填写昵称，最长 60 字');
    const id=random();
    const saved=db.prepare('INSERT OR IGNORE INTO members(id,account,salt,verifier,book) VALUES(?,?,?,?,?)').run(id,account,salt,secret,JSON.stringify({profile:{nickname:name},state:null,tickets:[]}));
    if(!saved.changes)fail(409,'无法注册，请检查账号或尝试登录');
    user={id};
   }else if(!user||!timingSafeEqual(secret,user.verifier))fail(401,'账号或密码有误');
   const fresh=random();
   db.prepare('DELETE FROM sessions WHERE token=? OR expires<=?').run(key,Date.now());
   db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(fresh),user.id,Date.now()+life*1000);
   setCookie(fresh,life);return json({ok:true});
  }
  if(path==='/api/logout'&&req.method==='POST'){
   db.prepare('DELETE FROM sessions WHERE token=?').run(key);setCookie('',0);return json({ok:true});
  }
  const id=db.prepare('SELECT member FROM sessions WHERE token=? AND expires>?').get(key,Date.now())?.member;
  if(get&&path==='/api/book'){
   if(!id)return json({guest:true});
   const row=db.prepare('SELECT book,revision FROM members WHERE id=?').get(id);
   return json({id,revision:row.revision,book:JSON.parse(row.book)});
  }
  if(!id)fail(401,'登录过期，请导出本页副本后重新登录');
  if(get&&path==='/api/previous'){
   const prev=db.prepare('SELECT book FROM history WHERE member=? ORDER BY revision DESC LIMIT 1').get(id);
   if(!prev)fail(404,'暂无上一版');return json(JSON.parse(prev.book));
  }
  if(req.method==='PUT'&&path==='/api/book'){
   if(data.id!==id)fail(409,'账号已切换，请先导出本页副本');
   if(!data.book)fail(400,'缺少行迹');
   validate(data.book);
   const {profile,state,tickets}=data.book;
   return json({revision:commit(id,JSON.stringify({profile,state,tickets}),data.revision)});
  }
  fail(404,'接口不存在');
 }catch(e){const status=e.status||(e.code==='ENOENT'?404:500);send('application/json; charset=utf-8',JSON.stringify({error:e.status?e.message:'服务暂不可用'}),status)}
}
const server=tls?httpsServer({key:readFileSync(env.YUANLV_KEY),cert:readFileSync(env.YUANLV_CERT)},handle):createServer(handle);
server.listen(port,host,()=>{
 console.log('YUANLV  '+origin+'  ·  Ctrl+C 停止服务');
 if(!tls&&process.platform==='win32'&&process.argv.includes('--open')){
  spawn('explorer.exe',[origin+'/'],{windowsHide:true,stdio:'ignore'}).unref();
 }
});


