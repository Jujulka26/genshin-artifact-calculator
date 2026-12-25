import {Vote,NAME} from './reader.js';
import {FIVE} from './data.js';
const $=i=>document.getElementById(i),el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const hint=t=>{if($('hint').textContent!==t)$('hint').textContent=t};
const fail=t=>{$('err').textContent=t||'';$('err').hidden=!t};
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};

// ---------- 读字的后台 ----------
let worker=null,ready=null,wait={},id=0;
function reader(){if(ready)return ready;
 ready=new Promise((ok,no)=>{
  if(!self.OffscreenCanvas||!self.WebAssembly||!self.createImageBitmap)return no(Error('old'));
  worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'});$('load').hidden=false;
  worker.onerror=e=>{e.preventDefault?.();no(Error(e.message||'worker'))};
  worker.onmessage=({data:d})=>{if(d.type==='load')$('load').value=d.p;else if(d.type==='ready'){$('load').hidden=true;ok()}else if(d.type==='fail')no(Error(d.msg));else if(d.type==='read'){wait[d.id]?.(d);delete wait[d.id]}};
  worker.postMessage({type:'load'})});
 ready.catch(()=>{$('load').hidden=true;$('load').value=0;worker?.terminate();worker=null;ready=null;for(const k in wait){wait[k]({err:'stop'});delete wait[k]}});return ready}
const read=(im,side)=>new Promise(r=>{const n=++id;wait[n]=r;worker.postMessage({type:'read',id:n,im,side},[im])});
const loadError=e=>fail(e.message==='old'?'这个浏览器太旧，读不了字。请更新系统，或用新版 Chrome / Safari 打开。':'读字工具下载不了。请检查网络，再按一次。');

// ---------- 相机 ----------
let stream=null,on=false,run=0,lock=null,vote=new Vote(),shown=null,since=0,last=null;
const CAM={NotAllowedError:'没有相机权限。请在浏览器的网站设置里允许相机，再按一次“打开相机”。也可以选一张截图。',NotFoundError:'找不到相机。可以选一张截图。',NotReadableError:'相机正被别的 App 使用。关掉那个 App，再试一次。',OverconstrainedError:'找不到合适的相机。可以选一张截图。'};
async function open(){fail('');
 if(!navigator.mediaDevices?.getUserMedia)return fail('这个浏览器开不了相机（微信、QQ 里常见）。请用 Safari 或 Chrome 打开，或选一张截图。');
 const me=++run;on=true;$('open').disabled=true;const tools=reader();tools.catch(()=>{});
 try{const s=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1440}}});
  if(me!==run){s.getTracks().forEach(t=>t.stop());return}
  stream=s;const t=s.getVideoTracks()[0];t.onended=()=>{if(me===run)stop('相机停了。按“打开相机”继续。')};
  if(t.getCapabilities?.().focusMode?.includes('continuous'))t.applyConstraints({advanced:[{focusMode:'continuous'}]}).catch(()=>{});
  $('cam').srcObject=s;await $('cam').play();$('start').hidden=true;$('frame').hidden=$('stop').hidden=false;keep();
 }catch(e){if(me===run){stop();fail(CAM[e.name]||'相机打不开。请再试一次，或选一张截图。')}return}finally{$('open').disabled=false}
 if(!worker||$('load').hidden===false)hint('正在准备读字工具…');
 try{await tools}catch(e){if(me===run){stop();loadError(e)}return}
 if(me===run){hint('把圣遗物卡片放进框里');loop(me)}}
function stop(t){run++;on=false;stream?.getTracks().forEach(x=>{x.onended=null;x.stop()});stream=null;$('cam').srcObject=null;$('start').hidden=false;$('frame').hidden=$('stop').hidden=true;$('frame').className='';lock?.release?.().catch(()=>{});lock=null;vote.reset();if(t)hint(t)}
async function keep(){try{lock=await navigator.wakeLock?.request('screen')}catch{}}
let paused=false;
document.addEventListener('visibilitychange',()=>{if(document.hidden){if(on){stop();paused=true}}else if(paused){paused=false;open()}});
addEventListener('pagehide',()=>stop());

// 框里的画面，从相机原图里剪出来
function crop(){const v=$('cam'),a=v.getBoundingClientRect(),b=$('frame').getBoundingClientRect(),W=v.videoWidth,H=v.videoHeight;if(!W||v.readyState<2)return null;
 const s=Math.max(a.width/W,a.height/H),ox=(a.width-W*s)/2,oy=(a.height-H*s)/2,x=Math.max(0,(b.left-a.left-ox)/s),y=Math.max(0,(b.top-a.top-oy)/s);
 return createImageBitmap(v,Math.round(x),Math.round(y),Math.floor(Math.min(b.width/s,W-x)),Math.floor(Math.min(b.height/s,H-y)))}
const frame=()=>new Promise(r=>{const v=$('cam'),t=setTimeout(r,400);v.requestVideoFrameCallback?v.requestVideoFrameCallback(()=>{clearTimeout(t);r()}):requestAnimationFrame(()=>{clearTimeout(t);r()})});
async function loop(me){vote.reset();shown=null;since=performance.now();let errs=0;
 while(me===run){await frame();if(me!==run)return;let d;try{const im=await crop();if(!im)continue;d=await read(im,544)}catch(e){d={err:String(e)}}
  if(me!==run)return;
  if(d.err){if(++errs>4){stop();fail('读字出错了。请刷新页面再试。');return}continue}errs=0;last=d;
  const n0=vote.n;vote.add(d.r);if(vote.n===1&&n0!==1)since=performance.now();step(d,vote.state())}}
