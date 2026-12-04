// 自己一致率（T4、12/04）: 同じ盤面で探索に何度も判断させ、同じ案を選ぶ割合を測る（crn なし／ありの比べ）
// node tools/selfagree.js [試合数=6] [くり返し=6] [--k 試しの回数（ROLL_K）]
//   試合を回して、CPUが探索で判断した盤面（案が3つ以上）を集め、その盤面ごとに、CPU側の乱数を変えて「くり返し」回判断させる。
//   一致率 = 判断のうち、その盤面でいちばん多く選ばれた案と同じだった割合。平均の時間も出す
"use strict";
const H=require("./headless");
const args=process.argv.slice(2),num=args.filter(a=>/^\d+$/.test(a)).map(Number);
const N=num[0]||6,R=num[1]||6,ki=args.indexOf("--k"),K=ki>=0?+args[ki+1]:null;
(async()=>{
  const w=H.load({seed:1});const D=[...w.ev("PRESETS"),...w.ENV_DECKS.decks];const OFF0=w.ev("AI_OFF0");
  if(K)w.ROLL_K=K;
  const snaps=[];const ctp=w.chooseTurnPlan;
  w.chooseTurnPlan=async function(p){const g=w.__G();if(!g.sim&&!w.__measuring&&w.turnPlans(p).length>=3)snaps.push({g:w.cloneState({...g,rec:null,dlog:null,undo:[],ui:{mode:null}}),idx:p.idx});return ctp.apply(this,arguments)};
  w.AI_OFF=[...OFF0];
  for(let i=0;i<N;i++){w.reseed(5000+i*7919);const a=D[Math.floor(w.rnd()*D.length)],b=D[Math.floor(w.rnd()*D.length)];
    await H.play(w,{decks:[w.parseDeckText(a.text),w.parseDeckText(b.text)],search:[true,true]})}
  w.__measuring=true;const real=w.__G();
  const label=pl=>pl?JSON.stringify(Object.keys(pl).sort().map(k=>[k,pl[k]])):"null";
  const out={};
  for(const mode of ["crnなし","crnあり"]){
    w.AI_OFF=mode==="crnあり"?OFF0.filter(x=>x!=="crn"):[...OFF0];
    let agree=0,tot=0,ms=0;
    for(const [si,s] of snaps.entries()){const picks={};
      for(let r=0;r<R;r++){w.reseedCpu(1000+r*104729+si);w.CRN_SALT=r*2654435761>>>0;
        const g=w.cloneState(s.g);w.__setG(g);const t=performance.now();
        const pl=await ctp.call(w,g.P[s.idx]);ms+=performance.now()-t;const k=label(pl);picks[k]=(picks[k]||0)+1}
      agree+=Math.max(...Object.values(picks));tot+=R}
    out[mode]={盤面:snaps.length,くり返し:R,一致率:+(agree/tot*100).toFixed(1)+"%",判断の平均ms:+(ms/tot).toFixed(1)}}
  w.__setG(real);
  console.log(JSON.stringify({ROLL_K:K||"既定",...out},null,1))})();
