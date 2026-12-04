// CPUの改良を測る道具（ペア比較・並列・誤差幅つき）。設計: notes/cpu-architecture-plan-2026-11-24.md（プロジェクト共有フォルダ）
// 使い方: node tools/bench.js 機能 [組数] [オプション]
//   機能: +x=既定オフの x をオンにしたCPU / -x=既定オンの x をオフにしたCPU / カンマで複数（+threat2,-fin2） / none=同じCPU同士（自己点検）
//   組数: 既定 1000（1組=4戦なので4000戦。BENCH_PAIR2=1 のときは1組=2戦）
//   --decks env|all|preset  デッキ群（既定 env: 環境デッキ分類＝勝率上位15＋DECK_ENV_EXTRA）
//   --deck 名前  デッキ別CPU用（段階⑤）: 1組＝「そのデッキを新CPU(A)が使う試合」と「同じ配り・同じ乱数・同じ席で既定のCPU(B)が使う試合」。
//               相手は --decks の群から。A勝率＝(Aでの勝ち＋(1−Bでの勝ち))/2 なので、50%なら差なし。winRaw に A・B それぞれの素の勝率
//   --seed N  --jobs N（並列数、既定はCPUコア数）  --nosearch（探索なし。速いが本番と違う）  --full（途中打ち切りをしない）
// 仕組み: 1組ごとに、デッキ2つ・乱数を決め、先攻を席0・席1に固定した2通り × 新CPU(A)が席0・席1の2通り＝4戦を同じ乱数で行う（デッキ・先攻後攻・引きの運が打ち消し合う）。
//   A と B（既定のCPU）が同じなら、先攻が同じ2戦は同じ試合になり、必ず2勝2敗になる（none で確かめられる）。BENCH_PAIR2=1 で以前の1組2戦（先攻は乱数）
// 途中経過: 約10%ごとに標準エラーへ（戦数・経過・残りの目安・暫定勝率）。例: node tools/bench.js +x 2000 >結果.json 2>進捗.txt
// 出力: Aの勝率と95%の幅、判定（採用候補 / 悪化 / 判定できず）。幅は組ごとの点（2勝=1、1勝1敗=0.5、2敗=0）のばらつきから出す
"use strict";
const os=require("os"),path=require("path"),{fork}=require("child_process");

function parseArgs(argv){
  const o={stop:"sprt",p1:0.52,h0:true,flag:argv[0],pairs:process.env.BENCH_PAIR2?2000:1000,decks:"env",seed:1,jobs:os.cpus().length,search:true,early:true,deck:null};
  for(let i=1;i<argv.length;i++){const a=argv[i];
    if(a==="--decks")o.decks=argv[++i];else if(a==="--deck")o.deck=argv[++i];else if(a==="--seed")o.seed=+argv[++i];else if(a==="--jobs")o.jobs=+argv[++i];
    else if(a==="--nosearch")o.search=false;else if(a==="--full")o.early=false;
    else if(a==="--stop")o.stop=argv[++i];else if(a==="--p1")o.p1=+argv[++i];else if(a==="--sprt-h0")o.h0=true;else if(a==="--no-h0")o.h0=false;else if(/^\d+$/.test(a))o.pairs=+a;else throw new Error("不明な引数: "+a)}
  if(!o.flag)throw new Error("機能を指定してください（例: +threat2 / -fin2 / none）");
  return o}
// 機能の指定 → A の席の AI_OFF（既定 AI_OFF0 から足し引き）
function offFor(spec,AI_OFF0){
  if(spec==="none")return [...AI_OFF0];
  let off=[...AI_OFF0];
  for(const s of spec.split(",")){const f=s.slice(1);
    if(s[0]==="+")off=off.filter(x=>x!==f);else if(s[0]==="-"){if(!off.includes(f))off.push(f)}else throw new Error("機能は + か - を付ける: "+s)}
  return off}
