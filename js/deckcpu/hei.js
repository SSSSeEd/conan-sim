"use strict";
// デッキ専用CPU: 白緑（白緑A WAteWH2uV・白緑B WCETtQrCN・検証用白緑 G0IWVLbz。パートナー黒羽快斗B05043・事件 狙われた唇B10101）
// SeEd の方針（12/3）: 突撃をたくさん出して、たくさんアクションして、アクティブに戻して、除去して、事件解決。ミッドレンジ。
// 手札の点数（5案）・重みの自動調整は差が出なかったので、手番の段階を白緑用に上書きする（SeEd 12/3「専用にしたら？オーバーロードする感じで」）。
// スイッチ deckHei（既定オフ、AI_OFF0）
(function(){
const all=p=>[...p.hand,...p.deck,...p.field,...p.file,...p.rm,...(p.ev||[])];
const cnt=(p,id)=>all(p).filter(x=>x.n===id).length;
// 園子B10036: ターン終了時にLv8以上を1体アクティブに戻す。平次＆キッドB10098（場かパートナーエリア）: Lv8以上はコンタクト中AP+2000
const sonoko=p=>p.field.some(y=>y.n==="B10036");
// キャラへのアクション（白緑版）: 倒せるスリープ中の相手は、価値が低くても（LP0・Lv2でも）取りに行く。除去してアクティブに戻すのがこのデッキの動き。
//   アクションするのは、園子がいればLv8以上（ターン終了時に1体起きるのでガード役が残る）、いなければAPが足りる中で一番低いキャラ
// 重み（tools/hei_tune.js が自己対戦で調整する。heiW（測定用の道具、既定オフ）の席だけ window.HEI_W で上書き）
//   th: 倒しに行く相手の点数の下限（−1＝全部） / wl: 相手のLP1つの点数 / s8: 園子がいればLv8以上で攻める（1/0） / rk: LP1以上の（推理できる）キャラは、点数がこれ未満の相手には使わない
const W0={th:-1,wl:10,s8:1,rk:0};
const wOf=p=>ai2(p,"heiW")&&window.HEI_W?{...W0,...window.HEI_W}:W0;
async function attack(t){
  const {p,o,step,hold}=t;const W=wOf(p);
  for(let n=0;n<8;n++){
    const atks=p.field.filter(x=>!hold.has(x)&&canAct(x,p,"chara"));
    const val=y=>lpOf(y)*W.wl+(strongChar(y)?5:0)+(C(y).lv||0);
    const tg=o.field.filter(y=>y.st!=="a"&&!FX.noTarget(p,y)&&val(y)>=W.th).sort((a,b)=>val(b)-val(a));
    let done=false;
    for(const y of tg){
      const ok=atks.filter(x=>apOf(x)>=apOf(y)&&canAct(x,p,"chara",y)&&!(lpOf(x)>=1&&val(y)<W.rk));if(!ok.length)continue;
      const so=W.s8&&sonoko(p),pick=ok.sort((a,b)=>so?((C(b).lv||0)>=8)-((C(a).lv||0)>=8)||apOf(a)-apOf(b):apOf(a)-apOf(b))[0];
      await declareAction(p,pick,y);await step();done=true;break}
    if(!done){const k=ciAtkPick(p,o,atks);if(k){await declareAction(p,k.a,k.y);await step();done=true}}
    if(!done||G.over)break}
}
// ---- 小さな強化学習（SeEd 12/4「強化学習で」）: 宣言能力を使うかを、本番の手番の一部でくじ（ε）にして、勝ち負けから局面ごとの良し悪しを学ぶ ----
// 対象: 平次＆キッドB10098 の宣言（スリープ＋パートナーエリアへ移して、リムーブエリアの快斗を登場）を使うタイミング（hk）、瀬戸瑞紀B03055 の宣言（自分をリムーブしてLv5以上をスリープ）を使うタイミング（se）
// 局面 ctx = 局面（序盤/中盤/終盤）|相手のスリープ中のキャラ数（0/1/2+）|証拠の差（−/0/＋）
// 集める: window.HEI_RL={eps}（tools/hei_rl.js が設定。探索の試しの中ではくじを引かない）。席の p.heiRL に {k,c,a,pi} を残す
// 12/4 の学習結果（表 HK とスイッチ deckHeiRL）は4000戦で差が出ず不採用。くじでデータを集める部分だけ道具として残す（CPULOG.md）
const ctxOf=p=>{const o=opp(p),os=Math.min(2,o.field.filter(y=>y.st!=="a").length),d=p.ev.length-o.ev.length;
  return deckPhase(p)+"|"+os+"|"+(d<0?"-":d>0?"+":"0")};
function abCan(p,x,ab,def){
  let c;
  if(x.n==="B10098"&&/パートナーエリアに移す/.test(ab.label))c="hk|"+ctxOf(p);
  else if(x.n==="B03055"){const o=opp(p),mx=Math.max(0,...o.field.filter(y=>y.st==="a").map(lvOf));c="se|"+deckPhase(p)+"|"+(mx>=8?"8+":mx>=7?"7":mx>=5?"5-6":"-")+"|"+(o.field.filter(y=>y.st==="a").length>=2?"2+":"1")}
  else return def;
  const R=window.HEI_RL;if(!R||G.sim)return def;
  if(x.rlT===G.turnNo)return x.rlV; // 同じ手番に何度も聞かれても、くじは1回
  const rnd=R.rand||Math.random,r=rnd()<R.eps,a=r?rnd()<0.5:def,pi=(a===def?1-R.eps:0)+R.eps*0.5;
  (p.heiRL=p.heiRL||[]).push({k:c.slice(0,2),c,a:a?1:0,pi,t:G.turnNo});x.rlT=G.turnNo;x.rlV=a;return a}
// 推理か事件アクションか（ca）: 共通の actorPhase と同じ流れで、両方できるキャラのところだけ判断を差し替える（くじ・学んだ表）
//   局面 = 局面|証拠の差（−/0/＋）|相手の証拠（0-2/3-4/5+）|そのキャラのLP（1/2+）。既定は共通の caseFirst
function caDecide(p,o,x,def){
  const d=p.ev.length-o.ev.length,oe=o.ev.length;
  const c="ca|"+deckPhase(p)+"|"+(d<0?"-":d>0?"+":"0")+"|"+(oe>=5?"5+":oe>=3?"3-4":"0-2")+"|"+(lpOf(x)>=2?"2+":"1");
  const R=window.HEI_RL;if(!R||G.sim)return def;
  const rnd=R.rand||Math.random,r=rnd()<R.eps,a=r?rnd()<0.5:def,pi=(a===def?1-R.eps:0)+R.eps*0.5;
  (p.heiRL=p.heiRL||[]).push({k:"ca",c,a:a?1:0,pi,t:G.turnNo});return a}
async function actorRL(t){
  const {p,o,step,hold}=t;
  const keep=t.plan.keep!=null?t.plan.keep:t.def.resist||t.fin.on?0:p.field.length>=3?1:0;
  const actors=p.field.filter(x=>x.st==="a"&&!hold.has(x)&&!(ai2(p,"holdMis")&&(staticKw(x,p).misread||0)>0)).sort((a,b)=>lpOf(b)-lpOf(a));
  const wary=waryNow(p,o,t.def);
  let left=actors.length;
  for(const x of actors){
    if(G.over)return;
    if(left<=keep)break;
    const canCase=!t.fin.on&&o.ev.length>0&&canAct(x,p,"case"),canRe=lpOf(x)>=1&&canAct(x,p,"reason");
    const cf=caseFirst(p,o,x,t,wary),goCase=canCase&&canRe?caDecide(p,o,x,cf):cf;
    if(goCase&&canAct(x,p,"case")&&o.ev.length>0){await declareAction(p,x,"case");left--;await step();continue}
    if(canRe){await reason(p,x);left--;await step();continue}
    if(canCase){await declareAction(p,x,"case");left--;await step()}
  }
}
// 突撃で出たばかりのキャラ（白緑版、スイッチ deckHeiRush）: 共通の rushPhase は探索の案（plan.act）が無いと動かさない。白緑は突撃で出して動くのが軸なので、
//   案が「動かさない（stay）」でも守りでもなければ、倒せるスリープ中の相手（価値が低くても）を先に取り、いなければ事件にアクションする
async function rush(t){
  const {p,o,plan,step,hold,def,fin}=t;
  if(plan.act==="stay"||def.resist||fin.on)return rushPhase(t);
  const W=wOf(p),val=y=>lpOf(y)*W.wl+(strongChar(y)?5:0)+(C(y).lv||0);
  const rs=p.field.filter(x=>x.fresh&&x.st==="a"&&x!==p.partner&&(canAct(x,p,"chara")||canAct(x,p,"case"))).sort((a,b)=>apOf(b)-apOf(a));
  if(rs.length&&G.sim)G.sim.rushSeen=true;
  for(const x of rs){
    if(G.over||!p.field.includes(x)||x.st!=="a")continue;
    const tg=o.field.filter(y=>y.st!=="a"&&!FX.noTarget(p,y)&&canAct(x,p,"chara",y)&&apOf(x)>=apOf(y)).sort((a,b)=>val(b)-val(a))[0];
    if(tg){await declareAction(p,x,tg);await step();continue}
    if(o.ev.length>0&&canAct(x,p,"case")){await declareAction(p,x,"case");await step()}}
}
window.DECK_CPU=window.DECK_CPU||{};
DECK_CPU.hei={detect:p=>cnt(p,"B10098")>=3&&cnt(p,"B02018")>=3&&cnt(p,"B06067")>=3,play:()=>0,abCan,
  phases:{rushPhase:{on:p=>ai2(p,"deckHeiRush"),run:rush},attackPhase:{on:p=>ai2(p,"deckHei"),run:attack},actorPhase:{on:()=>!!window.HEI_RL,run:actorRL}}};
})();
