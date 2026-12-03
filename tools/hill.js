// 盤面の点数の重み（js/search.js の EVAL_W0）を山登り法で調整する道具（SeEd の育成メモ8章の5「重みの更新を自動化する」）。
// 使い方: node tools/hill.js [組数=400] [--keys hand,file,...] [--rounds 1] [--seed 3] [--factor 1.5]
//   1つの重みを ×factor と ÷factor に変えたCPU(A)を、既定の重みのCPU(B)と bench（ペア比較）で戦わせる。
//   これまでに採った変更はすべて A に入れたまま次の重みを試す（Bはいつも既定）。A の勝率が「今までの最高＋1%」を超え、95%の幅の下が50%を超えたら採る。
//   乱数（seed）は本測定（seed 1）と分ける。最後に採った重みの組を表示するので、cycle.js run "-w:hand=18,-w:lp=30" のように本測定で確かめてから既定にする。
// 結果は bench-results/hill-日付.json に、試した全部（重み・勝率・幅）を残す（消さない）。
"use strict";
const {spawnSync}=require("child_process"),fs=require("fs"),path=require("path");
const ROOT=path.resolve(__dirname,"..");
const W0={ev:60,sol:40,win:300,hand:12,file:6,lv:8,ap:4,lp:25,act:15}; // js/search.js の EVAL_W0 と同じにしておく
const a=process.argv.slice(2),opt={pairs:400,keys:Object.keys(W0).filter(k=>k!=="win"),rounds:1,seed:3,factor:1.5};
for(let i=0;i<a.length;i++){const x=a[i];
  if(x==="--keys")opt.keys=a[++i].split(",");else if(x==="--rounds")opt.rounds=+a[++i];else if(x==="--seed")opt.seed=+a[++i];
  else if(x==="--factor")opt.factor=+a[++i];else if(/^\d+$/.test(x))opt.pairs=+x;else{console.error("不明な引数: "+x);process.exit(1)}}
const src=fs.readFileSync(path.join(ROOT,"js/search.js"),"utf8").match(/const EVAL_W0=(\{[^}]*\})/);
if(!src||JSON.stringify(Function("return "+src[1])())!==JSON.stringify(W0)){console.error("tools/hill.js の W0 が js/search.js の EVAL_W0 と違う。合わせてから回す");process.exit(1)}
const flagOf=w=>Object.entries(w).filter(([k,v])=>v!==W0[k]).map(([k,v])=>`-w:${k}=${v}`).join(",")||"none";
function bench(w){const args=[path.join(__dirname,"bench.js"),flagOf(w),String(opt.pairs),"--seed",String(opt.seed),"--decks","env","--full"];
  const r=spawnSync("node",args,{cwd:ROOT,encoding:"utf8",maxBuffer:1<<28,stdio:["ignore","pipe","ignore"]});
  if(r.status)throw new Error("bench が失敗しました");const s=r.stdout;return JSON.parse(s.slice(s.indexOf("{"),s.lastIndexOf("}")+1))}
const round=v=>Math.round(v*100)/100;
let cur={...W0},best=50;const tried=[];
for(let r=0;r<opt.rounds;r++)for(const k of opt.keys)for(const f of [opt.factor,1/opt.factor]){
  const w={...cur,[k]:round(cur[k]*f)};const j=bench(w);
  const ok=j.winA>best+1&&j.ci95[0]>50;tried.push({round:r,key:k,value:w[k],flag:flagOf(w),winA:j.winA,ci95:j.ci95,games:j.games,take:ok});
  console.log(`${k} ${cur[k]}→${w[k]}: ${j.winA}%（${j.ci95[0]}〜${j.ci95[1]}） ${ok?"採る":"採らない"}`);
  if(ok){cur=w;best=j.winA;break}}
const out={date:new Date().toISOString(),opt,start:W0,result:cur,flag:flagOf(cur),best,tried};
const dir=path.join(ROOT,"bench-results");fs.mkdirSync(dir,{recursive:true});
const file=path.join(dir,`hill-${out.date.slice(0,10)}-seed${opt.seed}.json`);fs.writeFileSync(file,JSON.stringify(out,null,1)+"\n");
console.log(`結果: ${out.flag}（既定に対して ${best}%）。保存: ${path.relative(ROOT,file)}`);
console.log(out.flag==="none"?"採った変更なし":`本測定: node tools/cycle.js run "${out.flag}" --log "仮説" "変更"`);
