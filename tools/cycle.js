// CPU改良の1周を、いつも同じ条件で回す入口。測り方の中身は tools/bench.js（ペア比較・95%の幅）。ここは「条件の固定」と「記録の1行」だけ。
// 手順の説明は CPULOG.md の先頭。
//   node tools/cycle.js pre   +x [--deck 名前]   事前測定: 150組（300戦）。案がどれくらい選ばれるか（1戦あたりの回数）と暫定勝率を見る。数分
//   node tools/cycle.js check                    回帰チェック: tools/test.js ＋ 同じCPU同士100組（200戦）がすべて1勝1敗になること。数分
//   node tools/cycle.js run   +x [--deck 名前] [--log "仮説" "変更"] [--note "メモ"]
//                                                本測定: seed 1・環境16デッキ・2000組（4000戦）。--log を付けると CPULOG.md に1行足す。1戦0.4秒前後で20〜40分
// 機能の書き方は bench と同じ（+x=既定オフをオン / -x=既定オンをオフ / カンマで複数）。--full で途中打ち切りをしない。
"use strict";
const {spawnSync}=require("child_process"),fs=require("fs"),path=require("path");
const ROOT=path.resolve(__dirname,"..");
const FIXED={seed:1,pairs:2000,decks:"env"}; // 本測定の固定条件。変えたときは必ず CPULOG.md の条件欄に書く
const [mode,...rest]=process.argv.slice(2);
const opt={full:false,deck:null,log:null,note:""};const pos=[];
for(let i=0;i<rest.length;i++){const a=rest[i];
  if(a==="--full")opt.full=true;else if(a==="--deck")opt.deck=rest[++i];else if(a==="--note")opt.note=rest[++i];
  else if(a==="--log"){opt.log=[rest[++i],rest[++i]]}else pos.push(a)}
function bench(flag,pairs,{full}={}){
  const args=[path.join(__dirname,"bench.js"),flag,String(pairs),"--seed",String(FIXED.seed),"--decks",FIXED.decks];
  if(opt.deck)args.push("--deck",opt.deck);if(full)args.push("--full");
  const r=spawnSync("node",args,{cwd:ROOT,encoding:"utf8",maxBuffer:1<<28,stdio:["ignore","pipe","inherit"]});
  if(r.status)throw new Error("bench が失敗しました");
  const s=r.stdout,j=JSON.parse(s.slice(s.indexOf("{"),s.lastIndexOf("}")+1));return {j,tail:s.slice(s.lastIndexOf("}")+1).trim()}}
const pct=j=>`${j.winA}%（${j.ci95[0]}〜${j.ci95[1]}）`;
function usage(){console.error("使い方: node tools/cycle.js pre|run +機能 [--deck 名前] / check （詳しくはこのファイルの先頭）");process.exit(1)}

if(mode==="pre"){
  if(!pos[0])usage();
  const {j}=bench(pos[0],150,{full:true});
  console.log(`事前測定 ${pos[0]}${opt.deck?" ("+opt.deck+")":""}: ${j.games}戦 暫定勝率 ${pct(j)}（幅は広い。勝率では判定しない）`);
  console.log("1戦あたりの回数 A=新CPU B=既定CPU（差が0.05以上の項目。plan_x は探索がその案を選んだ手番の数）:");
  const rows=Object.entries(j.perGame).filter(([k,v])=>Math.abs(v.A-v.B)>=0.05||k.startsWith("plan_"+pos[0].replace(/^[+-]/,"")));
  for(const [k,v] of rows)console.log(`  ${k.padEnd(24)} A ${v.A}  B ${v.B}`);
  if(!rows.length)console.log("  （差のある項目なし = 案がほとんど選ばれていない）");
  console.log("目安: 案が選ばれる回数が1戦あたり0.1回未満なら、4000戦でも勝率に出にくい。本実装の前に、案を出す条件や点数を見直す。");
}else if(mode==="check"){
  const t=spawnSync("node",["tools/test.js","20"],{cwd:ROOT,stdio:"inherit"});
  const {j,tail}=bench("none",100,{full:true});
  const ok=j.splitPairs===j.pairs&&!j.errors&&!tail;
  console.log(`同じCPU同士 ${j.games}戦: 1勝1敗の組 ${j.splitPairs}/${j.pairs}、エラー ${j.errors}、勝率 ${j.winA}%`);
  console.log(t.status===0&&ok?"回帰チェック: OK":"回帰チェック: NG（テストの失敗、または同じCPU同士で1勝1敗でない組がある = 乱数がずれている）");
  process.exit(t.status===0&&ok?0:1);
}else if(mode==="run"){
  if(!pos[0])usage();
  const flag=pos[0],{j}=bench(flag,FIXED.pairs,{full:opt.full});
  const date=new Date().toISOString().slice(0,10),dir=path.join(ROOT,"bench-results");fs.mkdirSync(dir,{recursive:true});
  const file=path.join(dir,`${date}-${flag.replace(/[^\w,.-]/g,"_")}${opt.deck?"-"+opt.deck:""}-seed${FIXED.seed}.json`);
  fs.writeFileSync(file,JSON.stringify(j,null,1)+"\n");
  const cond=`seed${j.seed}・${opt.deck?opt.deck+"×環境":"環境16"}・${j.pairs}組${j.stopped?"（打ち切り: "+j.stopped.replace(/（.*/,"")+"）":""}`;
  console.log(`本測定 ${flag}: ${j.games}戦 勝率 ${pct(j)} → ${j.verdict}`);console.log("保存: "+path.relative(ROOT,file));
  if(opt.log){const [hyp,chg]=opt.log;const row=`| ${date} | ${hyp} | ${chg} | ${flag} | ${pct(j)} ${j.games}戦 | ${cond} | ${j.verdict}（採否は人が決める。${opt.note||"未記入"}） |\n`;
    fs.appendFileSync(path.join(ROOT,"CPULOG.md"),row);console.log("CPULOG.md に1行足しました:\n"+row)}
}else usage();
