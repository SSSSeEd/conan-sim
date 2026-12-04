"use strict";
// デッキ専用CPU 3つ（黄単警察学校組・白単キッド・黄単松田ミッドレンジ）。方針は notes/deck-cpu-drafts-2026-12-01.md（SeEd「概ね良い」）
// どれも「手札のカードを使う優先度への加点」だけ（aoshonen.js と同じ形）。スイッチは deckKei / deckKid / deckMat（3つとも既定オン、AI_SWITCH。12/01 の測定で採用）
(function(){
const all=p=>[...p.hand,...p.deck,...p.field,...p.file,...p.rm,...(p.ev||[])];
const cnt=(p,id)=>all(p).filter(x=>x.n===id).length;
const nm=x=>(C(x)||{}).nm;
const early=p=>deckPhase(p)==="early",late=p=>deckPhase(p)==="late";
const rmHas=(p,f)=>p.rm.some(x=>C(x).t==="キャラ"&&f(C(x)));
const police=c=>/警察/.test(c.ct||""),keishi=c=>/警視庁/.test(c.ct||"");
const oppChars=p=>opp(p).field.filter(y=>C(y).t==="キャラ");

// ---- 黄単警察学校組 ----
const KEI_GROUP=["降谷零","諸伏景光","伊達航","萩原研二","松田陣平"];
function kei(p,x){
  const c=C(x),id=x.n,e=early(p),o=oppChars(p);
  const grp=p.field.filter(y=>KEI_GROUP.includes(nm(y)));
  const pol=p.field.filter(y=>police(C(y))).length;
  switch(id){
    case"B10077":return e?40:15;                      // 萩原研二: 登場時に組のキャラをサーチ
    case"B10078":case"B09087":case"D11013":return e?14:-8; // Lv2の組: 場に組の名前を増やす要員
    case"B10068":return o.some(y=>(C(y).ap||0)<=8000)?22:0; // 諸伏Lv8: 登場時の除去
    case"PR132":return 12;
    case"B10066":return 10;                            // 伊達: 突撃
    case"B10065":return grp.length>=1?30:-15;          // 松田＆萩原: 組のキャラが場にいるときに出す（ターン中の登場ごとに除去）
    case"B10067":return late(p)||p.solved?15:0;
    case"D05003":return late(p)?20:0;                  // 迅速で最後の推理
    case"B02072":return pol>=3?25:-15;                 // 降谷Lv8: 捜査Xは警察が多いほど強い
    case"B08074":return 8;
    case"B10073":return -40;                           // 鬼塚: 効果で出して引く
    case"B04083":return e?20:0;
  }
  return 0}

// ---- 白単キッド ----
function kid(p,x){
  const c=C(x),id=x.n,e=early(p),o=opp(p);
  const kidsOnField=p.field.filter(y=>nm(y)==="怪盗キッド").length;
  const mySleep=p.field.filter(y=>y.st==="s").length,opSleep=o.field.filter(y=>y.st==="s").length;
  switch(id){
    case"B04033":case"B09043":return e?18:6;           // Lv2の怪盗キッド: 同名を並べる
    case"B04040":return e?25:5;                        // Ladies♡: サーチ＋登場
    case"B09036":return kidsOnField>=1?30:-5;          // 同名が場にいると宣言で除去
    case"D03002":return p.ev.length<o.ev.length+1?25:5;// 登場時スタン＋証拠: 遅れているとき
    case"B02038":return 10;
    case"B05045":return 15;
    case"B06071":return opSleep>mySleep+1?25:-35;      // 閃光弾: 相手のスリープが多いときだけ
    case"D03003":return late(p)?25:0;
    case"B07053":return p.hand.some(y=>["怪盗キッド","黒羽快斗"].includes(nm(y)))?8:0;
    case"PR137":return 6;
  }
  return 0}

// ---- 黄単松田ミッドレンジ ----
function mat(p,x){
  const id=x.n,e=early(p),o=oppChars(p);
  switch(id){
    case"B06088":return e?30:5;                        // 宮本Lv4: 登場時サーチ
    case"B10078":case"D11013":return e?12:-6;
    case"B04083":return e?20:0;
    case"B07080":return o.length?30:-10;               // 風見Lv8: 登場時の除去
    case"B06085":return o.length||opp(p).ev.length?25:5; // 松田Lv8: 毎ターン宣言
    case"B06084":return o.length?25:0;
    case"B06087":return late(p)||p.solved?25:5;        // 千速Lv7: 突撃
    case"B09075":return rmHas(p,c=>police(c)&&(c.lv||0)<=6)?20:0; // 疾風・リムーブエリアの警察を出す
    case"D11014":return rmHas(p,c=>police(c)&&(c.lv||0)<=5)&&p.hand.length>=2?10:-20;
    case"PR187":return rmHas(p,c=>keishi(c)&&(c.lv||0)<=4)?25:-25; // 目暮: リムーブエリアの警視庁を事件突撃で出す
    case"D11008":return 12;
    case"D05009":return 8;
    case"B04076":return late(p)?20:0;
    case"B05095":return -4;
  }
  return 0}

window.DECK_CPU=window.DECK_CPU||{};
DECK_CPU.kei={detect:p=>cnt(p,"B10065")>=3&&cnt(p,"B10066")>=3,play:(p,x)=>ai2(p,"deckKei")?kei(p,x):0};
DECK_CPU.kid={detect:p=>cnt(p,"B05045")>=3&&cnt(p,"B09036")>=3&&cnt(p,"D03002")>=3,play:(p,x)=>ai2(p,"deckKid")?kid(p,x):0};
DECK_CPU.mat={detect:p=>cnt(p,"B06085")>=3&&cnt(p,"B07080")>=3,play:(p,x)=>ai2(p,"deckMat")?mat(p,x):0};
})();
