// 打ち切り方の比べ直し（T5、12/04）: 過去の bench 結果で「SPRT ならどこで止まったか」を、今の打ち切り（old）と比べる
// node tools/sprt_replay.js [p1,...]   例: node tools/sprt_replay.js 0.52,0.525,0.53
// 過去の結果（bench-results/*.json）には組ごとの点が残っていない（12/04 から pairScores として残す）。
//   無い結果は、最終の勝率と95%の幅（から出した組の点の標準偏差）に合う1組2戦の点（0 / 0.5 / 1）をくじで作り、200回まねて平均する（推定）
//   pairScores がある結果は、その並びそのままで再生する（確認済みの値）
"use strict";
const fs=require("fs"),path=require("path");
const DIR=path.join(__dirname,"..","bench-results");
const P1=(process.argv[2]||"0.52,0.525,0.53").split(",").map(Number);
const A=Math.log(0.95/0.05);
let seed=12345;const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
// 今の打ち切り（bench.js の --stop old）。返り値: 止まった組数と理由
function oldRule(xs,N){let s=0,s2=0;const step=Math.max(1,Math.round(N/10));
  for(let n=1;n<=xs.length;n++){const x=xs[n-1];s+=x;s2+=x*x;if(n%step&&n<N)continue;if(n>=N)break;
    const m=s/n,sd=Math.sqrt(Math.max(0,(s2-n*m*m)/Math.max(1,n-1))),se=sd/Math.sqrt(n),d=Math.abs(m-0.5);
    if(n>=N*0.1&&d>=0.1&&d>2.58*se)return {n,why:"大差"};if(n>=N*0.4&&d>2.58*se)return {n,why:m>0.5?"上":"下"}}
  return {n:Math.min(N,xs.length),why:"最後まで"}}
function sprtRule(xs,N,p1,h0){let s=0,s2=0;
  for(let n=1;n<=xs.length;n++){const x=xs[n-1];s+=x;s2+=x*x;if(n>=N)break;if(n<Math.max(20,N*0.1))continue;
    const m=s/n,v=Math.max((s2-n*m*m)/Math.max(1,n-1),1e-4),up=(p1-0.5)/v*n*(m-(0.5+p1)/2),dn=(0.5-p1)/v*n*(m-(1.5-p1)/2);
    if(up>=A)return {n,why:"改善"};if(dn>=A)return {n,why:"悪化"};if(h0&&up<=-A&&dn<=-A)return {n,why:"差なし"}}
  return {n:Math.min(N,xs.length),why:"最後まで"}}
// 1組2戦の点を、平均 m・標準偏差 sd に合わせてくじで作る
function synth(m,sd,N){const d=2*m-1,v=sd*sd,s=Math.min(1,Math.max(Math.abs(d),4*(v+m*m-0.25-0.5*d)));const a=(s+d)/2,b=(s-d)/2;
  return Array.from({length:N},()=>{const r=rnd();return r<a?1:r<a+b?0:0.5})}
const files=fs.readdirSync(DIR).filter(f=>f.endsWith(".json")).sort();
const out=[];
for(const f of files){let j;try{j=JSON.parse(fs.readFileSync(path.join(DIR,f),"utf8"))}catch(e){continue}
  if(j.winA==null||!j.ci95)continue;
  const per=j.perPair||2,N=j.pairs&&j.stopped?Math.round((j.games<=4000?4000:j.games)/per):j.pairs; // 打ち切った結果は、本来の組数（4000戦）で再生
  const m=j.winA/100,sd=(j.ci95[1]-j.ci95[0])/100/2/1.96*Math.sqrt(j.pairs);
  const runs=j.pairScores?[j.pairScores]:Array.from({length:200},()=>synth(m,sd,N));
  const row={f,winA:j.winA,ci:j.ci95.join("〜"),verdict:(j.verdict||"").slice(0,6),games:j.games,exact:!!j.pairScores};
  const avg=(rule)=>{let n=0;const why={};for(const xs of runs){const r=rule(xs);n+=r.n;why[r.why]=(why[r.why]||0)+1}
    return {games:Math.round(n/runs.length*per),why:Object.entries(why).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k}${Math.round(v/runs.length*100)}%`).join(" ")}};
  row.old=avg(xs=>oldRule(xs,N));
  for(const p1 of P1){row["sprt"+p1]=avg(xs=>sprtRule(xs,N,p1,false));row["sprt"+p1+"h0"]=avg(xs=>sprtRule(xs,N,p1,true))}
  out.push(row)}
// 表
const cols=["old",...P1.flatMap(p=>["sprt"+p,"sprt"+p+"h0"])];
console.log("| 結果 | 勝率（95%の幅） | 判定 | 実際の戦数 | "+cols.join(" | ")+" |");
console.log("|"+"---|".repeat(4+cols.length));
for(const r of out)console.log(`| ${r.f.replace(/\.json$/,"")}${r.exact?"":"（推定）"} | ${r.winA}%（${r.ci}） | ${r.verdict} | ${r.games} | `+cols.map(c=>`${r[c].games}戦 ${r[c].why}`).join(" | ")+" |");
const tot=c=>out.reduce((x,r)=>x+r[c].games,0);
console.log("\n合計の戦数: "+cols.map(c=>`${c} ${tot(c)}`).join(" / "));
