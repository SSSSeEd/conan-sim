// 白緑専用CPUの「小さな強化学習」（文脈つきバンディット＝1手だけの強化学習）。js/deckcpu/hei.js の abCan と組で使う。
//   集める: node tools/hei_rl.js collect [試合数=2000] [--eps 0.5] [--deck 名前] [--seed N] [--jobs N] > 出力.jsonl
//     白緑の席の本番の手番で、平次＆キッドB10098 の宣言を使うかを eps の割合でくじにする（相手は環境デッキ16種からくじ）。1行1試合 {win,R:[{c,a,pi}]}
//   学ぶ:   node tools/hei_rl.js learn 出力.jsonl [...]
//     局面 c ごとに、使った（a=1）ときと使わなかった（a=0）ときの勝率を、選ばれた確率 pi の逆数で重みづけして比べる（逆確率重み）。
//     差が95%の幅で0から離れている局面だけ、表 HK に「1=使う／0=使わない」を書く候補として出す
"use strict";
const os=require("os"),{fork}=require("child_process"),fs=require("fs");
const {deckPool}=require("./bench");
const [mode,...rest]=process.argv.slice(2);
async function worker({deck,from,to,seed,eps}){
  const H=require("./headless");const R=Math.random;
  const w=H.load({seed,init:{AI_OFF:[],HEI_RL:{eps,rand:R}}});
  const pool=deckPool(w,"env"),all=[...w.ev("PRESETS"),...w.ENV_DECKS.decks],me=all.find(d=>d.name===deck);
  for(let i=from;i<to;i++){
    const op=pool[i%pool.length],seat=i%2,ds=[null,null];ds[seat]=w.parseDeckText(me.text);ds[1-seat]=w.parseDeckText(op.text);
    let row;
    try{const r=await H.play(w,{decks:ds,search:[true,true]});const P=w.__G().P[seat];
      row={i,opp:op.name,seat,win:r.winner==null?0.5:r.winner===seat?1:0,R:P.heiRL||[]}}
    catch(e){row={i,err:String(e).slice(0,200)}}
    process.send(row)}
  process.exit(0)}
if(process.env.HEI_RL_WORKER){process.on("message",m=>worker(m));return}
function opt(){const o={games:2000,eps:0.5,deck:"白緑A（WAteWH2uV）",seed:1,jobs:os.cpus().length,files:[]};
  for(let i=0;i<rest.length;i++){const a=rest[i];
    if(a==="--eps")o.eps=+rest[++i];else if(a==="--deck")o.deck=rest[++i];else if(a==="--seed")o.seed=+rest[++i];else if(a==="--jobs")o.jobs=+rest[++i];
    else if(/^\d+$/.test(a))o.games=+a;else o.files.push(a)}
  return o}
if(mode==="collect"){const o=opt();let done=0;const per=Math.ceil(o.games/o.jobs);
  for(let j=0;j<o.jobs;j++){const from=j*per,to=Math.min(o.games,from+per);if(from>=to)continue;
    const c=fork(__filename,[],{env:{...process.env,HEI_RL_WORKER:"1"}});
    c.on("message",row=>{process.stdout.write(JSON.stringify(row)+"\n");if(++done%50===0)console.error(`進捗 ${done}/${o.games}`)});
    c.send({deck:o.deck,from,to,seed:o.seed*1000+j,eps:o.eps})}}
else if(mode==="learn"){const o=opt();
  const games=o.files.flatMap(f=>fs.readFileSync(f,"utf8").split("\n").filter(Boolean).map(l=>JSON.parse(l))).filter(g=>!g.err&&g.win!==0.5);
  const S={};
  for(const g of games)for(const r of g.R){const s=S[r.c]=S[r.c]||{1:[0,0,0,0],0:[0,0,0,0]};const w=1/r.pi,t=s[r.a];t[0]+=w*g.win;t[1]+=w;t[2]+=w*w;t[3]++}
  const out=[];
  for(const [c,s] of Object.entries(S)){const m=a=>s[a][1]?s[a][0]/s[a][1]:NaN;
    const se=a=>{const t=s[a];if(!t[1])return NaN;const p=t[0]/t[1];return Math.sqrt(p*(1-p)*t[2])/t[1]};
    const d=m(1)-m(0),e=Math.sqrt(se(1)**2+se(0)**2);
    out.push({c,n1:s[1][3],n0:s[0][3],win1:+(m(1)*100).toFixed(1),win0:+(m(0)*100).toFixed(1),diff:+(d*100).toFixed(1),ci:[+((d-1.96*e)*100).toFixed(1),+((d+1.96*e)*100).toFixed(1)],
      pick:d-1.96*e>0?1:d+1.96*e<0?0:null})}
  out.sort((a,b)=>(b.n1+b.n0)-(a.n1+a.n0));
  console.log(`試合 ${games.length}、くじ・記録した場面 ${games.reduce((s,g)=>s+g.R.length,0)}`);
  for(const r of out)console.log(JSON.stringify(r));
  const hk=Object.fromEntries(out.filter(r=>r.pick!=null).map(r=>[r.c,r.pick]));console.log("HK候補 "+JSON.stringify(hk))}
else{console.error("使い方: node tools/hei_rl.js collect|learn（詳しくはファイルの先頭）");process.exit(1)}
