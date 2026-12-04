// 白緑専用CPU（js/deckcpu/hei.js）の「キャラへのアクション」の重みを、自己対戦（モンテカルロ）の勝率で山登りして調整する道具。
// 使い方: node tools/hei_tune.js [--deck 名前] [--pairs 200] [--rounds 3] [--seed 1] [--log 出力.jsonl]
//   重み（th・wl・s8・rk、意味は hei.js の W0）を1つずつ ±刻み で動かし、tools/bench.js +heiW（新CPU＝その重み、旧CPU＝今の既定の重み）で測る。
//   同じ seed なら同じ配り・同じ席なので、重みだけの差が比べやすい（共通乱数）。今の最良より1ポイント以上高ければ進む（座標ごとの山登り）。
//   少ない戦数なので当たりを引きやすい。最後に残った重みは、別の seed で cycle.js run（4000戦）して確かめてから既定にする。
"use strict";
const {spawnSync}=require("child_process"),fs=require("fs"),path=require("path");
const o={deck:"白緑A（WAteWH2uV）",pairs:200,rounds:3,seed:1,log:null};
const a=process.argv.slice(2);
for(let i=0;i<a.length;i++){const k=a[i];
  if(k==="--deck")o.deck=a[++i];else if(k==="--pairs")o.pairs=+a[++i];else if(k==="--rounds")o.rounds=+a[++i];else if(k==="--seed")o.seed=+a[++i];else if(k==="--log")o.log=a[++i]}
const W0={th:-1,wl:10,s8:1,rk:0};                       // hei.js の既定と同じ
const STEP={th:[5,10],wl:[5,-5],s8:[-1],rk:[5,10]};      // 試す動かし方（今の値に足す）
const LIM={th:[-1,40],wl:[0,30],s8:[0,1],rk:[0,40]};
const clamp=(k,v)=>Math.min(LIM[k][1],Math.max(LIM[k][0],v));
function evalW(w){
  const r=spawnSync("node",[path.join(__dirname,"bench.js"),"+heiW",String(o.pairs),"--seed",String(o.seed),"--decks","env","--deck",o.deck,"--full"],
    {env:{...process.env,HEI_W:JSON.stringify(w)},encoding:"utf8",maxBuffer:1<<28,stdio:["ignore","pipe","ignore"]});
  const s=r.stdout,j=JSON.parse(s.slice(s.indexOf("{"),s.lastIndexOf("}")+1));
  const row={t:new Date().toISOString(),w,winA:j.winA,ci:j.ci95,games:j.games};if(o.log)fs.appendFileSync(o.log,JSON.stringify(row)+"\n");
  console.log(JSON.stringify(row));return row}
let best={w:{...W0},r:{winA:50,ci:[50,50]}}; // 既定どうしは必ず50%（同じCPU）
const seen=new Set([JSON.stringify(W0)]);
for(let round=1;round<=o.rounds;round++){
  let moved=false;
  for(const k of Object.keys(STEP))for(const d of STEP[k]){
    const w={...best.w,[k]:clamp(k,best.w[k]+d)},key=JSON.stringify(w);if(seen.has(key))continue;seen.add(key);
    const r=evalW(w);
    if(r.winA>best.r.winA+1){best={w,r};moved=true;console.log("→ 更新",key,r.winA)}}
  if(!moved)break}
console.log("最終",JSON.stringify(best.w),best.r.winA,best.r.ci);
