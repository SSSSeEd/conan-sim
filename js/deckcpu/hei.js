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
async function attack(t){
  const {p,o,step,hold}=t;
  for(let n=0;n<8;n++){
    const atks=p.field.filter(x=>!hold.has(x)&&canAct(x,p,"chara"));
    const val=y=>lpOf(y)*10+(strongChar(y)?5:0)+(C(y).lv||0);
    const tg=o.field.filter(y=>y.st!=="a"&&!FX.noTarget(p,y)).sort((a,b)=>val(b)-val(a));
    let done=false;
    for(const y of tg){
      const ok=atks.filter(x=>apOf(x)>=apOf(y)&&canAct(x,p,"chara",y));if(!ok.length)continue;
      const so=sonoko(p),pick=ok.sort((a,b)=>so?((C(b).lv||0)>=8)-((C(a).lv||0)>=8)||apOf(a)-apOf(b):apOf(a)-apOf(b))[0];
      await declareAction(p,pick,y);await step();done=true;break}
    if(!done){const k=ciAtkPick(p,o,atks);if(k){await declareAction(p,k.a,k.y);await step();done=true}}
    if(!done||G.over)break}
}
window.DECK_CPU=window.DECK_CPU||{};
DECK_CPU.hei={detect:p=>cnt(p,"B10098")>=3&&cnt(p,"B02018")>=3&&cnt(p,"B06067")>=3,play:()=>0,
  phases:{attackPhase:{on:p=>ai2(p,"deckHei"),run:attack}}};
})();
