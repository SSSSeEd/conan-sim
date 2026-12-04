// 強化学習（評価の学習）用の自己対戦データを集める（12/04、スイッチ rlEval の実験。rlEval は不採用で削除済み。--flag +rlEval・--rlw を使うときは notes/rleval-experiment-2026-12-04.patch（共有フォルダ）を当てる）。
// 使い方: node tools/rl_collect.js 出力.jsonl [戦数=2000] [--seed 101] [--flag +rlEval] [--rlw 重み.json] [--jobs 4]
//   両方の席を同じCPU（--flag で bench と同じ書き方。既定は今の既定CPU）にして環境16デッキで自己対戦し、
//   探索が点数を付けるのと同じ時点（手番を終える直前＝相手の手番の終わり）の盤面の項目（js/search.js の evalFeat）を、次に動く側から見て記録する。
//   1行＝1戦: {i,da,db,winner,turns,rows:[[次に動く席, ターン, 今の点数(evalState), 項目...]]}。勝敗のラベルは tools/rl_fit.js が付ける
"use strict";
const os=require("os"),fs=require("fs"),path=require("path"),{fork}=require("child_process");
async function worker({list,seed,flag}){
  const H=require("./headless"),B=require("./bench");
  const init={AI_OFF:[]};if(process.env.RL_W)init.RL_W=JSON.parse(fs.readFileSync(process.env.RL_W,"utf8"));
  const w=H.load({seed,init});const AI_OFF0=w.ev("AI_OFF0"),off=B.offFor(flag,AI_OFF0),pool=B.deckPool(w,"env");
  let rows=null;const et=w.endTurn;
  w.endTurn=async function(){const g=w.__G();if(rows&&g&&!g.sim&&!g.over&&!g.ending){const me=1-g.turn;
      rows.push([me,g.turnNo,Math.round(w.evalState(me)),...w.evalFeat(me).map(v=>Math.round(v*1000)/1000)])}
    return et.apply(this,arguments)};
  for(const i of list){const s=(seed*1000003+i*7919)>>>0;w.reseed(s);
    const a=Math.floor(w.rnd()*pool.length),b=Math.floor(w.rnd()*pool.length);rows=[];
    try{const r=await H.play(w,{decks:[w.parseDeckText(pool[a].text),w.parseDeckText(pool[b].text)],search:[true,true],aiOff:[off,[...off]]});
      process.send({row:{i,da:pool[a].name,db:pool[b].name,winner:r.winner,turns:r.turns,rows}})}
    catch(e){process.send({row:{i,err:String(e).slice(0,120)}})}}
  rows=null;process.send({done:1})}
async function main(){
  const a=process.argv.slice(2),o={out:a[0],n:2000,seed:101,flag:"none",jobs:os.cpus().length};
  if(!o.out)throw new Error("出力ファイルを指定");
  for(let i=1;i<a.length;i++){const x=a[i];if(x==="--seed")o.seed=+a[++i];else if(x==="--flag")o.flag=a[++i];else if(x==="--jobs")o.jobs=+a[++i];
    else if(x==="--rlw")process.env.RL_W=path.resolve(a[++i]);else if(/^\d+$/.test(x))o.n=+x;else throw new Error("不明な引数: "+x)}
  const done=new Set();if(fs.existsSync(o.out))for(const l of fs.readFileSync(o.out,"utf8").split("\n"))if(l)try{done.add(JSON.parse(l).i)}catch(e){} // 途中で止まっても続きから
  const todo=[...Array(o.n).keys()].filter(i=>!done.has(i)),J=Math.max(1,Math.min(o.jobs,todo.length)),per=Math.ceil(todo.length/J),t0=Date.now();let got=0;
  const fd=fs.openSync(o.out,"a");
  await Promise.all(Array.from({length:J},(_,j)=>new Promise((res,rej)=>{const part=todo.slice(j*per,(j+1)*per);if(!part.length)return res();
    const c=fork(__filename,["--worker"],{stdio:["ignore","ignore","inherit","ipc"]});
    c.on("message",m=>{if(m.row){fs.writeSync(fd,JSON.stringify(m.row)+"\n");got++;if(got%100===0)console.error(`${got}/${todo.length}戦 ${Math.round((Date.now()-t0)/60000)}分`)}else if(m.done){res();c.kill()}});
    c.on("error",rej);c.on("exit",code=>code?rej(new Error("worker exit "+code)):res());
    c.send({list:part,seed:o.seed,flag:o.flag})})));
  fs.closeSync(fd);console.error(`完了 ${got}戦 ${Math.round((Date.now()-t0)/60000)}分`)}
if(process.argv[2]==="--worker")process.on("message",m=>{worker(m)});
else main().catch(e=>{console.error(e.message);process.exit(1)});
