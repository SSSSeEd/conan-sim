const fs=require("fs");
const med=a=>{if(!a.length)return "-";a=a.slice().sort((x,y)=>x-y);return a[Math.floor(a.length/2)]};
const pct=(a,b)=>b?(100*a/b).toFixed(1)+"%":"-";
for(const f of process.argv.slice(2)){
  const G=fs.readFileSync(f,"utf8").trim().split("\n").filter(Boolean).map(JSON.parse);
  const n=G.length,win=G.reduce((s,g)=>s+g.win,0);
  const K=G.flatMap(g=>g.ev.filter(e=>e.k==="0264").map(e=>({...e,win:g.win})));
  const gK=G.filter(g=>g.ev.some(e=>e.k==="0264"));
  const F=G.flatMap(g=>g.ev.filter(e=>e.k==="1185"));
  // 自分の手番の始めに: 結成を手札に持ち、FILE>=8（出せる）で、rmN>=k を満たした最初のターン
  const reach=k=>{const ts=G.map(g=>{const t=g.T.find(t=>t.rmN>=k);return t?t.t:null}).filter(x=>x!=null);return [ts.length,med(ts)]};
  const ready=G.map(g=>g.T.find(t=>t.kh>0&&t.file>=8&&t.rmN>=5)).filter(Boolean);
  const heldReady=G.filter(g=>g.T.some(t=>t.kh>0&&t.file>=8&&t.rmN>=3)).length;
  const fileT=G.map(g=>{const t=g.T.find(t=>t.file>=8);return t?t.t:null}).filter(x=>x!=null);
  const acts=G.flatMap(g=>g.act);
  console.log(`\n## ${f}\n試合${n} 勝率${pct(win,n)} 平均ターン${(G.reduce((s,g)=>s+g.turns,0)/n).toFixed(1)}`);
  console.log(`結成を出した試合 ${gK.length}（${pct(gK.length,n)}）、出した試合の勝率 ${pct(gK.reduce((s,g)=>s+g.win,0),gK.length)}／出さなかった試合 ${pct(G.filter(g=>!gK.includes(g)).reduce((s,g)=>s+g.win,0),n-gK.length)}`);
  console.log(`結成の登場 ${K.length}回: 重ねた枚数 0:${K.filter(e=>e.under===0).length} 1-2:${K.filter(e=>e.under>=1&&e.under<=2).length} 3-4:${K.filter(e=>e.under>=3&&e.under<=4).length} 5:${K.filter(e=>e.under>=5).length}  登場ターン中央値 ${med(K.map(e=>e.t))}  FILE中央値 ${med(K.map(e=>e.file))}`);
  console.log(`  登場時のリムーブ（名前違いの探偵団）中央値 ${med(K.map(e=>e.rmN))}、5枚重ねの登場の勝率 ${pct(K.filter(e=>e.under>=5&&e.win).length,K.filter(e=>e.under>=5).length)}／4枚以下 ${pct(K.filter(e=>e.under<5&&e.win).length,K.filter(e=>e.under<5).length)}`);
  console.log(`結成のアクション ${acts.length}回: 下3枚以上(ドロー) ${pct(acts.filter(u=>u>=3).length,acts.length)}、5枚(証拠) ${pct(acts.filter(u=>u>=5).length,acts.length)}`);
  for(const k of [3,5])console.log(`リムーブに名前違いの探偵団が${k}種以上になった試合 ${pct(reach(k)[0],n)}（最初のターン中央値 ${reach(k)[1]}）`);
  console.log(`FILE8に届いた試合 ${pct(fileT.length,n)}（ターン中央値 ${med(fileT)}）`);
  console.log(`「結成が手札・FILE8以上・名前違い5種以上」がそろった試合 ${pct(ready.length,n)}（ターン中央値 ${med(ready.map(t=>t.t))}）`);
  const rl4=G.map(g=>g.T.find(t=>t.rmL4>=3)).filter(Boolean);
  console.log(`五人囃子: 使用 ${F.length}回（使用時のLv4名前違い中央値 ${med(F.map(e=>e.rmL4))}、3種以上 ${pct(F.filter(e=>e.rmL4>=3).length,F.length)}）／Lv4が3種以上たまった試合 ${pct(rl4.length,n)}（ターン中央値 ${med(rl4.map(t=>t.t))}）`);
  // 自分の手番開始ごとの平均（ターン別）
  const byT={};for(const g of G)for(const t of g.T){(byT[t.t]=byT[t.t]||[]).push(t)}
  console.log("ターン別（自分の手番の始め）: t / 試合数 / FILE平均 / リムーブ枚数 / 名前違い探偵団 / Lv4名前違い");
  for(const t of Object.keys(byT).map(Number).sort((a,b)=>a-b).slice(0,8)){const a=byT[t],av=k=>(a.reduce((s,x)=>s+x[k],0)/a.length).toFixed(1);console.log(`  ${t} / ${a.length} / ${av("file")} / ${av("rm")} / ${av("rmN")} / ${av("rmL4")}`)}
}
