// CPU改良の1周を、いつも同じ条件で回す入口。測り方の中身は tools/bench.js（ペア比較・95%の幅）。ここは「条件の固定」と「記録の1行」だけ。
// 手順の説明は CPULOG.md の先頭。
//   node tools/cycle.js pre   +x [--deck 名前]   事前測定: 75組（300戦）。案がどれくらい選ばれるか（1戦あたりの回数）と暫定勝率を見る。数分
//   node tools/cycle.js check [--same [基準]]     回帰チェック: tools/test.js ＋ 同じCPU同士50組（200戦）がすべて2勝2敗（先攻が同じ2戦が同じ試合）になること。数分
//                                                --same: 動きを変えない整理のとき。基準（既定 origin/main）のコードと今のコードで、同じ乱数の60戦の全ログが一致するか（tools/golden.js）
//   node tools/cycle.js queue                    CPUQUEUE.txt の未実行の行を、check のあと上から順に run --log で回す（夜の定期実行用）
//   node tools/cycle.js run   +x [--deck 名前] [--log "仮説" "変更"] [--note "メモ"]
//                                                本測定: seed 1・環境16デッキ・1000組（1組4戦＝4000戦）。--log を付けると cpulog/YYYY-MM.md（その月）に1行足す。1戦0.4秒前後で20〜40分
//                                                human-logs/ に人の詳しい対戦ログ（JSON）があれば、人間との一致度（既定CPU→新CPU）も測って行に入れる
//   node tools/cycle.js agree +x                 人間との一致度だけ測る（human-logs/*.json、tools/agree.js）
//   node tools/cycle.js review -a,-b,-c [--log "ふりかえり" "直近の採用"]
//                                                定期ふりかえり（5周ごと）: 直近で採用したスイッチをまとめて切ったCPUと比べる。seed 2・1000組（4000戦）・打ち切りなし。
//                                                新CPU(A)＝まとめて切った側なので、50%より下なら「まとめても効いている」
// 機能の書き方は bench と同じ（+x=既定オフをオン / -x=既定オンをオフ / カンマで複数）。--full で途中打ち切りをしない。--no-h0 で SPRT の「差なし」では止めない（理屈では効くはずなのに差なしで止まった変更の測り直し）。
"use strict";
const {spawnSync}=require("child_process"),fs=require("fs"),path=require("path");
const ROOT=path.resolve(__dirname,"..");
const FIXED={seed:1,pairs:1000,decks:"env"}; // 1組4戦（T3、12/04。以前は1組2戦×2000組）。どちらも4000戦
const HUMAN=path.join(ROOT,"human-logs"); // 人の詳しい対戦ログ（アプリの記録タブ → 詳しい対戦ログ → JSON保存）を置く場所 // 本測定の固定条件。変えたときは必ず CPULOG.md の条件欄に書く
const [mode,...rest]=process.argv.slice(2);
const opt={noH0:false,full:false,deck:null,log:null,note:"",same:null};const pos=[];
for(let i=0;i<rest.length;i++){const a=rest[i];
  if(a==="--full")opt.full=true;else if(a==="--no-h0")opt.noH0=true;else if(a==="--same")opt.same=rest[i+1]&&!rest[i+1].startsWith("--")?rest[++i]:"origin/main";else if(a==="--deck")opt.deck=rest[++i];else if(a==="--note")opt.note=rest[++i];
  else if(a==="--log"){opt.log=[rest[++i],rest[++i]]}else pos.push(a)}
function bench(flag,pairs,{full,seed=FIXED.seed}={}){
  const args=[path.join(__dirname,"bench.js"),flag,String(pairs),"--seed",String(seed),"--decks",FIXED.decks];
  if(opt.deck)args.push("--deck",opt.deck);if(full)args.push("--full");if(opt.noH0)args.push("--no-h0");
  const r=spawnSync("node",args,{cwd:ROOT,encoding:"utf8",maxBuffer:1<<28,stdio:["ignore","pipe","inherit"]});
  if(r.status)throw new Error("bench が失敗しました");
  const s=r.stdout,j=JSON.parse(s.slice(s.indexOf("{"),s.lastIndexOf("}")+1));return {j,tail:s.slice(s.lastIndexOf("}")+1).trim()}}
