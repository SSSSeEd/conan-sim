// 青探偵団の「合体」条件の達成度を測る（読み取りだけ）。node aoprobe.js デッキ名 on|off 1相手あたり試合数 seed
const H=require(require("path").join(__dirname,"../tools/headless"));
const [DECK,MODE,N0,SEED0]=process.argv.slice(2);const N=+N0||10,SEED=+SEED0||1;
const OPP=["緑白平次キッド","黄単松田ミッドレンジ","黒単キャンティコルン","赤単FBI","スタンキッド11/20","白単キッド","青単新一蘭","SeEd青白（WAEbfIhTM）"];
(async()=>{
  const w=H.load({seed:SEED,init:{AI_OFF:[]}});const D=[...w.ev("PRESETS"),...w.ENV_DECKS.decks],AI_OFF0=w.ev("AI_OFF0");
  const me=D.find(d=>d.name===DECK);if(!me)throw new Error("no deck "+DECK);
  const DEF=w.ev("DEF");const G=()=>w.__G();
  const SH=y=>w.ev("isChar")(y)&&w.ev("hasTrait")(y,"少年探偵団");const Cf=w.ev("C");
  let cur=null;const live=()=>!G().sim;
  const names=(xs,f)=>new Set(xs.filter(y=>SH(y)&&(!f||f(y))).map(y=>Cf(y).nm)).size;
  const wrap=(k,fn)=>{const d=DEF[k];const o=d[fn];d[fn]=async function(p,x,...a){const pre=live()&&cur&&p.idx===cur.seat?{t:G().turnNo,file:p.file.length,rmN:names(p.rm),rmL4:names(p.rm,y=>Cf(y).lv===4),solved:p.solved,ev:p.ev.length}:null;
    const r=await o.call(this,p,x,...a);if(pre){pre.under=fn==="enter"&&x&&x.set?x.set.filter(s=>s.under).length:undefined;pre.card=Cf(x||{n:""})?.nm;cur.ev.push({k,...pre})}return r}};
  wrap("0264","enter");wrap("1185","event");wrap("0630","enter");wrap("0631","enter");
  if(DEF["0264"].onAction){const o=DEF["0264"].onAction;DEF["0264"].onAction=async(p,self,actor)=>{if(live()&&cur&&p.idx===cur.seat&&actor===self){const u=self.set.filter(s=>s.under).length;cur.act.push(u)}return o(p,self,actor)}}
  const out=[];
  for(const name of OPP){const o=D.find(d=>d.name===name);if(!o){console.error("なし",name);continue}
    for(let i=0;i<N;i++){const seat=i%2;const ds=[];ds[seat]=w.parseDeckText(me.text);ds[1-seat]=w.parseDeckText(o.text);
      const aiOff=[];aiOff[seat]=MODE==="off"?[...AI_OFF0,"deck"]:AI_OFF0;aiOff[1-seat]=AI_OFF0;
      w.reseed(SEED*1000003+i*31+name.length);
      cur={seat,opp:name,ev:[],act:[],T:[]};
      let lastT=-1;let winner=null;const w0=w.win;w.win=(pl,why)=>{const g=G();if(!g.sim&&!g.over)winner=pl.idx;return w0(pl,why)};
      let err=null;
      try{const st=w.startGame({names:["A","B"],cpu:true,cpu0:true,first:"rand",decks:ds,aiOff});if(st&&st.catch)st.catch(e=>{err=e});
        for(let t=0;!err&&!G().over&&G().turnNo<40&&t<400000;t++){const g=G();
          if(!g.sim&&g.turnNo!==lastT&&g.turn===seat&&g.P){lastT=g.turnNo;const p=g.P[seat];
            const kh=p.hand.filter(y=>/^(B03006|D08021)$/.test(y.n));
            cur.T.push({t:g.turnNo,file:p.file.length,rm:p.rm.length,rmN:names(p.rm),rmL4:names(p.rm,y=>Cf(y).lv===4),kh:kh.length,gh:p.hand.filter(y=>y.n==="B11017").length,ev:p.ev.length,lv:p.level,sv:p.solved,fd:p.field.length})}
          await new Promise(r=>setImmediate(r))}
        for(let t=0;t<200;t++)await new Promise(r=>setImmediate(r));if(err)throw err}
      catch(e){console.error("err",e.message)}finally{w.win=w0}
      cur.win=winner===seat?1:0;cur.turns=G().turnNo;out.push(cur);process.stdout.write(JSON.stringify(cur)+"\n")}}
})();
