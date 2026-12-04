"use strict";
// ================= 探索 =================
// CPUの手番のはじめに、盤面をコピーして「出すカード」と「ネクストヒントをするか」の組み合わせを試す。
// 試しの手番は相手の次のターンの終わりまで進めて点数をつけ、いちばん良かった組み合わせで本番の手番を行う。
// CPUの席では普段からオン（観戦モードの両方のCPUも）。cfg.search[席] で席ごとに切り替え、window.SEARCH=true なら全部の席でオン。
// 試しの手番では相手もCPUとして動く。相手の手札は見えないので、手札とデッキを混ぜて配り直してから試す
function searchOn(p){if(window.SEARCH)return true;const s=G.cfg.search;return s?!!s[p.idx]:!!p.cpu}

// 盤面の点数の重み（SeEd の育成メモ8章の5: 重みの自動調整、tools/hill.js）。ap は AP1000 あたりの点
const EVAL_W0={ev:60,sol:40,win:300,hand:12,file:6,lv:8,ap:4,lp:25,act:15};
// 席ごとに重みを上書きできる: cfg.aiOff[席] に "w:名前=値" を入れる（bench の -w:hand=16 のように渡す。tools/hill.js が使う）
function evalW(me){const off=G.cfg.aiOff&&G.cfg.aiOff[me];if(!off||!off.some(x=>x.startsWith("w:")))return EVAL_W0;
  const w={...EVAL_W0};for(const x of off){const m=/^w:(\w+)=(-?[\d.]+)$/.exec(x);if(m&&m[1] in w)w[m[1]]=+m[2]}return w}
// 盤面の特徴（強化学習の実験 12/04・逆強化学習の下準備T6）: 自分17・相手17の項目を並べる。今の点数（evalState）には使っていない。
//   自己対戦データ集めは tools/rl_collect.js、学習は tools/rl_fit.js。12/04 の rlEval（学習した重みで点数を出す）は悪化で不採用（cpulog/2026-12.md、notes/rleval-experiment-2026-12-04.patch）
const RL_KEYS=["ev","evLeft","solved","ready","near","hand","file","deckLow","field","lv","ap","lp","act","rush","bullet","misread","partner"];
function evalFeat(me){
  const f=q=>{let lv=0,ap=0,lp=0,act=0,rush=0,bul=0,mis=0;
    for(const x of q.field){lv+=C(x).lv||0;ap+=apOf(x)/1000;lp+=lpOf(x);if(x.st==="a")act++;const k=staticKw(x,q);if(k.rush||k.swift||k.rushC||k.rushE)rush++;if(k.bullet)bul++;mis+=k.misread||0}
    const left=Math.max(0,q.level-q.ev.length);
    return [q.ev.length,left,q.solved?1:0,q.solved&&!left?1:0,q.solved&&left===1?1:0,q.hand.length,Math.min(q.file.length,9),Math.max(0,6-q.deck.length),
      q.field.length,lv,ap,lp,act,rush,bul,mis,q.pLoc==="area"&&q.partner.st==="a"?1:0]};
  return [...f(G.P[me]),...f(G.P[1-me])]}
