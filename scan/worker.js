// 后台读字：找出文字的位置 -> 逐行读出来。图片只在这台设备里处理。
import * as ort from './m/ort-1.31.1.mjs';
import {parse,sub,clean} from './reader.js';
const FILES={wasm:['ort-1.31.1.wasm',14848852],det:['det-v6t.onnx',1780590],rec:['rec-v6t.onnx',4462639],chars:['chars-v6t.json',0]},CACHE='scan-m1';
let det,rec,chars;
async function get([name,size],on){const url=new URL('./m/'+name,import.meta.url).href;let c=null;
 try{c=await caches.open(CACHE);const r=await c.match(url);if(r){const b=await r.arrayBuffer();if(!size||b.byteLength===size){on(size);return b}await c.delete(url)}}catch{c=null}
 for(let k=0;;k++)try{const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status);
  let got=0;const parts=[],rd=r.body.getReader();for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);got+=value.length;on(got)}
  const b=await new Blob(parts).arrayBuffer();if(size&&b.byteLength!==size)throw Error('size '+name);
  if(c)await c.put(url,new Response(b)).catch(()=>{});return b}catch(e){on(0);if(k>=2)throw e;await new Promise(r=>setTimeout(r,800*(k+1)))}}
async function load(){const sum={},all=Object.values(FILES).reduce((a,f)=>a+f[1],0);let last=-1;
 const on=k=>n=>{sum[k]=n;const p=Math.min(99,Math.floor(Object.values(sum).reduce((a,x)=>a+x,0)/all*100));if(p!==last)postMessage({type:'load',p:last=p})};
 const [w,d,r,c]=await Promise.all(Object.keys(FILES).map(k=>get(FILES[k],on(k))));
 ort.env.wasm.numThreads=1;ort.env.wasm.wasmBinary=w;const o={executionProviders:['wasm'],graphOptimizationLevel:'all'};
 chars=JSON.parse(new TextDecoder().decode(c));det=await ort.InferenceSession.create(d,o);rec=await ort.InferenceSession.create(r,o);
 postMessage({type:'ready'})}
const canvas=(w,h)=>{const c=new OffscreenCanvas(w,h),g=c.getContext('2d',{willReadFrequently:true});g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';return[c,g]};
const run=async(s,data,dims)=>{const t=new ort.Tensor('float32',data,dims),o=(await s.run({[s.inputNames[0]]:t}))[s.outputNames[0]],r={d:o.data,dims:o.dims};return r};

async function boxes(im,side){const s=Math.min(side/Math.max(im.width,im.height),2),W=Math.max(32,Math.round(im.width*s/32)*32),H=Math.max(32,Math.round(im.height*s/32)*32);
 const [,g]=canvas(W,H);g.drawImage(im,0,0,W,H);const p=g.getImageData(0,0,W,H).data,n=W*H,x=new Float32Array(n*3);
 for(let i=0;i<n;i++){x[i]=(p[i*4+2]/255-.485)/.229;x[i+n]=(p[i*4+1]/255-.456)/.224;x[i+2*n]=(p[i*4]/255-.406)/.225}
 const m=(await run(det,x,[1,3,H,W])).d,seen=new Uint8Array(n),st=new Int32Array(n),out=[];
 for(let i=0;i<n;i++){if(seen[i]||m[i]<=.2)continue;let a=0,b=0;st[b++]=i;seen[i]=1;let sx=0,sy=0,xx=0,yy=0,xy=0,sc=0;
  while(a<b){const q=st[a++],qx=q%W,qy=(q-qx)/W;sx+=qx;sy+=qy;xx+=qx*qx;yy+=qy*qy;xy+=qx*qy;sc+=m[q];
   for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const u=qx+dx,v=qy+dy,z=v*W+u;if(u>=0&&v>=0&&u<W&&v<H&&!seen[z]&&m[z]>.2){seen[z]=1;st[b++]=z}}}
  if(b<24||sc/b<.4)continue;const cx=sx/b,cy=sy/b,vx=xx/b-cx*cx,vy=yy/b-cy*cy,c=xy/b-cx*cy;
  out.push({cx,cy,ang:.5*Math.atan2(2*c,vx-vy),long:vx+vy,pix:st.slice(0,b),W})}
 // 整张画面用同一个倾斜角（长的文字说了算），短的如 “+20” 才不会歪
 const L=out.filter(o=>Math.abs(o.ang)<.6).sort((a,b)=>a.ang-b.ang),tot=L.reduce((a,o)=>a+o.long,0);let ang=0,k=0;for(const o of L){k+=o.long;if(k>=tot/2){ang=o.ang;break}}
 const co=Math.cos(ang),si=Math.sin(ang),fx=im.width/W,fy=im.height/H;
 return out.map(o=>{let a=1e9,b=-1e9,c=1e9,d=-1e9;for(const q of o.pix){const x=q%W,y=(q-x)/W,u=x*co+y*si,v=y*co-x*si;if(u<a)a=u;if(u>b)b=u;if(v<c)c=v;if(v>d)d=v}
  const w=b-a+1,h=d-c+1,pad=w*h*1.4/(2*(w+h));return{x:a-pad,y:c-pad,w:w+2*pad,h:h+2*pad,co,si,fx,fy}}).filter(o=>o.w>o.h*.8&&o.h>7).sort((a,b)=>a.y-b.y).slice(0,26)}

async function line(im,o){const H=48,W=Math.min(960,Math.max(48,Math.round(o.w/o.h*48/8)*8)),[,g]=canvas(W,H);
 // 原图 -> 摆正 -> 48 像素高
 g.scale(W/o.w,H/o.h);g.translate(-o.x,-o.y);g.transform(o.co,-o.si,o.si,o.co,0,0);g.scale(1/o.fx,1/o.fy);g.drawImage(im,0,0);
 const p=g.getImageData(0,0,W,H).data,n=W*H,x=new Float32Array(n*3);for(let i=0;i<n;i++){x[i]=p[i*4+2]/127.5-1;x[i+n]=p[i*4+1]/127.5-1;x[i+2*n]=p[i*4]/127.5-1}
 const {d,dims}=await run(rec,x,[1,3,H,W]),T=dims[1],C=dims[2];let t='',prev=0,sc=0,c=0;
 for(let i=0;i<T;i++){let b=0,v=-1;const z=i*C;for(let j=0;j<C;j++)if(d[z+j]>v){v=d[z+j];b=j}if(b&&b!==prev){t+=chars[b];sc+=v;c++}prev=b}
 return{t,p:c?sc/c:0}}

async function read(im,side){const t0=performance.now(),B=await boxes(im,side),t1=performance.now(),lines=[];let subs=0;
 for(const o of B){const r=await line(im,o);if(!r.t||r.p<=.5)continue;lines.push({t:r.t,p:+r.p.toFixed(2),y:o.y,x:o.x,h:o.h*o.fy});
  // 副词条读完了，下面的套装效果就不用读
  if(sub(clean(r.t)))subs++;else if(subs>=3)break}
 return{r:parse(lines),lines,ms:[Math.round(t1-t0),Math.round(performance.now()-t1)]}}
let chain=Promise.resolve();
onmessage=e=>{const {type,id,im,side}=e.data;
 if(type==='load')chain=chain.then(load).catch(x=>postMessage({type:'fail',msg:String(x?.message||x)}));
 if(type==='read')chain=chain.then(()=>read(im,side||544)).then(r=>postMessage({type:'read',id,...r}),x=>postMessage({type:'read',id,err:String(x?.message||x)})).finally(()=>im.close?.())};
