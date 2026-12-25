// 把读到的文字变成一件圣遗物，并用游戏规则检查。没有页面代码，方便单独测试。
import {PIECES,FIVE} from './data.js';
export const MAX={cr:3.89,cd:7.77,atkp:5.83,hpp:5.83,defp:7.29,em:23.31,er:6.48,atk:19.45,hp:298.75,def:23.15};
export const NAME={cr:'暴击率',cd:'暴击伤害',atkp:'攻击力%',hpp:'生命值%',defp:'防御力%',em:'元素精通',er:'元素充能效率',atk:'攻击力',hp:'生命值',def:'防御力'};
const FLAT=new Set(['em','atk','hp','def']);
const SUBNAME={'暴击率':['cr','cr'],'暴击伤害':['cd','cd'],'攻击力':['atk','atkp'],'生命值':['hp','hpp'],'防御力':['def','defp'],'元素精通':['em','em'],'元素充能效率':['er','er']};
const EL=[...'火水雷草风岩冰'].map(e=>e+'元素伤害加成');
// 五星主词条：0 级和 20 级的数值，中间每级一样多
const MAIN={'生命值':[717,4780],'攻击力':[47,311],'攻击力百分比':[7,46.6],'生命值百分比':[7,46.6],'防御力百分比':[8.7,58.3],'元素精通':[28,186.5],'元素充能效率':[7.8,51.8],'暴击率':[4.7,31.1],'暴击伤害':[9.3,62.2],'治疗加成':[5.4,35.9],'物理伤害加成':[8.7,58.3]};
for(const e of EL)MAIN[e]=[7,46.6];
const SLOTMAIN={花:['生命值'],羽:['攻击力'],沙:['攻击力百分比','生命值百分比','防御力百分比','元素精通','元素充能效率'],杯:['攻击力百分比','生命值百分比','防御力百分比','元素精通',...EL,'物理伤害加成'],头:['暴击率','暴击伤害','攻击力百分比','生命值百分比','防御力百分比','元素精通','治疗加成']};
const MAINKEY={'暴击率':'cr','暴击伤害':'cd','攻击力百分比':'atkp','生命值百分比':'hpp','防御力百分比':'defp','元素精通':'em','元素充能效率':'er','生命值':'hp','攻击力':'atk'};
const SLOTNAME={'生之花':'花','死之羽':'羽','时之沙':'沙','空之杯':'杯','理之冠':'头'};
const SETS=[...new Set(Object.values(PIECES).map(p=>p[0]))];

export const clean=t=>t.normalize('NFKC').replace(/\s/g,'').replace(/[。]/g,'.');
function dist(a,b){if(Math.abs(a.length-b.length)>2)return 9;let p=[...Array(b.length+1).keys()];
 for(let i=1;i<=a.length;i++){const q=[i];for(let j=1;j<=b.length;j++)q[j]=Math.min(p[j]+1,q[j-1]+1,p[j-1]+(a[i-1]!==b[j-1]));p=q}return p[b.length]}
// 最像的一个；两个一样像就不猜
function like(t,list,max){let best=null,d=max+1,tie=false;for(const x of list){const v=dist(t,x);if(v<d){best=x;d=v;tie=false}else if(v===d)tie=true}return best&&!tie?best:null}

// 这个数字可能是强化了几次得来的。空 = 游戏里不会有这个数字
export function rolls(k,v){const out=[];for(let n=1;n<=6;n++){const tol=FLAT.has(k)?.5+.02*n:.05+.005*n;for(let t=7*n;t<=10*n;t++)if(Math.abs(MAX[k]*t/10-v)<=tol){out.push(n);break}}return out}
// 四条副词条加起来的强化次数，要和等级对得上
export function possible(level,subs){const up=Math.floor(level/4),on=subs.filter(s=>!s.wait);
 if(subs.length>4||new Set(subs.map(s=>s.k)).size!==subs.length||subs.some(s=>!rolls(s.k,s.v).length))return false;
 if(up?on.length!==4||subs.length!==4:on.length<3)return false;
 let sums=new Set([0]);for(const s of on){const n=new Set();for(const a of sums)for(const r of rolls(s.k,s.v))n.add(a+r);sums=n}
 return up?sums.has(3+up)||sums.has(4+up):sums.has(on.length)}
