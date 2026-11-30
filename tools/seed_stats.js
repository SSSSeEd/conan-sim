// 人（SeEd）の対CPU戦績を、CPUの版ごと・相手デッキごと・週ごとに集計する（CPUが人間相手に強くなったか／人が強くなったか）
// node tools/seed_stats.js 記録.json [記録2.json ...]
//   記録.json: アプリの 記録タブ → 記録のJSON保存（通常の対戦記録、複数戦の配列）。詳しい対戦ログのJSONも読める
// CPUの版: 記録に cpuVer（js/cpu.js の CPU_VER、2026-11-30 以降）があればそれ。無い古い記録は、対戦の開始時刻より前で
//   最後に main に入った CPU のコード（js/cpu.js・js/search.js・js/deckcpu/）の変更から推定する（アプリへの反映の遅れがあるので目安）
// 2ターン以内の降参は「お試し」とみなして勝敗から外す（数だけ出す）
"use strict";
const fs=require("fs"),path=require("path"),{execFileSync}=require("child_process");
const ROOT=path.resolve(__dirname,"..");
const files=process.argv.slice(2);if(!files.length){console.error("使い方: node tools/seed_stats.js 記録.json [...]");process.exit(1)}
const recs=[];const seen=new Set();
for(const f of files){let x=JSON.parse(fs.readFileSync(f,"utf8"));if(!Array.isArray(x))x=[x];for(const r of x)if(r&&r.start&&!seen.has(r.start)){seen.add(r.start);recs.push(r)}}
// main に入った CPU の変更（古い順）
let cpuCommits=[];
const git=a=>execFileSync("git",a,{cwd:ROOT,encoding:"utf8",stdio:["ignore","pipe","ignore"]});
let ref="main";try{git(["rev-parse","--verify","origin/main"]);ref="origin/main"}catch(e){} // クラウドの作業ブランチでは origin/main の方が新しい
try{cpuCommits=execFileSync("git",["log","--first-parent",ref,"--format=%h %cI","--","js/cpu.js","js/search.js","js/deckcpu"],{cwd:ROOT,encoding:"utf8"})
  .trim().split("\n").filter(Boolean).map(l=>{const [h,t]=l.split(" ");return {h,t:new Date(t)}}).reverse()}catch(e){console.error("git の履歴が読めないので、古い記録の版は推定しない")}
const jst=d=>new Date(d.getTime()+9*3600e3).toISOString().slice(5,16).replace("T"," ");
function verOf(r){if(r.cpuVer)return r.cpuVer;const t=new Date(r.start);let c=null;for(const x of cpuCommits)if(x.t<=t)c=x;return c?`推定 ${jst(c.t)} 版(${c.h})`:"推定 不明"}
const rows=[];let trial=0,skip=0;
for(const r of recs){const hs=(r.cpu||[]).map((c,i)=>c?-1:i).filter(i=>i>=0);if(hs.length!==1||!r.cpu.some(Boolean)){skip++;continue}
  const h=hs[0];if((r.turns||0)<=2&&/降参/.test(r.why||"")){trial++;continue}
  rows.push({start:r.start,ver:verOf(r),me:r.decks[h],opp:r.decks[1-h],first:r.first===h,win:r.winner===h?1:r.winner==null?0.5:0,turns:r.turns})}
const pct=(w,n)=>n?`${Math.round(w/n*100)}%`:"-";
function table(title,key){const m=new Map();for(const x of rows){const k=key(x);const t=m.get(k)||{n:0,w:0};t.n++;t.w+=x.win;m.set(k,t)}
  console.log(`\n## ${title}`);console.log("| | 戦数 | 勝 | 勝率 |");console.log("|---|---|---|---|");
  for(const [k,t] of m)console.log(`| ${k} | ${t.n} | ${t.w} | ${pct(t.w,t.n)} |`)}
rows.sort((a,b)=>a.start<b.start?-1:1);
const W=rows.reduce((s,x)=>s+x.win,0);
console.log(`# 人の対CPU戦績（${rows.length}戦、勝率 ${pct(W,rows.length)}。2ターン以内の降参 ${trial}戦は除外、人どうし・CPUどうし ${skip}戦は対象外）`);
console.log("戦数が少ない区分の勝率は大きくぶれる（10戦で±30%くらい）。傾向を見るだけにする。");
table("CPUの版ごと（CPUが人間相手に強くなったか。勝率が下がれば強くなった）",x=>x.ver);
table("週ごと（月曜はじまり、人が強くなったか）",x=>{const d=new Date(new Date(x.start).getTime()+9*3600e3);d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));return d.toISOString().slice(0,10)+" の週"});
table("相手デッキごと",x=>x.opp);
table("自分のデッキごと",x=>x.me);
table("先攻・後攻",x=>x.first?"先攻":"後攻");
// CPUの弱点の候補: 人がよく勝てている相手デッキ＝CPUがうまく使えていないデッキ。5戦以上・人の勝率70%以上を出す（CPULOG.md のバックログへ）
{const m=new Map();for(const x of rows){const t=m.get(x.opp)||{n:0,w:0};t.n++;t.w+=x.win;m.set(x.opp,t)}
  const weak=[...m].filter(([,t])=>t.n>=5&&t.w/t.n>=0.7).sort((a,b)=>b[1].w/b[1].n-a[1].w/a[1].n);
  console.log("\n## CPUの弱点の候補（人の勝率70%以上・5戦以上の相手デッキ。デッキ別CPUを作る候補としてバックログへ）");
  if(!weak.length)console.log("（なし）");
  for(const [k,t] of weak)console.log(`| ${k} のCPU（デッキ別CPU・使い方の見直し） | 人の対CPU戦績（seed_stats） | — | 中 | 未定 | 人の勝率 ${pct(t.w,t.n)}（${t.n}戦） |`)}