// 人間との一致度（全項目一致の割合）。human-logs/ が空なら null
function agree(flag){
  const files=fs.existsSync(HUMAN)?fs.readdirSync(HUMAN).filter(f=>f.endsWith(".json")):[];if(!files.length)return null;
  const games=files.flatMap(f=>{const x=JSON.parse(fs.readFileSync(path.join(HUMAN,f),"utf8"));return Array.isArray(x)?x:[x]});
  const tmp=path.join(require("os").tmpdir(),`cycle-agree-${process.pid}.json`);fs.writeFileSync(tmp,JSON.stringify(games));
  const args=[path.join(__dirname,"agree.js"),tmp,"--runs","3"],on=[],off=[];
  if(flag&&flag!=="none")for(const s of flag.split(","))(s[0]==="+"?on:off).push(s.slice(1));
  if(on.length)args.push("--on",on.join(","));if(off.length)args.push("--off",off.join(","));
  const r=spawnSync("node",args,{cwd:ROOT,encoding:"utf8",maxBuffer:1<<28,stdio:["ignore","pipe","inherit"]});fs.unlinkSync(tmp);
  const s=r.stdout;if(r.status||s.indexOf("{")<0)return null;const j=JSON.parse(s.slice(s.indexOf("{"),s.indexOf("\n}")+2));
  return {all:j["全項目一致"],turns:j.turns,games:games.length}}
function agreeBoth(flag){const b=agree("none");if(!b)return null;const a=agree(flag);return {b,a,text:`${b.all}→${a.all}（${b.games}戦${b.turns}手番）`}}
// 回帰チェック。opt.same なら golden で整理前と全ログ一致も見る
function check(){
  const t=spawnSync("node",["tools/test.js","20"],{cwd:ROOT,stdio:"inherit"});
  const {j,tail}=bench("none",50,{full:true});
  const ok=j.splitPairs===j.pairs&&!j.errors&&!tail;
  console.log(`同じCPU同士 ${j.games}戦: 2勝2敗の組 ${j.splitPairs}/${j.pairs}、エラー ${j.errors}、勝率 ${j.winA}%`);
  let same=true;
  if(opt.same){const os=require("os"),wt=fs.mkdtempSync(path.join(os.tmpdir(),"golden-")),ref=path.join(wt,"..",path.basename(wt)+".json");
    try{spawnSync("git",["worktree","add","--detach",wt,opt.same],{cwd:ROOT,stdio:"ignore"});
      const a=spawnSync("node",[path.join(wt,"tools/golden.js"),"60","save",ref],{cwd:wt,encoding:"utf8"});
      if(a.status){console.log("基準 "+opt.same+" で golden を取れなかった");same=false}
      else{const b=spawnSync("node",["tools/golden.js","60","check",ref],{cwd:ROOT,encoding:"utf8"});console.log(`整理前（${opt.same}）との全ログ比較: `+b.stdout.trim());same=b.status===0}}
    finally{spawnSync("git",["worktree","remove","--force",wt],{cwd:ROOT,stdio:"ignore"});try{fs.unlinkSync(ref)}catch(e){}}}
  const all=t.status===0&&ok&&same;
  console.log(all?"回帰チェック: OK":"回帰チェック: NG（テストの失敗／同じCPU同士で2勝2敗でない組＝乱数のずれ／整理前と動きが違う、のどれか）");
  return all}
const pct=j=>`${j.winA}%（${j.ci95[0]}〜${j.ci95[1]}）`;
function usage(){console.error("使い方: node tools/cycle.js pre|run +機能 [--deck 名前] / check （詳しくはこのファイルの先頭）");process.exit(1)}