const mainLevel=(m,v)=>{const [a,b]=MAIN[m],flat=b>70,x=(v-a)/(b-a)*20,l=Math.round(x);return l>=0&&l<=20&&Math.abs(a+(b-a)*l/20-v)<=(flat?.8:.12)?l:null};
const num=s=>{s=s.replace(/,(?=\d{3}(\D|$))/,'').replace(/,/g,'.');return/^\d+(\.\d+)?$/.test(s)?parseFloat(s):NaN};

function piece(t){return t.length>=3?like(t,Object.keys(PIECES),t.length>=5?2:1):null}
export function sub(t){const m=t.match(/^[^\u4e00-\u9fff\d+]*([\u4e00-\u9fff]{2,7})\+([\d.,]+)(%?)(.*)$/);if(!m)return null;
 const n=like(m[1],Object.keys(SUBNAME),1);if(!n)return null;const wait=/激活|待/.test(m[4]);if(!wait&&m[4].length>2)return null;
 let v=num(m[2]);if(isNaN(v))return{bad:true};
 const pct=!!m[3]||m[2].includes('.')||m[2].includes(',')&&v<100,k=SUBNAME[n][pct?1:0];
 if(!FLAT.has(k)&&!/[.,]/.test(m[2]))v=v/10; // 百分比一定有小数点，没读到就补回去
 if(!FLAT.has(k)&&Math.abs(v*10-Math.round(v*10))>1e-6)return{k,bad:true}; // 游戏只显示一位小数
 return rolls(k,v).length?{k,v,wait}:{k,bad:true}}

/** lines: [{t,y,x,h}] 从上到下 -> 一张画面里读到的东西；读不准的是 null */
export function parse(lines){const L=lines.map(l=>({...l,t:clean(l.t)})).filter(l=>l.t).sort((a,b)=>a.y-b.y);
 const r={set:null,slot:null,main:null,level:null,subs:[],bad:0,many:false};let first=Infinity,names=0;
 for(const l of L){const s=sub(l.t);if(!s)continue;l.used=true;first=Math.min(first,l.y);if(s.bad)r.bad++;else r.subs.push({...s,y:l.y})}
 if(r.subs.length>4||new Set(r.subs.map(s=>s.k)).size<r.subs.length)r.many=true;
 const top=L.filter(l=>!l.used&&l.y<first);
 for(const l of top){const p=piece(l.t);if(p){names++;[r.set,r.slot]=PIECES[p]}}
 if(names>1){r.many=true}
 let slot=null;for(const l of top){const s=like(l.t,Object.keys(SLOTNAME),1);if(s)slot=SLOTNAME[s]}
 if(!r.set){const g=L.map(l=>/[:]$/.test(l.t)&&l.y>first?like(l.t.slice(0,-1),SETS,l.t.length>5?2:1):null).find(Boolean);if(g&&slot){r.set=g;r.slot=slot}}
 else if(slot&&slot!==r.slot)r.set=r.slot=null;
 // 等级的“+”常常读不到；没有“+”的只当线索，要和主词条的数字对得上才算
 let lv=null,weak=null;for(const l of top){const m=l.t.match(/^([^\d.,]?)(\d{1,2})$/);if(m&&+m[2]<=20){if(m[1]==='+')lv=+m[2];else weak=+m[2]}}
 // 主词条：名字和数字可能在同一行，也可能分两行
 const base={};for(const m of Object.keys(MAIN))base[m.replace('百分比','')]=1;let mn=null,val=null,pct=false;
 for(const l of top){const m=l.t.match(/^[^\u4e00-\u9fff\d+]*([\u4e00-\u9fff]{2,8})?([\d.,]+)?(%?)$/);if(!m)continue;
  if(m[1]){const n=like(m[1],Object.keys(base),1);if(n&&!(n.length===7&&n[0]!==m[1][0]))mn=n}
  if(m[2]&&!isNaN(num(m[2]))&&(m[3]||num(m[2])>20)){val=num(m[2]);pct=!!m[3]}}
 const slots=r.slot?SLOTMAIN[r.slot]:null;
 if(slots&&slots.length===1)r.main=slots[0];else if(mn){const a=mn+'百分比',c=MAIN[a]&&(pct||!MAIN[mn]||slots)?a:mn;if(!slots||slots.includes(c))r.main=c}
 if(!r.main&&!mn&&slots&&val!=null&&(lv??weak)!=null){ // 名字没读到：数字和等级只对得上一种主词条，就是它
  const c=slots.filter(m=>(MAIN[m][1]>70&&m!=='暴击伤害')!==pct&&mainLevel(m,val)===(lv??weak));if(c.length===1)r.main=c[0]}
 let from=null;if(r.main&&val!=null){from=mainLevel(r.main,val);if(from==null&&pct&&val>70)from=mainLevel(r.main,val/10)}
 r.level=lv!=null&&from!=null?(lv===from?lv:null):lv??from;
 if(lv==null&&weak!=null&&from!=null&&weak!==from)r.level=null;
 r.sure=lv!=null&&from!=null&&lv===from;
 if(r.main&&r.subs.some(s=>s.k===MAINKEY[r.main]))r.clash=true;
 r.ok=!!(r.set&&r.main&&r.level!=null&&!r.bad&&!r.many&&!r.clash&&possible(r.level,r.subs));
 r.known=!r.set||FIVE.includes(r.set);
 return r}