// 名前つきの特徴（逆強化学習の下準備、指示書T6）: {"自分.ev":2,…,"相手.partner":1}。並びは evalFeat と同じ（自分17・相手17）。重みとの内積は tools/rl_fit.js の出力（w）と並びが同じ
const RL_NAMES=[...RL_KEYS.map(k=>"自分."+k),...RL_KEYS.map(k=>"相手."+k)];
function evalFeatsNamed(me){const x=evalFeat(me);return Object.fromEntries(RL_NAMES.map((k,i)=>[k,x[i]]))}
// 盤面の点数（me から見て）。勝ち負けが最優先、次に証拠、現場、手札、FILE
function evalState(me){
  const p=G.P[me],o=G.P[1-me];
  // lose2（既定オフ、SeEd の対戦 11/27 T15）: 試しの全部で負ける手番は、全案が −100000 の同点になり先頭の案（今のCPU）を選んでいた。
  //   負けの点数に盤面の点数の1/10を足し、負けるなら負けるなりに、証拠を取り返す・場を残す案を選ぶ（勝ち負けの差 2e5 に比べて小さい）
  if(G.over&&(G.winner===me||!ai2(p,"lose2")))return G.winner===me?1e5:-1e5;
  const lost=G.over;
  // キーワードの価値: 突撃・迅速は出したばかりでも動ける、ブレットはガードされない、ミスリードは相手の推理を減らす
  const noAct=!!(G.cfg.noAct&&G.cfg.noAct[me]); // 比較実験用（tools/vs.js の search-noact）: 突撃などの価値とアクションの出し方を使わない旧探索
  const W=evalW(me);
  const side=q=>{let v=0;for(const x of q.field){v+=(C(x).lv||0)*W.lv+apOf(x)*W.ap/1000+lpOf(x)*W.lp+(x.st==="a"?W.act:0);
    if(noAct)continue;const k=staticKw(x,q);v+=(k.rush?14:0)+(k.rushC||k.rushE?8:0)+(k.swift?14:0)+(k.bullet?10:0)+k.misread*6}return v};
  const ev=q=>q.ev.length*W.ev+(q.solved?W.sol:0)+(q.solved&&q.ev.length>=q.level?W.win:0);
  let v=ev(p)-ev(o)+side(p)-side(o)+(p.hand.length-o.hand.length)*W.hand+(Math.min(p.file.length,9)-Math.min(o.file.length,9))*W.file;
  return lost?-1e5+Math.max(-5000,Math.min(5000,v))/10:v;
}
// 試す組み合わせ: 今のCPUのまま / 出せるカードそれぞれ / 何も出さない × ネクストヒントあり・なし
// アシストしてから出せるカードも試す（plan.assist）。最初の手番は何も出さない組み合わせを試さない（SeEd: 1ターン目は使えるなら使う）
function turnPlans(p){
  const base=[{}],seen=new Set();const ok=x=>C(x).t==="キャラ"||FX.eventAi(p,x);
  for(const x of p.hand){
    if(seen.has(x.n)||playableReason(p,x,false)||!ok(x))continue;
    seen.add(x.n);base.push({play:x.n})}
  if((!p.solved||p.file.length<9)&&p.pLoc==="area"&&p.partner.st==="a"&&!p.usedHand){
    p.file.push(p.partner);
    for(const x of p.hand){if(seen.has(x.n)||playableReason(p,x,false)||!ok(x))continue;seen.add(x.n);base.push({play:x.n,assist:1})}
    p.file.pop()
    // fileplan: すでに出せるが、効果がFILE数を参照するカードは、アシストしてから出すほうが良いかもしれないので、その手も試す（SeEd）
    for(const x of p.hand){if(playableReason(p,x,false)||!ok(x)||!/FILE/.test(C(x).f||""))continue;
      if(!base.some(b=>b.play===x.n&&b.assist))base.push({play:x.n,assist:1})}
  }
  if(!(G.turnNo<=2&&base.length>1))base.push({play:"none"});
  // 事件・キャラの宣言能力が使えるなら、手札を使う前に能力を使う組み合わせも試す（事件の能力でリムーブエリアから手札に加えたカードを同じ手番で使うため）
  // ab2: 能力の使うかどうかも探索する。ab:"none"=能力を使わない、ab:"force"=CPUの目安（aiCan）が「使わない」でも使える能力は全部使う
  const abs=[...p.field,p.caseC,...p.hand,...areaCards(p)].flatMap(x=>FX.abilities(p,x).filter(ab=>ab.ok&&!ab.noAi).map(ab=>[x,ab]));
  const abNow=abs.some(([x,ab])=>!ab.aiCan||ab.aiCan(p,x));
  const abSkipped=abs.some(([x,ab])=>ab.aiCan&&!ab.aiCan(p,x));
  let all=abNow?base.flatMap(pl=>[pl,{...pl,abFirst:true}]):base;
  if(abs.length){
    all=[...all,...base.map(pl=>({...pl,ab:"none"}))];
    if(abSkipped)all=[...all,...base.flatMap(pl=>[{...pl,ab:"force"},{...pl,ab:"force",abFirst:true}])]}
  return all.flatMap(pl=>[pl,{...pl,hint:false}]);
}
// 試しのための相手の手札の配り直し。known（既定オン 12/01）: 相手が公開して手札に加えたカード・手札を公開させられたカード（x.kn）は、
//   相手の手札に入っているとわかっているので、手札に残したまま、残りの枚数だけを手札とデッキを混ぜて配り直す
function knownOpp(o,p){return ai2(p,"known")?o.hand.filter(x=>x.kn):[]}
function redealOpp(o,p){
  const kn=knownOpp(o,p),unk=o.hand.filter(x=>!kn.includes(x));
  const pool=shuffle([...unk,...o.deck]);o.hand=[...kn,...pool.slice(0,unk.length)];o.deck=pool.slice(unk.length)}
