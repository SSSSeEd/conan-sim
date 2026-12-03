"use strict";
// デッキ専用CPU: 検証用白緑（公式レシピ G0IWVLbz、プリセット「検証用白緑（G0IWVLbz）」。パートナー黒羽快斗B05043・事件 狙われた唇B10101）
// SeEdの方針（12/3）: 突撃のキャラをたくさん出して、たくさんアクションして、アクティブに戻して、除去しながら事件を解決する。アグロほど速くないミッドレンジ型
// 軸: 突撃要員（中森B06067・快斗B10038・京極B10037・Lv5の突撃）を出す → 園子B10036・平次B02018でアクティブに戻して2回目のアクション
//     平次B02018の宣言でデッキをリムーブエリアへ貯め、平次＆キッドB10098の宣言で快斗B10038を登場させる
// 手札のカードを使う優先度への加点だけ（aoshonen.js と同じ形）。スイッチ deckHei（既定オフ、AI_OFF0）
(function(){
const all=p=>[...p.hand,...p.deck,...p.field,...p.file,...p.rm,...(p.ev||[])];
const cnt=(p,id)=>all(p).filter(x=>x.n===id).length;
const chars=p=>p.field.filter(y=>C(y).t==="キャラ");
const hasLv8=p=>chars(p).some(y=>(C(y).lv||0)>=8);
function hei(p,x){
  const id=x.n,ph=deckPhase(p),e=ph==="early",l=ph==="late";
  const kaito=p.rm.some(y=>y.n==="B10038");           // B10098 が登場させられる相手（突撃つきLv8以下の［服部平次］［怪盗キッド］＝快斗）
  switch(id){
    case"B10098":return kaito?30:-5;                   // 平次＆キッド: リムーブに快斗がいるときに出す
    case"B02018":return 25;                            // 平次Lv8: 宣言でデッキをリムーブへ貯め、セットで再アクション
    case"B06067":case"B10038":return 20;               // Lv8の突撃
    case"B10037":return 15;                            // 京極Lv7: 突撃
    case"B10036":return hasLv8(p)?28:4;                // 園子: ターン終了時にLv8以上をアクティブに戻す
    case"B06055":case"D03006":return e?10:16;          // Lv5の突撃（パートナー白）
    case"PR178":return p.rm.some(y=>C(y).t==="キャラ"&&(C(y).lv||0)<=6&&(C(y).lv||0)>=5)?18:e?-5:6; // 助けて平次: リムーブからLv6以下を登場
    case"B10039":case"D03014":return e?25:8;           // 白馬・Ladies: サーチ（序盤）
    case"B03055":return 10;                            // 瀬戸: Lv5以上をスリープ
    case"B02048":case"B04033":return e?8:-8;           // Lv2: 序盤の証拠貯め要員
  }
  return l?0:0}
window.DECK_CPU=window.DECK_CPU||{};
DECK_CPU.hei={detect:p=>cnt(p,"B10098")>=3&&cnt(p,"B02018")>=3&&cnt(p,"B06067")>=3,play:(p,x)=>ai2(p,"deckHei")?hei(p,x):0};
})();