function deckPool(w,kind){
  const pre=w.ev("PRESETS"),env=w.ENV_DECKS.decks,all=[...pre,...env];
  if(kind==="preset")return pre;if(kind==="seed")return pre.filter(d=>/^(SeEd青白|白（X3zM3U7m）)/.test(d.name)); // SeEdが使うデッキ2つ
  if(kind==="all")return all;
  if(kind==="env"){const wr=w.ev("DECK_WR"),extra=w.ev("DECK_ENV_EXTRA");
    const top=Object.keys(wr).sort((a,b)=>wr[b]-wr[a]).slice(0,15);
    return [...top,...extra].map(n=>all.find(d=>d.name===n)).filter(Boolean)}
  throw new Error("--decks は env / all / preset")}

// ---- 子プロセス: 組 [from,to) を回し、1組ごとに結果を親へ送る ----
// 行動の回数（席ごと、ログの行から数える）と、探索が選んだ案に入っていた項目（ガード役なし・構え・アクションの出し方など）も数える
const ACT_RE=[["assist",/^. はアシスト/],["hint",/^. はネクストヒント/],["reason",/^. の .+ が推理（LP/],["caseAct",/^. の .+がアクション → 事件$/],["charaAct",/^. の .+がアクション → (?!事件$)/],["play",/^. は .+を登場させた|^. はイベント/],["disguise",/^. は .+ を .+ に変装/],["cutin",/^. はカットイン /]];
async function worker({flag,from,to,decks,seed,search,deck}){
  const H=require("./headless");
  const w=H.load({seed,init:{AI_OFF:[],...Object.fromEntries(["ROLL_K"].filter(k=>process.env[k]!=null).map(k=>[k,+process.env[k]])),...(process.env.HEI_W?{HEI_W:JSON.parse(process.env.HEI_W)}:{})}}); // HEI_W: 白緑専用CPUの重み（+heiW の席だけ。tools/hei_tune.js） // ROLL_K=5 などで探索の試行回数（multi）を変えて測れる
  const OPP_ON=(process.env.BENCH_OPP||"").split(",").filter(Boolean); // --deck のとき相手席だけ入れる既定オフの機能（例 BENCH_OPP=holdMis。人らしい相手を作る実験用）
  const AI_OFF0=w.ev("AI_OFF0"),offA=offFor(flag,AI_OFF0),pool=deckPool(w,decks);
  const me=deck?[...w.ev("PRESETS"),...w.ENV_DECKS.decks].find(d=>d.name===deck):null;if(deck&&!me)throw new Error("デッキが見つからない: "+deck);
  let st=null; // 今の試合の席ごとの数
  const log0=w.log;w.log=(m,c)=>{const g=w.__G();if(st&&g&&!g.sim&&typeof m==="string"){const k=m[0]==="A"?0:m[0]==="B"?1:-1;if(k>=0)for(const [n,re] of ACT_RE)if(re.test(m))st[k][n]=(st[k][n]||0)+1}return log0(m,c)};
  const ctp=w.chooseTurnPlan;w.chooseTurnPlan=async function(p){const pl=await ctp.apply(this,arguments);const g=w.__G();
    if(st&&g&&!g.sim){const t=st[p.idx];t.turns=(t.turns||0)+1;if(pl)for(const [k,v] of Object.entries(pl))if(v!=null&&k!=="combo"){const key="plan_"+k+(typeof v==="string"?(k==="play"&&v!=="none"?"":":"+v):v===false?":off":v===0?":0":"");t[key]=(t[key]||0)+1}}return pl};
  // pick_diff: 札を選ぶ場面（pickCards）で、新CPUと既定CPUの点数なら選ぶ札が違った回数。点数だけ変える案（aiCardValue など）は探索の案（plan_x）に出ないので、こちらで頻度を見る
  //   選び方の関数（ai）をもう一方の設定でも1回呼んで比べるだけ（乱数は使わないので対戦は変わらない。check の1勝1敗で確かめる）
  const offB=[...AI_OFF0],same=offA.length===offB.length&&offA.every(x=>offB.includes(x));
  if(!same){const pc=w.pickCards;w.pickCards=function(p,title,body,cards,o){const g=w.__G();
    if(st&&g&&!g.sim&&p&&p.cpu&&o&&typeof o.ai==="function"&&cards&&cards.length>1){
      const xs=o.can?cards.filter(o.can):cards,mx=o.max==null?1:o.max,ao=g.cfg.aiOff,cur=ao&&ao[p.idx];
      if(cur&&xs.length>1){const nm=r=>(r||[]).slice(0,mx).map(y=>w.C(y).nm).sort().join("|");
        try{const a=nm(o.ai(xs));ao[p.idx]=cur===offA?offB:offA;const b=nm(o.ai(xs));if(a!==b){const t=st[p.idx];t.pick_diff=(t.pick_diff||0)+1}}
        catch(e){}finally{ao[p.idx]=cur}}}
    return pc.apply(this,arguments)}}
  // 1組の試合: 先攻を席0・席1に固定して入れ替え（T3、12/04）× 新旧CPUの席の入れ替え ＝ 4戦。BENCH_PAIR2=1 で今までの2戦（先攻は乱数）
  const FIRSTS=process.env.BENCH_PAIR2?["rand"]:[0,1];
  for(let i=from;i<to;i++){
    const s=(seed*1000003+i*7919)>>>0;
    w.reseed(s);const a=Math.floor(w.rnd()*pool.length),b=Math.floor(w.rnd()*pool.length);
    const da=w.parseDeckText(pool[a].text),db=w.parseDeckText(pool[b].text);
    const r={i,da:pool[a].name,db:pool[b].name,g:[]};
    if(me){const seat=i%2,dm=w.parseDeckText(me.text);r.da=me.name;r.db=pool[b].name;
      for(const first of FIRSTS)for(const useA of [1,0]){const off=[];off[seat]=useA?offA:[...AI_OFF0];off[1-seat]=AI_OFF0.filter(x=>!OPP_ON.includes(x));
        const ds=[];ds[seat]=structuredClone(dm);ds[1-seat]=structuredClone(db);
        w.reseed(s+1);st=[{},{}];
        try{const {winner,turns}=await H.play(w,{decks:ds,search:[search,search],aiOff:off,first});const win=winner===null?0.5:winner===seat?1:0;
          r.g.push({a:useA?win:1-win,raw:win,useA,turns,sa:useA?st[seat]:st[1-seat],sb:useA?st[1-seat]:st[seat]})}
        catch(e){r.g.push({a:0.5,err:String(e).slice(0,120)})}}
      st=null;process.send({row:r});continue}
    for(const first of FIRSTS)for(const seatA of [0,1]){
      const off=[];off[seatA]=offA;off[1-seatA]=[...AI_OFF0];
      w.reseed(s+1);st=[{},{}];
      try{const {winner,turns}=await H.play(w,{decks:[structuredClone(da),structuredClone(db)],search:[search,search],aiOff:off,first});
        r.g.push({a:winner===null?0.5:winner===seatA?1:0,turns,sa:st[seatA],sb:st[1-seatA]})}
      catch(e){r.g.push({a:0.5,err:String(e).slice(0,120)})}}
    st=null;process.send({row:r})}
  process.send({done:1})}