const sign=s=>JSON.stringify([s.set,s.slot,s.main,s.level,s.subs.map(x=>[x.k,x.v,!!x.wait])]);
function step(d,s){const r=d.r;
 if(s.done){$('frame').className='ok';$('card').classList.remove('old');const k=sign(s);if(k!==shown){shown=k;finish(s,d);navigator.vibrate?.(60)}hint('读好了。在游戏里点下一件，就会继续。');return}
 $('frame').className='';$('card').classList.toggle('old',!!shown&&vote.n>0);if(!shown&&(s.set||s.subs.length))draw(s);
 const small=d.lines.length&&d.lines.reduce((a,l)=>a+l.h,0)/d.lines.length<20,slow=performance.now()-since>9000;
 hint(r.many?'画面里好像有两件，只对准一件':!r.set&&!r.subs.length?(small?'再靠近一点':'把圣遗物卡片放进框里'):small?'再靠近一点':!s.set?'没看到名字，把卡片上面也放进框里':r.subs.length+r.bad<3?'把四条副词条也放进框里':r.bad||slow?'还没看清，拿稳一点，避开反光':'正在读，先别动…')}

// ---------- 结果 ----------
let now=null;
const show=s=>s.replace('百分比','%');
function draw(s){now=s;const row=(a,b,ok)=>{const d=el('div'),v=el('dd',ok?'':'wait',b);if(!ok)v.append(' …');d.append(el('dt','',a),v);return d};
 $('name').textContent=s.set?`${s.set} · ${s.slot}`:'正在读…';
 $('list').replaceChildren(row('主词条',s.main?show(s.main):'？',s.sure.main),row('等级',s.level!=null?'+'+s.level:'？',s.sure.level),
  ...s.subs.map(x=>row(NAME[x.k]+(x.wait?'（待激活）':''),['em','atk','hp','def'].includes(x.k)?String(x.v):x.v.toFixed(1)+'%',x.sure)));
 $('card').hidden=false;const n=s.set&&!FIVE.includes(s.set)?'这套没有五星，计算器里没有。':'';$('note').textContent=n;$('note').hidden=!n;$('after').hidden=!s.done;$('calc').hidden=!!n;$('right').disabled=$('wrong').disabled=false}
function finish(s,d){draw(s);entry={when:new Date().toISOString(),state:s,lines:d.lines.map(l=>l.t),ms:d.ms}}
let entry=null,log=store.get('scan-log',[]);if(!Array.isArray(log))log=[];
const tally=()=>{const a=log.filter(x=>x.ok).length;$('tally').textContent=log.length?`试了 ${log.length} 件，读对 ${a} 件`:''};
const mark=ok=>{if(!entry)return;log.push({...entry,ok});log=log.slice(-60);store.set('scan-log',log);entry=null;$('right').disabled=$('wrong').disabled=true;tally();hint(ok?'记下了。继续扫下一件。':'记下了。扫下一件，或拿稳再扫一次。');if(!ok){shown=null;vote.reset()}};
$('right').onclick=()=>mark(true);$('wrong').onclick=()=>mark(false);
$('copy').onclick=async()=>{const t=JSON.stringify({device:navigator.userAgent,log});try{await navigator.clipboard.writeText(t);hint('测试记录复制好了')}catch{fail('复制不了，浏览器没有允许。')}};
// 交给计算器：用它自己保存的格式，打开就是这一件
$('calc').onclick=()=>{const s=now;if(!s?.done)return;const subs=s.subs.filter(x=>!x.wait).map(x=>[x.k,String(x.v)]);while(subs.length<4)subs.push(['','']);
 store.set('artifact-calc-1',{set:s.set,slot:s.slot,main:s.main,level:Math.floor(s.level/4)*4,subs});location.href='../'};

// ---------- 截图 ----------
async function still(f){if(!f)return;if(on)stop();fail('');hint('正在读截图…');
 try{await reader()}catch(e){hint('');return loadError(e)}
 let im;try{im=await createImageBitmap(f)}catch{hint('');return fail('这张图打不开，换一张试试。')}
 const d=await read(im,1280);if(d.err){hint('');return fail('读字出错了。请再试一次。')}
 const v=new Vote(1);v.three=9;const s=v.add(d.r).state();
 if(d.r.many)return hint('图里好像有两件，请只截一件。');
 if(!s.set&&!s.subs.length)return hint('图里没找到圣遗物。请截到名字和副词条。');
 if(s.done){finish(s,d);hint('读好了')}else{draw(s);hint('有几项没读到。请截到整张卡片，再试一次。')}}
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';still(f)};
addEventListener('paste',e=>{const f=[...(e.clipboardData?.files||[])].find(x=>x.type.startsWith('image/'));if(f)still(f)});
$('open').onclick=open;$('stop').onclick=()=>stop('相机关了。');tally();$('open').disabled=false;