// 盤面のコピー（structuredClone と同じ結果: 同じオブジェクトを2か所から指していればコピーでも同じ1つを指す）。
//   盤面は配列・ふつうのオブジェクト・数・文字列だけなので、JSで直接たどるほうが structuredClone（いったん直列化する）より速い。Map/Set/Date などが来たら structuredClone に任せる
function cloneState(v){const seen=new Map();
  const cp=x=>{if(x===null||typeof x!=="object")return x;let y=seen.get(x);if(y!==undefined)return y;
    if(Array.isArray(x)){y=new Array(x.length);seen.set(x,y);for(let i=0;i<x.length;i++)if(i in x)y[i]=cp(x[i]);return y}
    const pr=Object.getPrototypeOf(x);if(pr!==Object.prototype&&pr!==null){y=structuredClone(x);seen.set(x,y);return y}
    y={};seen.set(x,y);for(const k in x)y[k]=cp(x[k]);return y};
  return cp(v)}
// ownShuf（T2、既定オフで実験中 12/04）: 試しの中で自分の山札が本物の順番のままだと、手番中に引く効果で「本当に次に引くカード」を知って案を比べてしまう（カンニング）。
//   自分の山札のうち、順番を知らないカード（混ぜたあと動いていない＝印 dz）の位置だけを混ぜ直す。デッキの上に戻した・下に移したなど、順番を知っているカードは位置を残す
function shufOwn(q){const pos=[];for(let i=0;i<q.deck.length;i++)if(q.deck[i].dz)pos.push(i);
  const xs=shuffle(pos.map(i=>q.deck[i]));pos.forEach((i,k)=>{q.deck[i]=xs[k]})}
// 盤面をコピーして1つの組み合わせを試す。終わったら元の盤面に戻す
// crn（T4、既定オフで実験中 12/04、共通乱数法）: 案ごとに別々の仮決め（相手の手札の配り直し・試しの中の乱数）で試すと、案Aがたまたま有利な配り、
//   案Bが不利な配りで比べられることがある。k 回目の試しは、どの案でも同じ種の乱数を使う（案の差から運が消える）。
//   種は判断ごとに盤面から決める（crnBase）。UCB で案ごとの回数が違っても、どの案も1回目から順に同じ列の種を使う
let CRN_BASE=0;
function crnBase(p){let h=(Math.imul(G.turnNo+1,0x9e3779b1)^(p.idx+1)^(window.CRN_SALT||0))>>>0; // 山札の並び（ゲームの乱数で決まる）を混ぜる
  for(const q of G.P)for(const x of q.deck.slice(0,8))h=Math.imul(h^x.u,0x85ebca6b)>>>0;return h}