// 1戦あたりの行動回数と、探索が選んだ案の項目の回数（A=新CPU、B=既定のCPU）。plan_keep: ガード役なし、plan_stance:defend など
function perGame(rows){const A={},B={};let n=0;
  for(const r of rows)for(const g of r.g){if(g.err||!g.sa)continue;n++;for(const [t,s] of [[A,g.sa],[B,g.sb]])for(const [k,v] of Object.entries(s))t[k]=(t[k]||0)+v}
  const keys=[...new Set([...Object.keys(A),...Object.keys(B)])].sort();
  return Object.fromEntries(keys.map(k=>[k,{A:+((A[k]||0)/Math.max(1,n)).toFixed(2),B:+((B[k]||0)/Math.max(1,n)).toFixed(2)}]))}
function summarize(o,rows,ms){
  const pt=r=>r.g.reduce((x,g)=>x+g.a,0)/r.g.length; // 組の点＝組の中の新CPUの勝率（4戦の組なら 0,0.25,…,1）
  const n=rows.length,sc=rows.map(pt);
  const mean=sc.reduce((x,y)=>x+y,0)/n,sd=Math.sqrt(sc.reduce((x,y)=>x+(y-mean)**2,0)/Math.max(1,n-1)),half=1.96*sd/Math.sqrt(n);
  const split=sc.filter(v=>v===0.5).length,errs=rows.reduce((x,r)=>x+r.g.filter(g=>g.err).length,0);
  const lo=(mean-half)*100,hi=(mean+half)*100;
  const verdict=lo>50?"採用候補（50%より上）":hi<50?"悪化（50%より下）":"判定できず（差は誤差の範囲）";
  const byDeck={};for(const r of rows){const v=pt(r);for(const d of [o.deck?r.db:r.da]){const t=byDeck[d]=byDeck[d]||{n:0,s:0};t.n++;t.s+=v}}
  const rawOf=ua=>{let s=0,k=0;for(const r of rows)for(const g of r.g)if(g.useA===ua){s+=g.raw??0.5;k++}return +(s/Math.max(1,k)*100).toFixed(1)};
  const raw=o.deck?{A:rawOf(1),B:rawOf(0)}:undefined;
  const games=rows.reduce((x,r)=>x+r.g.length,0);
  return {flag:o.flag,deck:o.deck||undefined,winRaw:raw,decks:o.decks,seed:o.seed,search:o.search,pairs:n,games,perPair:rows.length?rows[0].g.length:0,sdPair:+sd.toFixed(4),winA:+(mean*100).toFixed(1),ci95:[+lo.toFixed(1),+hi.toFixed(1)],
    verdict,splitPairs:split,errors:errs,sec:Math.round(ms/1000),
    avgTurns:+(rows.reduce((x,r)=>x+r.g.reduce((y,g)=>y+(g.turns||0),0),0)/Math.max(1,games)).toFixed(1),
    perGame:perGame(rows),
    byDeckA:Object.fromEntries(Object.entries(byDeck).sort((a,b)=>b[1].n-a[1].n).map(([k,t])=>[k,+(t.s/t.n*100).toFixed(0)+"%/"+t.n]))}}

