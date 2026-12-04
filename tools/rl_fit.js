// 強化学習（評価の学習）: tools/rl_collect.js の自己対戦データから、盤面の項目 → 勝ったか を当てるロジスティック回帰を学習する（12/04、スイッチ rlEval）。
// 使い方: node tools/rl_fit.js 出力.json データ1.jsonl [データ2.jsonl ...] [--l2 1]
//   ラベル: その盤面の「次に動く側」が最後に勝ったら1、負けたら0（決着しなかった試合は使わない）＝モンテカルロ回帰。
//   5戦に1戦（番号 i%5==0）は学習に使わず、当たり具合の確認に使う。比べる相手は「今の手調整の点数（evalState）だけで当てる式」。
//   出力の scale: 学習した対数オッズ×scale が、今の点数と同じばらつきになる倍率（突撃の加点400などと釣り合わせるため）
"use strict";
const fs=require("fs");
const a=process.argv.slice(2),out=a[0],files=[];let l2=1;
let drop=[];for(let i=1;i<a.length;i++){if(a[i]==="--l2")l2=+a[++i];else if(a[i]==="--drop")drop=a[++i].split(",");else if(!["--nodeck","--sym","--base"].includes(a[i]))files.push(a[i])}
if(!out||!files.length){console.error("使い方: node tools/rl_fit.js 出力.json データ.jsonl ...");process.exit(1)}
const KEYS=["ev","evLeft","solved","ready","near","hand","file","deckLow","field","lv","ap","lp","act","rush","bullet","misread","partner"];
const names=[...KEYS.map(k=>"自分."+k),...KEYS.map(k=>"相手."+k)];
const tr=[],te=[];let games=0;
for(const f of files)for(const l of fs.readFileSync(f,"utf8").split("\n")){if(!l)continue;const g=JSON.parse(l);if(g.err||g.winner==null)continue;games++;
  for(const r of g.rows){const [me,turn,hv,...x]=r;(g.i%5===0?te:tr).push({x,y:g.winner===me?1:0,hv,turn,dm:me?g.db:g.da,dop:me?g.da:g.db})}}
// --sym: 自分と相手の同じ項目は同じ重み（符号は逆）にする＝差（自分−相手）で学習する。ターンが進むと両方増える項目（FILEなど）が「時間の目印」になって変な重みが付くのを防ぐ
const sym=a.includes("--sym");
if(sym)for(const f of [tr,te])for(const s of f){const h=s.x.length/2;s.x=s.x.slice(0,h).map((v,i)=>v-s.x[h+i]).concat(Array(h).fill(0))}
const D=names.length;
// --drop 自分.act,相手.misread のように、使わない項目は0にして学習する（その重みは0になる）。自分の手番が来れば起きる「起きているか」など、方針の癖と勝敗がたまたま重なる項目を外す実験用
const dropI=drop.map(k=>{const i=names.indexOf(k);if(i<0)throw new Error("不明な項目: "+k);return i});for(const s of [...tr,...te])for(const i of dropI)s.x[i]=0;
// 標準化してから IRLS（ニュートン法）。L2 は標準化した重みにかける
const mu=Array(D).fill(0),sd=Array(D).fill(0);
for(const s of tr)s.x.forEach((v,i)=>mu[i]+=v/tr.length);for(const s of tr)s.x.forEach((v,i)=>sd[i]+=(v-mu[i])**2/tr.length);
for(let i=0;i<D;i++)sd[i]=Math.sqrt(sd[i])||1;
// デッキの強さの差（そのデッキだと勝ちやすい）を項目の重みに混ぜないよう、学習のときだけ自分と相手のデッキの目印（固定効果）を足す。
//   1回の判断の中ではデッキは変わらないので、CPUが使う式には入れない（--nodeck で外せる）
const DK=[...new Set(tr.map(s=>s.dm))].sort(),useDeck=!a.includes("--nodeck");
// --base: 今の手調整の点数（evalState）も項目に入れ、学習する項目は「手調整の点数で足りない分」だけにする（残差の学習）。
//   CPUでは 手調整の点数 ＋ 100×(Σ重み×項目)/(手調整の点数100点あたりの重み) で使う＝単位は今の点数のまま
const base=a.includes("--base");
const Z=s=>{const z=[1,...s.x.map((v,i)=>(v-mu[i])/sd[i])];if(base)z.push(Math.max(-30,Math.min(30,s.hv/100)));if(useDeck)for(const d of DK.slice(1))z.push(s.dm===d?1:0,s.dop===d?1:0);return z};
function solve(A,b){const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
  for(let c=0;c<n;c++){let p=c;for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];
    for(let r=0;r<n;r++)if(r!==c){const f=M[r][c]/M[c][c];for(let k=c;k<=n;k++)M[r][k]-=f*M[c][k]}}
  return M.map((r,i)=>r[n]/r[i])}