function crnRnd(k){let s=Math.imul(CRN_BASE^Math.imul(k+1,0x27d4eb2d),0xc2b2ae35)>>>0;return ()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
async function rollout(p,plan,k){
  const mr=Math.random,crn=k!=null&&ai2(p,"crn");if(crn)Math.random=crnRnd(k);
  try{return await rollout0(p,plan)}finally{if(crn)Math.random=mr}}
async function rollout0(p,plan){
  const real=G;
  const g=cloneState({...real,rec:null,dlog:null,undo:[],ui:{mode:null}});
  g.sim={plan,planFor:p.idx,next:null,stage:0};for(const q of g.P)q.cpu=true;
  // 相手の手札は見えないので、相手の手札とデッキを混ぜて配り直す（同じ枚数）
  G=g;let v; // 配り直しは G を試しの盤面にしてから（Node の道具では、試しの中の乱数は CPU 側の線を使う。tools/headless.js）
  try{redealOpp(g.P[1-p.idx],p);if(ai2(p,"ownShuf"))shufOwn(g.P[p.idx]);
    await cpuTurn(g.P[p.idx]);if(g.sim.next)await g.sim.next;v=evalState(p.idx)}
  catch(e){console.warn("search",e);v=-1e9}
  finally{G=real}
  if(g.sim.rushSeen)ROLL_RUSH=true; // この手番に、起きたまま（突撃・迅速で）アクションできるキャラがいた → アクション先も試す
  return v;
}
// multi: 1つの案を、相手の手札の配り直しを変えて ROLL_K 回（既定3）試し、平均の点数で比べる（1回だと配り直しの運で点数が揺れ、良い案を選び損ねる）
// 2026-11-24 bench 4000戦（環境デッキ16）: 1回に対して 3回 54.1%（52.8〜55.4）、5回 54.3%（53.0〜55.7）→ 3回を既定に（5回は時間が1.5倍で差なし）
// roll6（T4 の速さの比べ用、既定オフ 12/04）: 試しの回数を10回→6回に（crn と組み合わせて「少ない回数でも同じ精度か」を測る。席ごとに切り替えられる）
const rollK=p=>window.ROLL_K||(ai2(p,"roll6")?6:ai2(p,"roll10")?10:3);
async function rolloutN(p,plan){
  if(!ai2(p,"multi"))return rollout(p,plan);
  const K=rollK(p); // roll10（既定オン 12/03、SeEd の育成メモ8章の1）: 配り直しを10回に。bench 1602戦 54.4%（52.4〜56.4）で3回に勝ち越し。1戦の計算時間は約1.8倍（headless 0.35→0.64秒、片側だけ10回のとき）
  let s=0;for(let k=0;k<K;k++)s+=await rollout(p,plan,k);
  return s/K}
// 試しの手番の終わり: 1回目（自分の手番）は相手の手番へ進め、2回目（相手の手番）はそこで止める
async function simTurnEnd(){if(G.sim.stage)return;G.sim.stage=1;await endTurn()}
// 対戦記録（rec.search）に、探索が各組み合わせに付けた点数を残す。疑問のある行動を後から調べる用（node tools/scores.js 記録.json）
function recSearch(p,tried,best){
  if(!G.rec)return;
  const label=pl=>[pl.play==="none"?"何も出さない":pl.play?(C({n:pl.play}).nm||pl.play):"今のCPU",pl.assist&&"アシスト先",pl.abFirst&&"能力先",pl.ab&&"能力:"+({none:"使わない",force:"全部使う"})[pl.ab],pl.act&&"アクション:"+({chara:"キャラ優先",case:"事件優先",stay:"しない"})[pl.act],pl.order&&"アクション先",pl.stance&&"構え:"+({defend:"守り",attack:"攻め"})[pl.stance],pl.keep===0&&"ガード役なし",pl.hint===false&&"ヒントなし"].filter(Boolean).join("+");
  (G.rec.search=G.rec.search||[]).push({t:G.turnNo,who:p.idx,pick:label(best||{}),plans:tried.map(([pl,v])=>[label(pl),Math.round(v)])});
  dl("search",{who:p.idx,pick:label(best||{}),plans:tried.map(([pl,v])=>[label(pl),Math.round(v)])});
}
// アクションの出し方（plan.act）。突撃・迅速で出たばかりでもアクションできるキャラ（x.fresh）の動かし方を変えて試す
//   chara: キャラへのアクションを優先（倒せる相手なら価値を問わず）、無ければ事件 / case: 事件へのアクションを優先 / stay: アクションしない（起こしたまま）
// 突撃は手札を出したあとに付くことが多く、手番のはじめにはわからない。そこで、まず出し方の組み合わせを試し、
// 試しの中で「出たばかりでアクションできるキャラ」がいたときだけ、いちばん良かった組み合わせにアクションの出し方を足して試す
const ACT_MODES=["chara","case","stay"];
const STANCES=["defend","attack"]; // 構え（plan.stance）: defend=抵抗する / attack=抵抗も警戒もしない。無し=今の判定のまま
let ROLL_RUSH=false;
// rushb の加点（アクションの出し方で突撃・迅速のキャラを動かす案に+400）。いちばん良かった案に何かを足して試すときも、同じ加点で比べる
//   （11/25 まで: 足した案には加点が無く、元の案が加点ありで比べられていたため、order・stance・keep2 はほぼ選ばれなかった）
const rushB=(p,pl)=>ai2(p,"fair")&&pl.act&&pl.act!=="stay"?(window.RUSH_BONUS??400):0;
// ucb（既定オン 12/03。bench 1602戦 52.9%（51.0〜54.7）で、同じ試行回数の均等配分に勝ち越し。SeEd の育成メモ6章・8章の3「ISMCTS」の第1段）: 案ごとに同じ回数（roll10 なら10回）試す代わりに、同じ合計回数を
//   UCB1（平均の高い案と、まだ試した回数の少ない案を優先）で配る。1回ごとに相手の手札を配り直すので、根だけの ISMCTS にあたる。
//   見込みのない案に使う回数を減らし、良さそうな案どうしの比べ合いに回数を回す。最後は平均で選ぶ（同点なら先の案＝今のCPUのまま）
async function ucbPlans(p,plans,bonus=()=>0,cap=Infinity){
  const K=rollK(p),N=Math.max(2*plans.length,K*Math.min(plans.length,cap)),n=plans.map(()=>0),s=plans.map(()=>0);
  const one=async i=>{s[i]+=await rollout(p,plans[i],n[i]);n[i]++};
  for(let i=0;i<plans.length;i++){await one(i);await one(i)} // まず各案2回
  for(let t=2*plans.length;t<N;t++){
    const m=s.map((x,i)=>x/n[i]+bonus(plans[i])),lo=Math.min(...m),hi=Math.max(...m),c=Math.max(1,hi-lo)*0.5;
    let bi=0,bu=-Infinity;for(let i=0;i<plans.length;i++){const u=m[i]+c*Math.sqrt(Math.log(t)/n[i]);if(u>bu){bu=u;bi=i}}
    await one(bi)}
  let best=null,bv=-Infinity;const tried=[];
  for(let i=0;i<plans.length;i++){const v=s[i]/n[i]+bonus(plans[i]);tried.push([plans[i],v]);if(v>bv){bv=v;best=plans[i]}}
  return {best,bv,tried}}
async function chooseTurnPlan(p){
  const plans=turnPlans(p);CRN_BASE=crnBase(p);
  let best=null,bv=-Infinity;
  const tried=[];ROLL_RUSH=false;
  const thr=ai2(p,"stance")?threatNext(p,opp(p)):null,danger=!!thr&&thr.lethal; // stance: 相手が次の手番で勝てそうな見込み（最大値）なら、構えも試す
  if(plans.length<=2){ // 選択肢は無いが、突撃キャラがいるか（と構えを試すか）だけ見る
    const v=danger?await rolloutN(p,plans[0]):await rollout(p,plans[0],0);if(!ROLL_RUSH&&!danger)return null;best=plans[0];bv=v;tried.push([best,v])}
  else if(ai2(p,"ucb")&&ai2(p,"multi")){const r=await ucbPlans(p,plans);for(const [pl,v] of r.tried)tried.push([pl,v]);best=r.best;bv=r.bv}
  else for(const pl of plans){const v=await rolloutN(p,pl);tried.push([pl,v]);if(v>bv){bv=v;best=pl}} // 同点なら先に試した方（今のCPUのまま）
  // ucb2（既定オン 12/03、ISMCTS の2段目。bench 1602戦 52.7%（50.9〜54.6）、1戦の計算時間は約1割増し）: 今は「いちばん良かった案」に後から行動の出し方（突撃の動かし方・アクション先の順・ガード役なし）を
  //   1つずつ足して比べている（貪欲）。代わりに、上位2つの案それぞれの下に出し方の組み合わせ（突撃の動かし方×行動順×ガード役）の枝を広げ、
//   全部の枝をまとめて UCB1 で試す（木の2段目）。試す回数の合計は「8つの枝を10回ずつ」まで
  let grown=false;
  if(ai2(p,"ucb2")&&ai2(p,"ucb")&&ai2(p,"multi")&&tried.length>1){
    const canOrder=ai2(p,"order")&&p.field.some(x=>x.st==="a"&&x!==p.partner&&(canAct(x,p,"chara")||canAct(x,p,"case")||canAct(x,p,"reason")));
    const tops=tried.slice().sort((a,b)=>b[1]-a[1]).slice(0,2).map(t=>t[0]),kids=[];
    const acts=ROLL_RUSH&&!(G.cfg.noAct&&G.cfg.noAct[p.idx])?ACT_MODES:[null],orders=canOrder?[null,"act"]:[null],keeps=ai2(p,"keep2")&&p.field.length>=3?[null,0]:[null];
    for(const b of tops)for(const act of acts)for(const order of orders)for(const keep of keeps){const pl={...b};
      if(act)pl.act=act;if(order)pl.order=order;if(keep!=null)pl.keep=keep;kids.push(pl)}
    if(kids.length>tops.length){const rb=pl=>pl.act&&pl.act!=="stay"?(window.RUSH_BONUS??400):0;
      const r=await ucbPlans(p,kids,rb,8);for(const t of r.tried)tried.push(t);best=r.best;bv=r.bv;grown=true}}
  if(!grown&&ROLL_RUSH&&!(G.cfg.noAct&&G.cfg.noAct[p.idx])){const b0=best;
    for(const act of ACT_MODES){const pl={...b0,act},v=await rolloutN(p,pl);tried.push([pl,v]);
      // rushb: 突撃・迅速で出たばかりのキャラを動かす手に加点する（SeEd: 突撃を付けても動かさないのは「付けること」で満足している。付けたなら動かす）
      const vv=act!=="stay"?v+(window.RUSH_BONUS??400):v;if(vv>bv){bv=vv;best=pl}}}
  // order（実験）: いちばん良かった案に「アクションを先にする」行動順を足して試す（場にアクションできるキャラがいるときだけ）
  if(!grown&&ai2(p,"order")&&best&&p.field.some(x=>x.st==="a"&&x!==p.partner&&(canAct(x,p,"chara")||canAct(x,p,"case")||canAct(x,p,"reason")))){
    const pl={...best,order:"act"},v=await rolloutN(p,pl)+rushB(p,pl);tried.push([pl,v]);if(v>bv){bv=v;best=pl}}
  // stance（実験）: いちばん良かった案に「守り」（全員で相手の事件を削る）と「攻め」（守りに入らない）の構えを足して試す。
  // 守りの発動条件（resist / threat2 / wary）を手書きの閾値で決めるのではなく、試して良い方を選ぶ（設計: notes/cpu-architecture-plan-2026-11-24.md の段階4）
  if(danger){const b0=best;
    for(const stance of STANCES){const pl={...b0,stance},v=await rolloutN(p,pl)+rushB(p,pl);tried.push([pl,v]);if(v>bv){bv=v;best=pl}}}
  // keep2（段階④、SeEd 11/25: ガード役は残したら偉いくらいで必須ではない。証拠が少ないなら守っても美味しくない）:
  //   現場3体以上（今のCPUはガード役を1体残す）なら、いちばん良かった案に「ガード役を残さない」を足して試す
  if(!grown&&ai2(p,"keep2")&&best&&p.field.length>=3){const pl={...best,keep:0},v=await rolloutN(p,pl)+rushB(p,pl);tried.push([pl,v]);if(v>bv){bv=v;best=pl}}
  recSearch(p,tried,best);
  G.searchN=(G.searchN||0)+1;if(best&&Object.keys(best).length)G.searchChanged=(G.searchChanged||0)+1;
  return best;
}

// ================= コンボ探し =================
// 試しの手番の中で、CPUの判断（カットイン・「はい／いいえ」・宣言能力）を1か所だけ変えてみる。
// 今のCPUのままの試しと点数を比べ、上がった変え方を集計する（window.COMBOS）
function explore(p,kind,opts,def,label){
  const s=G.sim;if(!s||!s.explore||p.idx!==s.planFor||G.turn!==p.idx&&kind!=="カットイン"||opts.length<2)return def;
  if(s.devs.length||Math.random()>s.explore)return def;
  const others=opts.map((_,i)=>i).filter(i=>i!==def);const i=others[Math.floor(Math.random()*others.length)];
  s.devs.push(`${kind}｜${label(opts[i])}`);return i;
}
async function simFrom(base,p,explore){
  const real=G;const g=structuredClone(base);g.sim={plan:{},planFor:p.idx,next:null,stage:0,explore,devs:[]};
  G=g;let v;
  try{await cpuTurn(g.P[p.idx]);if(g.sim.next)await g.sim.next;v=evalState(p.idx)}
  catch(e){console.warn("combo",e);v=null}
  finally{G=real}
  return {v,devs:g.sim.devs};
}
async function findCombos(p,M=12){
  const base=structuredClone({...G,rec:null,dlog:null,undo:[],ui:{mode:null}});for(const q of base.P)q.cpu=true;
  redealOpp(base.P[1-p.idx],p);
  const d0=await simFrom(base,p,0);if(d0.v==null)return;
  const T=window.COMBOS=window.COMBOS||{};
  for(let i=0;i<M;i++){const r=await simFrom(base,p,0.35);if(r.v==null||r.devs.length!==1)continue;
    const k=r.devs[0],g=Math.max(-2000,Math.min(2000,r.v-d0.v)),t=T[k]=T[k]||{n:0,sum:0,up:0};t.n++;t.sum+=g;if(g>0)t.up++}
}