async function main(){
  const o=parseArgs(process.argv.slice(2));const t0=Date.now();
  const J=Math.max(1,Math.min(o.jobs,o.pairs)),per=Math.ceil(o.pairs/J);
  const rows=[],kids=[];let next=0,stop=null;const step=Math.max(1,Math.round(o.pairs/10));
  const stat=()=>{const n=rows.length,sc=rows.map(r=>r.g.reduce((x,g)=>x+g.a,0)/r.g.length),m=sc.reduce((x,y)=>x+y,0)/n,sd=Math.sqrt(sc.reduce((x,y)=>x+(y-m)**2,0)/Math.max(1,n-1));return {n,m,sd}};
  // 途中経過（標準エラーに約10%ごと。結果のJSONは標準出力なので混ざらない）と、途中打ち切り（--full で無効）:
  //   4割以上終わった時点で、99%の幅でも50%をまたがない → 結論が出たので止める（差が小さいときは最後まで回す）
  // SPRT（T5、12/04。SeEd の決定: 打ち切りだけ SPRT、採否は今まで通り95%の幅）。--stop old で以前の打ち切り
  //   単位は1組の点（0〜1）。正規近似の SPRT: H0 平均0.5 / H1 平均p1、分散は組の点の標本分散。LLR=(p1−0.5)/σ²×Σ(x−(0.5+p1)/2)
  //   境界 ±ln(0.95/0.05)=±2.94（α=β=0.05）。1組ごとに見てよい（何度のぞいても誤りの確率が保たれる）。最低でも1割の組は回す（考察の材料を残す、SeEd 11/25）
  //   良くなる側（H1 平均p1）と悪くなる側（H1' 平均1−p1）の2本を並べて見る。どちらかの上の境界 → 打ち切り（その向きに p1 ほどの差がある見込み）。
  //   両側の下の境界（「p1ほどの差は無い」）でも止める（SeEd 12/04 の決定。11/25 の「差が出そうにないでは止めない」を置き換え）。--no-h0 で止めない
  const sprt=()=>{const {n,m,sd}=stat();if(n<Math.max(20,o.pairs*0.1)||n>=o.pairs||stop)return;const v=Math.max(sd*sd,1e-4),A=Math.log(0.95/0.05);
    const up=(o.p1-0.5)/v*n*(m-(0.5+o.p1)/2),dn=(0.5-o.p1)/v*n*(m-(1.5-o.p1)/2),P=(o.p1*100).toFixed(1);
    if(up>=A)stop=`SPRTで打ち切り（${n}組の時点でLLR ${up.toFixed(2)}≥${A.toFixed(2)}: 勝率${P}%ほどの改善がある見込み）`;
    else if(dn>=A)stop=`SPRTで打ち切り（${n}組の時点で悪化側のLLR ${dn.toFixed(2)}≥${A.toFixed(2)}: 勝率${(100-P).toFixed(1)}%ほどの悪化がある見込み）`;
    else if(o.h0&&up<=-A&&dn<=-A)stop=`SPRTで打ち切り（${n}組の時点で両側のLLRが${(-A).toFixed(2)}以下: ±${(P-50).toFixed(1)}%ほどの差は無い見込み。小さな差まで否定するものではない）`;
    if(stop){console.error(stop);for(const c of kids)c.kill()}};
  const check=()=>{if(o.early&&o.stop==="sprt")sprt();const {n,m,sd}=stat();if(n<next&&n<o.pairs)return;next=n+step;const sec=(Date.now()-t0)/1000,left=sec/n*(o.pairs-n);
    const gp=process.env.BENCH_PAIR2?2:4;console.error(`進捗 ${n*gp}/${o.pairs*gp}戦（${Math.round(n/o.pairs*100)}%） 経過${Math.round(sec/60)}分 残り約${Math.round(left/60)}分 暫定A勝率${(m*100).toFixed(1)}%`);
    if(!o.early||o.stop!=="old"||n>=o.pairs||stop)return;const se=sd/Math.sqrt(n),d=Math.abs(m-0.5);
    // SeEd 11/25: 明らかな結果なら打ち切ってよい。ただし考察ができなくなるほど減らさない → 4割（2000組なら1600戦）は必ず回し、「差が出そうにない」では止めない
    if(n>=o.pairs*0.1&&d>=0.1&&d>2.58*se)stop=`差が大きいので打ち切って考察へ（${n}組の時点で勝率が10%以上離れている）`; // SeEd 11/25: 勝率が10%近く下がった時点でとりあえず考察
    else if(n>=o.pairs*0.4&&d>2.58*se)stop=`結論が出たので打ち切り（${n}組の時点で99%の幅が50%をまたがない）`;
    if(stop){console.error(stop);for(const c of kids)c.kill()}};
  await Promise.all(Array.from({length:J},(_,j)=>new Promise((res,rej)=>{
    const from=j*per,to=Math.min(o.pairs,from+per);if(from>=to)return res();
    const c=fork(__filename,["--worker"],{stdio:["ignore","ignore","inherit","ipc"]});kids.push(c);
    c.on("message",m=>{if(m.row){if(!stop){rows.push(m.row);check()}}else if(m.done){res();c.kill()}});
    c.on("error",rej);c.on("exit",code=>{if(stop||!code)res();else rej(new Error("worker exit "+code))});
    c.send({flag:o.flag,from,to,decks:o.decks,seed:o.seed,search:o.search,deck:o.deck})})));
  const order=rows.map(r=>+(r.g.reduce((x,g)=>x+g.a,0)/r.g.length).toFixed(3)); // 届いた順の組の点（あとで打ち切り方を再生して比べる用、tools/sprt_replay.js）
  rows.sort((a,b)=>a.i-b.i);
  const s=summarize(o,rows,Date.now()-t0);if(stop)s.stopped=stop;s.stopRule=o.early?(o.stop==="sprt"?`sprt p1=${o.p1}${o.h0?" h0":""}`:"old"):"full";s.pairScores=order;
  console.log(JSON.stringify(s,null,1));
  if(o.flag==="none"&&s.splitPairs!==s.pairs)console.log("注意: 同じCPU同士なのに1勝1敗でない組がある（乱数がずれている）");
}
if(require.main!==module){} // tools/deck_data.js などから部品（offFor・deckPool）だけ読むとき
else if(process.argv[2]==="--worker")process.on("message",m=>{worker(m)});
else main().catch(e=>{console.error(e.message);process.exit(1)});
module.exports={offFor,parseArgs,deckPool};