const key=r=>r.set+'|'+r.slot;
/** 多张画面一起投票。同一个值至少两张画面都读到，而且全部对得上，才算读好。 */
export class Vote{
 constructor(need=2){this.need=need;this.reset()}
 reset(){this.v={};this.other=0;this.n=0;this.three=0}
 // 新读到的加一票（最多 4 票），别的值减一票：升级后或换了一件，很快就能跟上
 put(f,x){const m=this.v[f]??=new Map();for(const [k,c] of m)if(k!==x)m.set(k,Math.max(1,c-1));m.set(x,Math.min(4,(m.get(x)||0)+1))}
 top(f){let b=null,n=0,s=0;for(const [x,c] of this.v[f]||[]){if(c>n){s=n;n=c;b=x}else if(c>s)s=c}return n?{x:b,n,sure:n>=this.need&&n>=2*s}:null}
 // 画面换成另一件了吗：部件不同，或两条以上副词条不同
 differs(r){const p=this.top('piece');if(p&&r.set&&p.x!==key(r))return true;let d=0;for(const s of r.subs){const t=this.top('s:'+s.k);if(this.n>1&&(!t||t.x!==this.val(s)))d++}return d>=2}
 val(s){return s.v+(s.wait?'w':'')}
 add(r){if(r.many||!r.set&&!r.subs.length)return this;
  if(this.n&&this.differs(r)){if(++this.other<2)return this;this.reset()}else this.other=0;
  if(this.n>=14&&!this.state().done)this.reset(); // 一直读不清：丢掉旧的误读，重新来
  this.n++;if(r.set)this.put('piece',key(r));if(r.main)this.put('main',r.main);if(r.level!=null)this.put('level',r.level);
  if(!r.bad&&r.subs.length===3)this.three++;
  r.subs.forEach((s,i)=>{this.put('s:'+s.k,this.val(s));(this.pos??={})[s.k]=i});return this}
 state(){const p=this.top('piece'),m=this.top('main'),l=this.top('level');
  const subs=Object.keys(this.v).filter(f=>f.startsWith('s:')).map(f=>{const t=this.top(f),k=f.slice(2);return{k,v:parseFloat(t.x),wait:t.x.endsWith('w'),n:t.n,sure:t.sure,pos:this.pos[k]}}).sort((a,b)=>b.n-a.n).slice(0,4).sort((a,b)=>a.pos-b.pos);
  const [set,slot]=p?p.x.split('|'):[null,null],s={set,slot,main:m?.x??null,level:l?.x??null,subs,sure:{piece:!!p?.sure,main:!!m?.sure,level:!!l?.sure}};
  s.done=!!(p?.sure&&m?.sure&&l?.sure&&subs.every(x=>x.sure)&&possible(s.level,subs)&&!subs.some(x=>x.k===MAINKEY[s.main])&&(subs.length===4||this.three>this.need));
  return s}}