if(mode==="pre"){
  if(!pos[0])usage();
  const {j}=bench(pos[0],75,{full:true});
  console.log(`事前測定 ${pos[0]}${opt.deck?" ("+opt.deck+")":""}: ${j.games}戦 暫定勝率 ${pct(j)}（幅は広い。勝率では判定しない）`);
  console.log("1戦あたりの回数 A=新CPU B=既定CPU（差が0.05以上の項目。plan_x は探索がその案を選んだ手番の数、pick_diff は札を選ぶ場面で新旧の点数なら選ぶ札が違った回数）:");
  const rows=Object.entries(j.perGame).filter(([k,v])=>Math.abs(v.A-v.B)>=0.05||k.startsWith("plan_"+pos[0].replace(/^[+-]/,""))||k==="pick_diff");
  for(const [k,v] of rows)console.log(`  ${k.padEnd(24)} A ${v.A}  B ${v.B}`);
  if(!rows.length)console.log("  （差のある項目なし = 案がほとんど選ばれていない）");
  console.log("目安: 案が選ばれる回数が1戦あたり0.1回未満なら、4000戦でも勝率に出にくい。本実装の前に、案を出す条件や点数を見直す。");
}else if(mode==="check"){
  process.exit(check()?0:1);
}else if(mode==="queue"){
  const qf=path.join(ROOT,"CPUQUEUE.txt");const lines=fs.readFileSync(qf,"utf8").split("\n");
  const todo=lines.map((l,i)=>[l,i]).filter(([l])=>l.trim()&&!/^\s*(#|済)/.test(l));
  if(!todo.length){console.log("待ち行列は空です");process.exit(0)}
  if(!check()){console.log("回帰チェックが NG なので、待ち行列は回さない");process.exit(1)}
  for(const [l,i] of todo){const [flag,hyp,chg,deck]=l.split("|").map(x=>x.trim());
    console.log(`\n=== ${flag}（${hyp}）`);
    const args=[__filename,"run",flag,"--log",hyp||"(仮説なし)",chg||"(変更なし)"];if(deck)args.push("--deck",deck.replace(/^--deck\s*/,""));
    const r=spawnSync("node",args,{cwd:ROOT,stdio:"inherit"});
    lines[i]=`済 ${new Date().toISOString().slice(0,10)}${r.status?"（失敗）":""} ${l}`;fs.writeFileSync(qf,lines.join("\n"))}
}else if(mode==="agree"){
  if(!pos[0])usage();const g=agreeBoth(pos[0]);
  console.log(g?`人間との一致度（全項目一致、既定CPU→${pos[0]}）: ${g.text}`:"human-logs/ に人の詳しい対戦ログ（JSON）がありません");
}else if(mode==="run"||mode==="review"){
  if(!pos[0])usage();const rv=mode==="review";
  const flag=pos[0],{j}=bench(flag,FIXED.pairs,rv?{full:true,seed:2}:{full:opt.full});
  const g=rv?null:agreeBoth(flag);if(!rv)console.log(g?"人間との一致度（既定→新）: "+g.text:"人間との一致度: 未計測（human-logs/ にログなし）");
  const date=new Date().toISOString().slice(0,10),dir=path.join(ROOT,"bench-results");fs.mkdirSync(dir,{recursive:true});
  const file=path.join(dir,`${date}-${rv?"review-":""}${flag.replace(/[^\w,.-]/g,"_")}${opt.deck?"-"+opt.deck:""}-seed${j.seed}.json`);
  if(g)j.agree={base:g.b,new:g.a};fs.writeFileSync(file,JSON.stringify(j,null,1)+"\n");
  const cond=`seed${j.seed}・${opt.deck?opt.deck+"×環境":"環境16"}・${j.pairs}組${j.stopped?"（打ち切り: "+j.stopped.replace(/（.*/,"")+"）":""}`;
  console.log(`${rv?"ふりかえり":"本測定"} ${flag}: ${j.games}戦 勝率 ${pct(j)} → ${j.verdict}`);console.log("保存: "+path.relative(ROOT,file));
  if(opt.log){const [hyp,chg]=opt.log;const row=`| ${date} | ${hyp} | ${chg} | ${flag} | ${pct(j)} ${j.games}戦 | ${g?g.text:rv?"—":"未計測"} | ${cond} | ${j.verdict}（採否は人が決める。${opt.note||"未記入"}） |\n`;
    const d=new Date(Date.now()+9*3600e3),f=path.join(ROOT,"cpulog",`${d.toISOString().slice(0,7)}.md`); // 月ごとのファイル（日本時間）。行は消さない
    if(!fs.existsSync(f)){fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,`# CPU開発の周回記録（${d.toISOString().slice(0,7)}）\n\n列の意味は CPULOG.md の「周回表」。行は消さない。\n\n| 日付 | 仮説 | 変更 | 機能 | 結果 | 人間一致（既定→新） | 条件 | 採否 |\n|---|---|---|---|---|---|---|---|\n`)}
    fs.appendFileSync(f,row);console.log(`${path.relative(ROOT,f)} に1行足しました:\n`+row)}
}else usage();
