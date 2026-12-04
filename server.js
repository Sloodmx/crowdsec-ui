const http=require('http'),fs=require('fs'),path=require('path');
const {LAPI_URL='http://crowdsec:8080',MACHINE_ID,MACHINE_PASSWORD,PORT=3000,AUTH_USER,AUTH_PASS}=process.env;
let token=null,exp=0;
async function login(){
  const r=await fetch(LAPI_URL+'/v1/watchers/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({machine_id:MACHINE_ID,password:MACHINE_PASSWORD,scenarios:[]})});
  if(!r.ok)throw new Error('Login LAPI refusé ('+r.status+')');
  const j=await r.json();token=j.token;exp=Date.parse(j.expire)-60000;
}
async function lapi(p,method='GET',body){
  for(let i=0;i<2;i++){
    if(!token||Date.now()>exp)await login();
    const r=await fetch(LAPI_URL+p,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    if(r.status===401){token=null;continue}
    const t=await r.text();
    if(!r.ok)throw new Error('LAPI '+r.status+': '+t);
    try{return JSON.parse(t)}catch{return null}
  }
  throw new Error('Auth LAPI échouée');
}
let cache={};
async function getData(h){
  const c=cache[h];if(c&&Date.now()-c.t<15000)return c.v;
  const [a,d]=await Promise.all([lapi(`/v1/alerts?since=${h}h&scope=Ip&limit=5000`),lapi('/v1/alerts?has_active_decision=true&scope=Ip&limit=5000')]);
  const alerts=(a||[]).filter(x=>!isCapi(x)).map(x=>({m:x.machine_id,msg:x.message,sim:x.simulated,org:(x.decisions||[])[0]?.origin,id:x.id,at:x.created_at||x.start_at,scenario:x.scenario,n:x.events_count,ip:x.source?.ip||x.source?.value,cn:x.source?.cn,as:x.source?.as_name,lat:x.source?.latitude,lon:x.source?.longitude,dec:(x.decisions||[]).length}));
  const decisions=[];
  for(const x of (d||[]).filter(y=>!isCapi(y)))for(const k of x.decisions||[]){
    if(k.simulated||String(k.duration).startsWith('-'))continue;
    decisions.push({id:k.id,value:k.value,type:k.type,scenario:k.scenario,origin:k.origin,duration:k.duration,cn:x.source?.cn,as:x.source?.as_name,lat:x.source?.latitude,lon:x.source?.longitude});
  }
  const v={alerts,decisions};cache[h]={t:Date.now(),v};return v;
}
const net=require('net'),dns=require('dns').promises;const IP={test:v=>{const[a,m]=String(v).split('/');return net.isIP(a)>0&&(m===undefined||/^\d{1,3}$/.test(m))}},DUR=/^\d+[smhd]$/;
async function ban({ip,duration='24h',reason='ban manuel (web-ui)',type='ban'}){
  if(!IP.test(ip||'')||!DUR.test(duration))throw new Error('IP ou durée invalide');
  const now=new Date().toISOString();
  await lapi('/v1/alerts','POST',[{scenario:'manual ban: '+String(reason).slice(0,120),scenario_hash:'',scenario_version:'',message:'ban manuel via web-ui',events_count:1,start_at:now,stop_at:now,capacity:0,leakspeed:'0',simulated:false,events:[],source:{scope:ip.includes('/')?'Range':'Ip',value:ip},decisions:[{duration,origin:'cscli',scenario:'manual ban: '+String(reason).slice(0,120),scope:ip.includes('/')?'Range':'Ip',type:['ban','captcha','throttle'].includes(type)?type:'ban',value:ip}]}]);
  cache={};
}
const send=(res,c,o)=>{res.writeHead(c,{'Content-Type':'application/json'});res.end(JSON.stringify(o))};
const readBody=req=>new Promise(r=>{let b='';req.on('data',d=>b+=d);req.on('end',()=>{try{r(JSON.parse(b||'{}'))}catch{r({})}})});

const {CROWDSEC_CONTAINER='crowdsec',DOCKER_SOCKET='/var/run/docker.sock',METRICS_URLS='',DDNS_INTERVAL=300,DATA_DIR='/data'}=process.env;
const NAME=/^\w[\w.-]{0,63}$/,DOM=/^(?=.{1,253}$)([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;
function dk(method,p,body){return new Promise((ok,ko)=>{const d=body?JSON.stringify(body):null;const r=http.request({socketPath:DOCKER_SOCKET,path:p,method,headers:{'Content-Type':'application/json',...(d?{'Content-Length':Buffer.byteLength(d)}:{})}},res=>{let b=Buffer.alloc(0);res.on('data',c=>b=Buffer.concat([b,c]));res.on('end',()=>ok({code:res.statusCode,body:b}))});r.on('error',ko);if(d)r.write(d);r.end()})}
async function cscli(args){
  const c=await dk('POST',`/containers/${CROWDSEC_CONTAINER}/exec`,{AttachStdout:true,AttachStderr:true,Tty:true,Cmd:['cscli',...args]});
  if(c.code!==201)throw new Error('Docker exec: '+c.body);
  const id=JSON.parse(c.body).Id;
  const s=await dk('POST',`/exec/${id}/start`,{Detach:false,Tty:true});
  const i=JSON.parse((await dk('GET',`/exec/${id}/json`)).body);
  const out=s.body.toString();
  if(i.ExitCode!==0)throw new Error(out.trim()||'cscli code '+i.ExitCode);
  return out;
}
const DF=path.join(DATA_DIR,'ddns.json');let DDNS=[];try{DDNS=JSON.parse(fs.readFileSync(DF))}catch{}
const saveD=()=>{try{fs.mkdirSync(DATA_DIR,{recursive:true});fs.writeFileSync(DF,JSON.stringify(DDNS,null,1))}catch(e){console.error(e.message)}};
async function ensureList(name){const l=await lapi('/v1/allowlists');if(!(l||[]).some(x=>x.name===name))await cscli(['allowlists','create',name,'-d','Géré par crowdsec-ui'])}
async function syncDdns(e){
  const ips=[...new Set([...(await dns.resolve4(e.domain).catch(()=>[])),...(await dns.resolve6(e.domain).catch(()=>[]))])];
  e.checked=Date.now();
  if(!ips.length){e.error='Résolution DNS échouée';return}
  e.error=null;const old=e.ips||[],add=ips.filter(i=>!old.includes(i)),rm=old.filter(i=>!ips.includes(i));
  if(add.length){await ensureList(e.list);await cscli(['allowlists','add',e.list,...add,'-d','ddns:'+e.domain]);for(const i of add)await lapi('/v1/decisions?ip='+encodeURIComponent(i),'DELETE').catch(()=>{})}
  if(rm.length)await cscli(['allowlists','remove',e.list,...rm]);
  e.ips=ips;if(add.length||rm.length)e.changed=Date.now();
}
async function syncAll(){for(const e of DDNS){try{await syncDdns(e)}catch(x){e.error=x.message}}saveD()}
setInterval(syncAll,DDNS_INTERVAL*1000);setTimeout(syncAll,5000);
async function getAL(){
  let l=await lapi('/v1/allowlists?with_content=true')||[];
  l=await Promise.all(l.map(async x=>{let it=x.items||x.Items;if(!it){const d=await lapi('/v1/allowlists/'+encodeURIComponent(x.name)+'?with_content=true').catch(()=>null);it=d?.items||[]}return{name:x.name,description:x.description,items:it.map(i=>({value:i.value,description:i.description,expiration:i.expiration,created_at:i.created_at}))}}));
  return{lists:l,ddns:DDNS,docker:fs.existsSync(DOCKER_SOCKET)};
}
async function alAdd({list,value,description,expiration}){
  if(!NAME.test(list||''))throw new Error('Liste invalide');
  value=String(value||'').trim();
  if(expiration&&!DUR.test(expiration))throw new Error('Expiration invalide (ex: 7d)');
  await ensureList(list);
  if(IP.test(value)){
    const a=['allowlists','add',list,value];if(description)a.push('-d',String(description).slice(0,120));if(expiration)a.push('-e',expiration);
    await cscli(a);await lapi('/v1/decisions?'+(value.includes('/')?'range=':'ip=')+encodeURIComponent(value),'DELETE').catch(()=>{});
  }else if(DOM.test(value)){
    value=value.toLowerCase();
    if(!DDNS.some(e=>e.list===list&&e.domain===value)){const e={list,domain:value,ips:[]};DDNS.push(e);await syncDdns(e);saveD()}
  }else throw new Error('Valeur invalide : IP, CIDR ou nom de domaine attendu');
  return{ok:1};
}
function parseProm(t){const out=[];for(const l of t.split('\n')){if(!l||l[0]==='#')continue;const m=l.match(/^(cs_\w+)(?:\{(.*)\})?\s+(\S+)/);if(!m||m[1].endsWith('_bucket'))continue;const lb={};if(m[2])for(const k of m[2].matchAll(/(\w+)="((?:[^"\\]|\\.)*)"/g))lb[k[1]]=k[2];out.push({n:m[1],l:lb,v:+m[3]})}return out}
async function getMetrics(){
  const src=METRICS_URLS.split(';').map(s=>s.trim()).filter(Boolean).map(s=>{const i=s.indexOf('=');return{name:s.slice(0,i),url:s.slice(i+1)}});
  return{sources:await Promise.all(src.map(async s=>{try{const r=await fetch(s.url,{signal:AbortSignal.timeout(5000)});if(!r.ok)throw new Error('HTTP '+r.status);return{name:s.name,samples:parseProm(await r.text())}}catch(e){return{name:s.name,error:e.message}}}))};
}

const RO=process.env.READ_ONLY==='true',AUDIT_FILE=process.env.AUDIT_FILE,STATS_DAYS=+process.env.STATS_DAYS||90;
const audit=(a,d)=>{const l=JSON.stringify({t:new Date().toISOString(),a,...d});console.log('AUDIT '+l);if(AUDIT_FILE)fs.appendFile(AUDIT_FILE,l+'\n',()=>{})};
const isCapi=x=>/^(update : |external\/blocklist-import)/.test(x.scenario||'')||x.source?.value==='0.0.0.0/0'||['CAPI','lists'].includes((x.decisions||[])[0]?.origin);
const SET=path.join(DATA_DIR,'settings.json'),NF=path.join(DATA_DIR,'notif.json'),ST=path.join(DATA_DIR,'stats.json');
const jl=(f,d)=>{try{return JSON.parse(fs.readFileSync(f))}catch{return d}},js=(f,v)=>{try{fs.mkdirSync(DATA_DIR,{recursive:true});fs.writeFileSync(f,JSON.stringify(v))}catch(e){console.error(e.message)}};
let settings=jl(SET,{filters:[]}),notif=jl(NF,{channels:[],rules:[],log:[]}),stats=jl(ST,{days:{},lid:0});
const inc=(o,k,n=1)=>{if(k)o[k]=(o[k]||0)+n};
async function collect(){try{
  const a=(await lapi(`/v1/alerts?since=${stats.lid?48:168}h&scope=Ip&limit=5000`)||[]).filter(x=>!isCapi(x)&&x.id>stats.lid).sort((x,y)=>x.id-y.id);
  for(const x of a){const k=(x.created_at||x.start_at||'').slice(0,10);if(!k)continue;const d=stats.days[k]=stats.days[k]||{n:0,dec:0,ips:{},sc:{},cn:{},as:{},m:{}};
    d.n++;if((x.decisions||[]).length)d.dec++;inc(d.ips,x.source?.ip||x.source?.value);inc(d.sc,x.scenario);inc(d.cn,x.source?.cn);inc(d.as,x.source?.as_name);inc(d.m,x.machine_id);stats.lid=Math.max(stats.lid,x.id)}
  const lim=new Date(Date.now()-STATS_DAYS*864e5).toISOString().slice(0,10);for(const k in stats.days)if(k<lim)delete stats.days[k];
  for(const d of Object.values(stats.days)){const e=Object.entries(d.ips);if(e.length>500)d.ips=Object.fromEntries(e.sort((x,y)=>y[1]-x[1]).slice(0,500))}
  js(ST,stats)}catch(e){console.error('stats:',e.message)}}
setInterval(collect,36e5);setTimeout(collect,8000);
async function sendN(ch,title,body){
  const H={'Content-Type':'application/json'};let url=ch.url,opt;
  if(ch.type==='ntfy')opt={method:'POST',headers:{...H,...(ch.k?{Authorization:'Bearer '+ch.k}:{})},body:JSON.stringify({topic:ch.topic||ch.name,title,message:body})};
  else if(ch.type==='gotify'){url=ch.url.replace(/\/$/,'')+'/message?token='+encodeURIComponent(ch.k);opt={method:'POST',headers:H,body:JSON.stringify({title,message:body,priority:5})}}
  else opt={method:'POST',headers:H,body:JSON.stringify(ch.type==='apprise'?{title,body}:{title,message:body})};
  const r=await fetch(url,{...opt,signal:AbortSignal.timeout(10000)});if(!r.ok)throw new Error('HTTP '+r.status);
}
async function notify(r,title,body){const ch=notif.channels.find(c=>c.id===r.channel);let st='ok',er='';try{if(!ch)throw new Error('canal manquant');await sendN(ch,title,body)}catch(e){st='échec';er=e.message}notif.log.unshift({t:Date.now(),rule:r.name,title,st,er});notif.log.length=Math.min(notif.log.length,100)}
let down=null;const fireT={},TT={'new-alert':'Nouvelle alerte','ip-ban':'Nouveau ban','new-cve':'Nouveau CVE'},RT=['alert-threshold','alert-spike','new-alert','ip-ban','new-cve','lapi-availability'];
async function tick(){
  let A=null;try{A=(await getData(24)).alerts}catch{}
  const now=Date.now(),mt=(a,r)=>!r.scenario||(a.scenario||'').toLowerCase().includes(r.scenario.toLowerCase());
  for(const r of notif.rules.filter(x=>x.enabled)){try{
    if(r.type==='lapi-availability'){
      if(!A){down=down||now;if(now-down>r.threshold*1000&&!r.sent){r.sent=1;await notify(r,'LAPI inaccessible','Plus de réponse depuis '+Math.round((now-down)/1000)+' s')}}
      else{if(r.sent&&r.recovery)await notify(r,'LAPI rétabli','Le LAPI répond de nouveau');r.sent=0;down=null}
      continue}
    if(!A)continue;
    const W=(r.window||10)*6e4,cur=A.filter(a=>mt(a,r)&&now-Date.parse(a.at)<W);
    if(r.type==='alert-threshold'){if(cur.length>=r.threshold&&now-(fireT[r.id]||0)>W){fireT[r.id]=now;await notify(r,"Seuil d'alertes atteint",`${cur.length} alertes en ${r.window} min`)}}
    else if(r.type==='alert-spike'){const pv=A.filter(a=>mt(a,r)&&now-Date.parse(a.at)>=W&&now-Date.parse(a.at)<2*W);if(cur.length>=r.threshold&&cur.length>pv.length*(1+r.percent/100)&&now-(fireT[r.id]||0)>W){fireT[r.id]=now;await notify(r,"Pic d'alertes",`${cur.length} alertes (période précédente : ${pv.length})`)}}
    else{const mx=Math.max(0,...A.map(a=>a.id));if(r.lastId==null){r.lastId=mx;continue}
      let n=A.filter(a=>a.id>r.lastId&&mt(a,r));r.lastId=mx;
      if(r.type==='ip-ban')n=n.filter(a=>a.dec>0);
      if(r.type==='new-cve'){r.seen=r.seen||[];n=n.filter(a=>{const m=(a.scenario||'').match(/CVE-\d{4}-\d+/i);if(!m||r.seen.includes(m[0]))return false;r.seen.push(m[0]);return true})}
      if(n.length)await notify(r,TT[r.type],n.slice(0,10).map(a=>`${a.ip} (${a.cn||'?'}) — ${a.scenario}`).join('\n')+(n.length>10?`\n… +${n.length-10}`:''))}
  }catch(e){console.error(e.message)}}
  js(NF,notif);
}
setInterval(tick,6e4);
async function notifOp(b){
  const id=()=>Math.random().toString(36).slice(2,8);
  if(b.op==='addChannel'){if(!['ntfy','gotify','webhook','apprise'].includes(b.type)||!/^https?:\/\//.test(b.url))throw new Error('Type ou URL invalide');notif.channels.push({id:id(),name:String(b.name||b.type).slice(0,40),type:b.type,url:b.url,k:b.k||'',topic:b.type==='ntfy'?String(b.topic||'crowdsec'):undefined})}
  else if(b.op==='delChannel'){notif.channels=notif.channels.filter(c=>c.id!==b.id);notif.rules=notif.rules.filter(r=>r.channel!==b.id)}
  else if(b.op==='addRule'){if(!RT.includes(b.type)||!notif.channels.some(c=>c.id===b.channel))throw new Error('Règle invalide');notif.rules.push({id:id(),name:String(b.name||b.type).slice(0,40),type:b.type,channel:b.channel,enabled:true,window:+b.window||10,threshold:+b.threshold||10,percent:100,recovery:true,scenario:String(b.scenario||'').slice(0,80)})}
  else if(b.op==='delRule')notif.rules=notif.rules.filter(r=>r.id!==b.id);
  else if(b.op==='toggle'){const r=notif.rules.find(r=>r.id===b.id);if(r)r.enabled=!r.enabled}
  else if(b.op==='test'){const c=notif.channels.find(c=>c.id===b.id);if(!c)throw new Error('Canal introuvable');await sendN(c,'Test crowdsec-ui','Notification de test')}
  js(NF,notif);return{ok:1};
}

const LAPI_BOUNCER_KEY=process.env.LAPI_BOUNCER_KEY,BLF=path.join(DATA_DIR,'blocklists.json'),BLS=path.join(DATA_DIR,'blocklist-state.json');
const GH='https://raw.githubusercontent.com/',BD='https://lists.blocklist.de/lists/',FH=GH+'firehol/blocklist-ipsets/master/';
const FEEDS=[['IPsum',GH+'stamparm/ipsum/master/levels/3.txt','ipsum'],['Spamhaus DROP','https://www.spamhaus.org/drop/drop.txt','spamhaus',{c:';'}],
['Blocklist.de all',BD+'all.txt','blocklist_de'],['Blocklist.de SSH',BD+'ssh.txt','blocklist_de'],['Blocklist.de Apache',BD+'apache.txt','blocklist_de'],['Blocklist.de mail',BD+'mail.txt','blocklist_de'],
['Firehol level1',FH+'firehol_level1.netset','firehol_level1'],['Firehol level2',FH+'firehol_level2.netset','firehol_level2'],['Feodo Tracker','https://feodotracker.abuse.ch/downloads/ipblocklist.txt','abuse_ch'],
['Emerging Threats','https://rules.emergingthreats.net/blockrules/compromised-ips.txt','emerging_threats'],['Binary Defense','https://www.binarydefense.com/banlist.txt','binary_defense'],
['Bruteforce Blocker','https://danger.rulez.sk/projects/bruteforceblocker/blist.php','bruteforce_blocker'],['DShield','https://www.dshield.org/block.txt','dshield',{d:1}],
['CI Army','https://cinsscore.com/list/ci-badguys.txt','ci_army'],['Botvrij','https://www.botvrij.eu/data/ioclist.ip-dst.raw','botvrij'],['GreenSnow','https://blocklist.greensnow.co/greensnow.txt','greensnow'],
['StopForumSpam','https://www.stopforumspam.com/downloads/toxic_ip_cidr.txt','stopforumspam'],['Tor exit nodes','https://check.torproject.org/torbulkexitlist','tor'],
['Shodan scanners','https://gist.githubusercontent.com/jfqd/4ff7fa70950626a11832a4bc39451c1c/raw','scanners'],['AbuseIPDB',GH+'borestad/blocklist-abuseipdb/main/abuseipdb-s100-1d.ipv4','abuse_ipdb'],
['Cybercrime Tracker',FH+'cybercrime.ipset','cybercrime_tracker'],['DShield Top Attackers','https://feeds.dshield.org/top10-2.txt','dshield'],
['Data-Shield IPv4',GH+'duggytuxy/Data-Shield_IPv4_Blocklist/main/prod_data-shield_ipv4_blocklist.txt','data_shield'],
['Avastel proxy bot IPs',GH+'antoinevastel/avastel-bot-ips-lists/master/avastel-proxy-bot-ips-blocklist-8days.txt','avastel',{s:';',av:1}],
['VXVault',FH+'vxvault.ipset','vxvault'],['IPsum level4',GH+'stamparm/ipsum/master/levels/4.txt','ipsum'],['Firehol level3',FH+'firehol_level3.netset','firehol_level3'],
['Maltrail scanners',GH+'stamparm/maltrail/master/data/mass_scanner.txt','scanners'],['Sentinel','https://view.sentinel.turris.cz/greylist-data/greylist-latest.csv','sentinel',{s:','}]];
const EMB=['spamhaus','abuse_ch','emerging_threats','ipsum'],SRVOFF=['firehol_level3','vxvault','tor'],OPT=['data_shield','avastel'];
const defOn=(k,p)=>OPT.includes(k)?false:p==='embedded'?EMB.includes(k):p==='server'?!SRVOFF.includes(k):true;
let bl={enabled:false,preset:'server',duration:'24h',interval:60,max:0,batch:1000,channel:'',over:{},custom:[],last:null,next:0,...jl(BLF,{})},imp=jl(BLS,{}),blRun=false;
const slug=n=>n.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const allFeeds=()=>[...FEEDS.map(([name,url,key,o])=>({id:slug(name),name,url,key,o:o||{}})),...bl.custom.map(c=>({id:'c-'+c.id,name:c.name,url:c.url,key:'custom',custom:1,o:{c:c.c||'#',f:c.f}}))];
const feedOn=f=>f.id in bl.over?bl.over[f.id]:f.key==='custom'?true:defOn(f.key,bl.preset);
function valid(v){const[a,m]=v.split('/'),t=net.isIP(a);if(!t)return false;if(m!==undefined&&(!/^\d{1,3}$/.test(m)||+m>(t===4?32:128)||(t===4&&+m<8)))return false;
  if(t===4){const o=a.split('.').map(Number);if(o[0]===0||o[0]===10||o[0]===127||o[0]>=224||(o[0]===172&&o[1]>=16&&o[1]<=31)||(o[0]===192&&o[1]===168)||(o[0]===169&&o[1]===254)||(o[0]===100&&o[1]>=64&&o[1]<=127))return false}
  else if(/^(::1?$|fe80|fc|fd)/i.test(a))return false;return true}
function parseFeed(text,f){const o=f.o,c=o.c===undefined?'#':o.c,out=[];
  for(let l of text.split(/\r?\n/)){l=l.trim();if(!l||(c&&l.startsWith(c)))continue;if(c)l=l.split(c)[0].trim();
    const p=l.split(o.s||/\s+/);if(o.av&&!(parseFloat(p[2])>=1))continue;
    let v=(p[o.f||0]||'').trim();if(o.d&&p.length>=3&&/^\d+$/.test(p[2]))v=p[0]+'/'+p[2];
    if(valid(v))out.push(v)}return out}
const i4=a=>a.split('.').reduce((x,y)=>x*256+ +y,0);
function allowed(v,AL){const[a,m]=v.split('/');for(const e of AL){if(e===v)return true;if(net.isIPv4(a)){const[b,k]=e.split('/');if(net.isIPv4(b)){const mn=Math.min(m===undefined?32:+m,k===undefined?32:+k),sh=2**(32-mn);if(Math.floor(i4(a)/sh)===Math.floor(i4(b)/sh))return true}}}return false}
const durMs=d=>{const m=String(d).match(/^(\d+)([smhd])$/);return m?+m[1]*{s:1e3,m:6e4,h:36e5,d:864e5}[m[2]]:864e5};
async function pushBatch(ips,f){const now=new Date().toISOString(),sc='external/blocklist-import ('+f.name+')';
  await lapi('/v1/alerts','POST',[{capacity:0,decisions:ips.map(v=>({duration:bl.duration,origin:'blocklist-import',scenario:sc,scope:v.includes('/')?'Range':'Ip',type:'ban',value:v})),events:[],events_count:1,labels:null,leakspeed:'0',message:'Import '+f.name,scenario:sc,scenario_hash:'',scenario_version:'',simulated:false,source:{scope:'Range',value:'0.0.0.0/0'},start_at:now,stop_at:now}])}
async function blRunNow(dry){
  if(blRun)throw new Error('Import déjà en cours');blRun=true;const t0=Date.now(),res={at:t0,dry:!!dry,feeds:{},pushed:0,errors:0,skipped:0};
  try{
    const AL=[];try{for(const l of (await getAL()).lists)for(const i of l.items)AL.push(i.value)}catch{}
    const ex=new Set();if(LAPI_BOUNCER_KEY){try{const r=await fetch(LAPI_URL+'/v1/decisions',{headers:{'X-Api-Key':LAPI_BOUNCER_KEY},signal:AbortSignal.timeout(120000)});(await r.json()||[]).forEach(d=>ex.add(d.value))}catch(e){res.exErr=e.message}}
    const iv=bl.interval*12e4,seen=new Set(),max=bl.max||(bl.preset==='embedded'?15000:0);let total=0;
    for(const f of allFeeds().filter(feedOn)){const st=res.feeds[f.id]={n:0,new:0};try{
      const r=await fetch(f.url,{signal:AbortSignal.timeout(60000),headers:{'User-Agent':'crowdsec-ui'}});if(!r.ok)throw new Error('HTTP '+r.status);
      const vals=[...new Set(parseFeed(await r.text(),f))];st.n=vals.length;const fresh=[];
      for(const v of vals){if(seen.has(v))continue;seen.add(v);if(ex.has(v)||(imp[v]||0)>Date.now()+iv||allowed(v,AL)){res.skipped++;continue}if(max&&total>=max)break;fresh.push(v);total++}
      st.new=fresh.length;
      if(!dry)for(let i=0;i<fresh.length;i+=bl.batch){const b=fresh.slice(i,i+bl.batch);try{await pushBatch(b,f);b.forEach(v=>imp[v]=Date.now()+durMs(bl.duration));res.pushed+=b.length}catch(e){res.errors+=b.length;st.err=e.message}}
    }catch(e){st.err=e.message}}
    for(const k in imp)if(imp[k]<Date.now())delete imp[k];
    res.dur=Date.now()-t0;bl.last=res;if(!dry){bl.next=Date.now()+bl.interval*6e4;js(BLS,imp)}js(BLF,bl);cache={};
    if(bl.channel&&!dry)await notify({channel:bl.channel,name:'Blocklists'},'Import blocklists',`${res.pushed} IPs envoyées, ${res.skipped} ignorées, ${res.errors} erreurs (${Math.round(res.dur/1000)} s)`).then(()=>js(NF,notif));
  }finally{blRun=false}
}
setInterval(()=>{if(bl.enabled&&!blRun&&Date.now()>=bl.next)blRunNow().catch(e=>console.error('blocklists:',e.message))},3e4);
async function blOp(b){
  if(b.op==='cfg'){if(!['embedded','server','max'].includes(b.preset)||!/^\d+[smhd]$/.test(b.duration))throw new Error('Preset ou durée invalide');
    if(b.preset!==bl.preset)bl.over={};Object.assign(bl,{enabled:!!b.enabled,preset:b.preset,duration:b.duration,interval:Math.min(Math.max(+b.interval||60,5),1440),max:Math.max(+b.max||0,0),channel:b.channel||''});if(bl.enabled&&!bl.next)bl.next=1}
  else if(b.op==='toggle')bl.over[b.id]=!!b.on;
  else if(b.op==='addCustom'){if(!/^https?:\/\//.test(b.url||''))throw new Error('URL invalide');bl.custom.push({id:Math.random().toString(36).slice(2,7),name:String(b.name||'Flux perso').slice(0,40),url:b.url,c:b.c===undefined||b.c===''?'#':b.c,f:+b.f||0})}
  else if(b.op==='delCustom'){bl.custom=bl.custom.filter(c=>'c-'+c.id!==b.id);delete bl.over[b.id]}
  else if(b.op==='run'){blRunNow(b.dry).catch(e=>console.error('blocklists:',e.message));await new Promise(r=>setTimeout(r,200))}
  else if(b.op==='purge'){await lapi('/v1/decisions?origin=blocklist-import','DELETE');imp={};js(BLS,imp);cache={}}
  js(BLF,bl);return{ok:1};
}
http.createServer(async(req,res)=>{
  try{
    let ro=RO;
    if(AUTH_USER){const a=Buffer.from((req.headers.authorization||'').slice(6),'base64').toString();
      if(a===AUTH_USER+':'+AUTH_PASS){}else if(process.env.READONLY_USER&&a===process.env.READONLY_USER+':'+process.env.READONLY_PASS)ro=true;else{res.writeHead(401,{'WWW-Authenticate':'Basic realm="crowdsec-ui"'});return res.end()}}
    if(ro&&req.method!=='GET')return send(res,403,{error:'Mode lecture seule'});
    const u=new URL(req.url,'http://x');
    if(req.method!=='GET')audit(req.method+' '+u.pathname,{q:u.search});
    if(u.pathname==='/api/data'){const h=Math.min(Math.max(+u.searchParams.get('hours')||48,1),720);return send(res,200,await getData(h))}
    if(u.pathname==='/api/ban'&&req.method==='POST'){await ban(await readBody(req));return send(res,200,{ok:1})}
    if(u.pathname==='/api/unban'&&req.method==='DELETE'){const ip=u.searchParams.get('ip');if(!IP.test(ip||''))throw new Error('IP invalide');await lapi('/v1/decisions?ip='+encodeURIComponent(ip),'DELETE');cache={};return send(res,200,{ok:1})}
    const m=u.pathname.match(/^\/api\/decision\/(\d+)$/);
    if(m&&req.method==='DELETE'){await lapi('/v1/decisions/'+m[1],'DELETE');cache={};return send(res,200,{ok:1})}
    if(u.pathname==='/api/allowlists'&&req.method==='GET')return send(res,200,await getAL());
    if(u.pathname==='/api/allowlists/add'&&req.method==='POST')return send(res,200,await alAdd(await readBody(req)));
    if(u.pathname==='/api/allowlists/remove'&&req.method==='POST'){const b=await readBody(req);if(!NAME.test(b.list||'')||!IP.test(b.value||''))throw new Error('Paramètres invalides');await cscli(['allowlists','remove',b.list,b.value]);return send(res,200,{ok:1})}
    if(u.pathname==='/api/allowlists/create'&&req.method==='POST'){const b=await readBody(req);if(!NAME.test(b.name||''))throw new Error('Nom invalide');await cscli(['allowlists','create',b.name,'-d',String(b.description||'créée via web-ui').slice(0,120)]);return send(res,200,{ok:1})}
    if(u.pathname==='/api/allowlists/check'){const ip=u.searchParams.get('ip');if(!IP.test(ip||''))throw new Error('IP invalide');return send(res,200,await lapi('/v1/allowlists/check/'+encodeURIComponent(ip))||{})}
    if(u.pathname==='/api/ddns/sync'&&req.method==='POST'){await syncAll();return send(res,200,{ok:1})}
    if(u.pathname==='/api/ddns'&&req.method==='DELETE'){const l=u.searchParams.get('list'),d=u.searchParams.get('domain'),i=DDNS.findIndex(e=>e.list===l&&e.domain===d);if(i<0)throw new Error('Introuvable');const[e]=DDNS.splice(i,1);saveD();if(e.ips?.length)await cscli(['allowlists','remove',e.list,...e.ips]);return send(res,200,{ok:1})}
    if(u.pathname==='/api/health')return send(res,200,{ok:1,ro});
    const m2=u.pathname.match(/^\/api\/alert\/(\d+)$/);
    if(m2&&req.method==='GET'){const a=[].concat(await lapi('/v1/alerts/'+m2[1]))[0]||{};return send(res,200,{id:a.id,scenario:a.scenario,message:a.message,source:a.source,events:(a.events||[]).slice(0,50),decisions:a.decisions})}
    if(m2&&req.method==='DELETE'){await lapi('/v1/alerts/'+m2[1],'DELETE');cache={};return send(res,200,{ok:1})}
    if(u.pathname==='/api/history')return send(res,200,stats);
    if(u.pathname==='/api/filters'){if(req.method==='POST'){const b=await readBody(req);settings.filters.push({name:String(b.name).slice(0,60),q:String(b.q).slice(0,500)});js(SET,settings)}return send(res,200,settings.filters)}
    if(u.pathname==='/api/notif'&&req.method==='GET')return send(res,200,{channels:notif.channels.map(c=>({...c,k:c.k?'********':''})),rules:notif.rules,log:notif.log});
    if(u.pathname==='/api/notif'&&req.method==='POST')return send(res,200,await notifOp(await readBody(req)));
    if(u.pathname==='/api/blocklists'&&req.method==='GET')return send(res,200,{cfg:{enabled:bl.enabled,preset:bl.preset,duration:bl.duration,interval:bl.interval,max:bl.max,channel:bl.channel},channels:notif.channels.map(c=>({id:c.id,name:c.name})),feeds:allFeeds().map(f=>({id:f.id,name:f.name,url:f.url,custom:!!f.custom,on:feedOn(f),last:bl.last?.feeds?.[f.id]})),last:bl.last&&{at:bl.last.at,dry:bl.last.dry,pushed:bl.last.pushed,errors:bl.last.errors,skipped:bl.last.skipped,dur:bl.last.dur,exErr:bl.last.exErr},running:blRun,total:Object.keys(imp).length,next:bl.next,bouncerKey:!!LAPI_BOUNCER_KEY});
    if(u.pathname==='/api/blocklists'&&req.method==='POST')return send(res,200,await blOp(await readBody(req)));
    if(u.pathname==='/api/metrics')return send(res,200,await getMetrics());
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(fs.readFileSync(path.join(__dirname,'public/index.html')));
  }catch(e){send(res,500,{error:e.message})}
}).listen(PORT,()=>console.log('crowdsec-ui sur :'+PORT));
