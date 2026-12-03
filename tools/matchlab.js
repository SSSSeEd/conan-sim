// 組み合わせ別の勝率を測る道具（CPUは触らない。測るだけ）。2026-12-03「スタンダードが勝ちすぎる」切り分け用
// 使い方: node tools/matchlab.js 組み指定.json 出力.jsonl [--jobs N]
//   組み指定: {"seed":1,"games":100,"pairs":[["デッキA","デッキB"(,games)],...]}  デッキ名は PRESETS と ENV_DECKS の name
//   1戦ごとに1行: {a,b,i,seatA(Aの席),first(先攻の席),w(0=A勝ち,1=B勝ち,-1=未決着),t(ターン数)}
//   先攻はランダム、Aの席はiの偶奇で交代。乱数は seed・組・i で決まる（同じ指定なら同じ結果）
const fs=require("fs"),os=require("os"),{fork}=require("child_process");
if(process.env.MLAB_SHARD===undefined){
  const [spec,out]=process.argv.slice(2);const jobs=+(process.argv[process.argv.indexOf("--jobs")+1])||os.cpus().length;
  fs.writeFileSync(out,"");let alive=jobs;
  for(let s=0;s<jobs;s++){const c=fork(__filename,[spec,out],{env:{...process.env,MLAB_SHARD:s,MLAB_N:jobs}});c.on("exit",()=>{if(--alive===0)console.log("done")})}
}else{
  const H=require("./headless");const [spec,out]=process.argv.slice(2);const S=JSON.parse(fs.readFileSync(spec,"utf8"));
  const SH=+process.env.MLAB_SHARD,N=+process.env.MLAB_N;
  (async()=>{const w=H.load({seed:S.seed||1});
    const all=[...w.ev("PRESETS"),...w.ENV_DECKS.decks];const D=n=>{const d=all.find(x=>x.name===n);if(!d)throw new Error("デッキが無い: "+n);return w.parseDeckText(d.text)};
    let k=0,why=null;const ow=w.win;w.win=(pl,y)=>{if(!w.__G().sim)why=y;return ow(pl,y)};
    for(let pi=0;pi<S.pairs.length;pi++){const [a,b,g]=S.pairs[pi];const G=g||S.games||100;const A=D(a),B=D(b);
      for(let i=0;i<G;i++){if((k++)%N!==SH)continue;
        const sa=i%2;const ds=[];ds[sa]=A;ds[1-sa]=B;w.reseed((S.seed||1)*1000003+pi*1009+i);
        let r={a,b,i,seatA:sa};why=null;
        try{const {winner,turns}=await H.play(w,{decks:ds.map(d=>structuredClone(d)),search:[true,true]});
          r.first=w.__G().first;r.why=why;r.w=winner===null?-1:(winner===sa?0:1);r.t=turns}catch(e){r.w=-1;r.err=String(e&&e.message||e).slice(0,120)}
        fs.appendFileSync(out,JSON.stringify(r)+"\n")}}})();
}
