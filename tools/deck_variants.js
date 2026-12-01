// デッキのレシピ案を環境デッキと対戦させて勝率を比べる（レシピ調整用）。
// 使い方: node tools/deck_variants.js 案.json [戦数=800] [--seed N]   案.json: [{name,text}]（text は PRESETS と同じ書式）
// 同じ配り・相手・席の乱数を案ごとに揃える。相手は環境デッキ分類。両席とも探索あり・デッキ別CPUは既定のまま。出力: 案ごとの勝率と95%の幅
"use strict";
const os=require("os"),{fork}=require("child_process"),fs=require("fs");
const {deckPool}=require("./bench");
if(process.argv[2]==="--worker"){
  const {from,to,seed,variants}=JSON.parse(process.argv[3]);
  (async()=>{const H=require("./headless");const w=H.load({seed,init:{AI_OFF:[]}});const pool=deckPool(w,"env");
    for(let i=from;i<to;i++){const s=(seed*1000003+i*7919)>>>0;w.reseed(s);const b=Math.floor(w.rnd()*pool.length),seat=i%2;
      const row={i,opp:pool[b].name,w:[]};
      for(const v of variants){const ds=[];ds[seat]=w.parseDeckText(v.text);ds[1-seat]=w.parseDeckText(pool[b].text);w.reseed(s+1);
        try{const {winner}=await H.play(w,{decks:ds.map(d=>structuredClone(d)),search:[true,true]});row.w.push(winner===null?0.5:winner===seat?1:0)}catch(e){row.w.push(0.5)}}
      process.send({row})}
    process.send({done:1})})();return}
const a=process.argv.slice(2),file=a[0],games=+(a[1]&&/^\d+$/.test(a[1])?a[1]:800),seed=+(a.includes("--seed")?a[a.indexOf("--seed")+1]:1);
const variants=JSON.parse(fs.readFileSync(file,"utf8")),J=os.cpus().length,rows=[];let done=0;
for(let k=0;k<J;k++){const from=Math.floor(games*k/J),to=Math.floor(games*(k+1)/J);
  const c=fork(__filename,["--worker",JSON.stringify({from,to,seed,variants})]);
  c.on("message",m=>{if(m.row)rows.push(m.row);if(m.done&&++done===J)finish()})}
function finish(){const n=rows.length,out=variants.map((v,j)=>{const x=rows.map(r=>r.w[j]),m=x.reduce((p,q)=>p+q,0)/n;
    const sd=Math.sqrt(x.reduce((p,q)=>p+(q-m)**2,0)/(n-1));return {name:v.name,win:+(m*100).toFixed(1),half:+(196*sd/Math.sqrt(n)).toFixed(1)}});
  // 基準（先頭の案）との差のペア比較
  const base=rows.map(r=>r.w[0]);for(let j=1;j<variants.length;j++){const d=rows.map((r,i)=>r.w[j]-base[i]),m=d.reduce((p,q)=>p+q,0)/n,sd=Math.sqrt(d.reduce((p,q)=>p+(q-m)**2,0)/(n-1));
    out[j].diff=+(m*100).toFixed(1);out[j].diffHalf=+(196*sd/Math.sqrt(n)).toFixed(1)}
  console.log(JSON.stringify({games:n,seed,out},null,1))}