const sig=z=>1/(1+Math.exp(-z));
function fit(rows,feat,lam){const n=feat(rows[0]).length;let w=Array(n).fill(0);
  for(let it=0;it<25;it++){const H=Array.from({length:n},()=>Array(n).fill(0)),g=Array(n).fill(0);
    for(const s of rows){const z=feat(s),p=sig(z.reduce((a,v,i)=>a+v*w[i],0)),q=p*(1-p);
      for(let i=0;i<n;i++){g[i]+=(s.y-p)*z[i];for(let j=i;j<n;j++)H[i][j]+=q*z[i]*z[j]}}
    for(let i=0;i<n;i++){for(let j=0;j<i;j++)H[i][j]=H[j][i];if(i){H[i][i]+=lam;g[i]-=lam*w[i]}}
    const d=solve(H,g);w=w.map((v,i)=>v+d[i]);if(Math.max(...d.map(Math.abs))<1e-7)break}
  return w}
const score=(rows,feat,w)=>{let ll=0,acc=0;for(const s of rows){const p=Math.min(1-1e-9,Math.max(1e-9,sig(feat(s).reduce((a,v,i)=>a+v*w[i],0))));ll-=s.y?Math.log(p):Math.log(1-p);acc+=(p>0.5)===(s.y===1)}
  return {logloss:+(ll/rows.length).toFixed(4),acc:+(acc/rows.length*100).toFixed(1)}};
const w=fit(tr,Z,l2);
const HV=s=>[1,s.hv/100];const wb=fit(tr,HV,0);
// 元の尺度に戻す: z = b + Σ w_i x_i
const W=w.slice(1,D+1).map((v,i)=>v/sd[i]),b=w[0]-W.reduce((a,v,i)=>a+v*mu[i],0);
if(sym){const h=D/2;for(let i=0;i<h;i++)W[h+i]=-W[i]} // 差で学習した重みを、自分・相手の項目の重みに戻す（相手側は符号を逆に）
const wHv=base?w[D+1]:null,dOff=base?1:0;
const deckEff=useDeck?Object.fromEntries(DK.slice(1).map((d,k)=>[d,[+w[D+1+dOff+2*k].toFixed(2),+w[D+2+dOff+2*k].toFixed(2)]])):null;
// scale: 学習した対数オッズの標準偏差を、今の点数の標準偏差にそろえる
const zs=tr.map(s=>b+s.x.reduce((a,v,i)=>a+v*W[i],0)),hvs=tr.map(s=>s.hv);
const std=v=>{const m=v.reduce((x,y)=>x+y,0)/v.length;return Math.sqrt(v.reduce((x,y)=>x+(y-m)**2,0)/v.length)};
const scale=base?+(100/wHv).toFixed(2):+(std(hvs)/std(zs)).toFixed(2);
const pscale=+(std(hvs)/std(zs.map(z=>1/(1+Math.exp(-z))))).toFixed(1); // mode:"prob" のときの倍率
const byTurn=(rows,feat,ww)=>{const o={};for(const [lo,hi] of [[1,4],[5,8],[9,40]]){const r=rows.filter(s=>s.turn>=lo&&s.turn<=hi);if(r.length)o[`${lo}-${hi}`]=score(r,feat,ww)}return o};
const res={date:new Date().toISOString(),files,games,samples:{train:tr.length,test:te.length},l2,
  test:{learned:score(te,Z,w),handEval:score(te,HV,wb),learnedByTurn:byTurn(te,Z,w),handByTurn:byTurn(te,HV,wb)},
  b:+b.toFixed(4),w:W.map(v=>+v.toFixed(4)),scale,pscale,keys:names,
  points:Object.fromEntries(names.map((k,i)=>[k,Math.round(W[i]*scale)])),useDeck,deckEff,drop,mode:base?"base":undefined,wHv};
fs.writeFileSync(out,JSON.stringify(res,null,1)+"\n");
console.log(JSON.stringify({games,samples:res.samples,test:res.test,scale,points:res.points},null,1));
