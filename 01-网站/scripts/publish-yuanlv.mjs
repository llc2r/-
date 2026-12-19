// 仅上传发布清单，使用本机 OpenSSH 交互式认证。程序从不读取账户口令。
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {readFileSync,existsSync,unlinkSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
const root=join(import.meta.dirname,'..'),server='root@118.178.237.207';
const nonce=randomUUID(),archive=join(tmpdir(),'yuanlv-'+nonce+'.tgz');
const stage='/root/yuanlv-stage-'+nonce;
const run=(cmd,args)=>execFileSync(cmd,args,{cwd:root,stdio:'inherit'});
const opts=['-o','StrictHostKeyChecking=yes','-o','ConnectTimeout=12'];
if(process.env.YUANLV_BATCH==='1')opts.push('-o','BatchMode=yes');
try{
 run(process.execPath,['scripts/check_yuanlv.mjs']);
 run('tar',['-czf',archive,'output/yuanlv.html','output/city-views','scripts/check_yuanlv.mjs','scripts/yuanlv-server.mjs','scripts/install-yuanlv.sh','data/cities.json','data/china_provinces.geojson']);
 const hash=createHash('sha256').update(readFileSync(archive)).digest('hex');
 console.log('SHA256',hash);
 if(!process.argv.includes('--check')){
  run('scp',[...opts,archive,server+':'+stage+'.tgz']);
  const cmd='set -e; umask 022; mkdir -m 700 '+stage+'; cd '+stage+
   "; echo '"+hash+"  "+stage+".tgz' | sha256sum -c -; tar -xzf "+stage+
   '.tgz; bash scripts/install-yuanlv.sh; unlink '+stage+'.tgz';
  run('ssh',[...opts,server,cmd]);
  const res=await fetch('https://118.178.237.207/api/health',{signal:AbortSignal.timeout(15000)});
  const health=await res.json();
  if(!res.ok||health.name!=='YUANLV'||!health.ready)throw Error('公网健康检查失败');
  console.log('远旅公网 HTTPS 检查通过 https://118.178.237.207/');
 }
}finally{if(existsSync(archive))unlinkSync(archive)}

