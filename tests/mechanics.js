// 効果の仕組みの単体テスト: イベントをキャラにセットする仕組み（set-events.js）と「手札から公開したとき」（reveal.js）
const assert=require("assert");const H=require("../tools/headless");
const {board}=require("./rules.js");
const R="B01019"; // 効果文なしのキャラ Lv2
const D=[R,R,R,R,R,R,R,R]; // デッキ
module.exports=[
  ["検証モード（手札非公開）: ドローした手札は裏向きで、カードの総数と山札の枚数はふつう。公開した手札は本物になる",async w=>{
    const d=w.parseDeckText(w.ev("PRESETS")[0].text);
    await H.play(w,{decks:[d,d],verify:true,vfHidden:true,first:"0"},{maxTurns:2});
    const G=w.__G(),p=G.P[1];const tot=()=>p.deck.length+p.hand.length+p.file.length+p.rm.length+p.ev.length+p.field.length;
    assert.strictEqual(G.rec.verify.hidden,true);
    const dum=()=>p.hand.concat(p.file).filter(x=>x.n==="VFILE").length;
    assert.ok(p.hand.some(x=>x.n==="VFILE"),"手札に裏向きがある");assert.strictEqual(p.vfPool.length,dum());assert.strictEqual(tot(),d.main.length);
    const x=p.hand.find(x=>x.n==="VFILE"),y=p.vfPool[0];w.vfReveal(p,x,y);
    assert.strictEqual(x.n,y.n);assert.strictEqual(p.vfPool.length,dum());assert.strictEqual(tot(),d.main.length)}],
  ["検証モード: 山札の上に置いたカードの順が、そのとおり引かれ、記録（rec.verify）に自動で残る。通常の対戦には残らない",async w=>{
    const d=w.parseDeckText(w.ev("PRESETS")[0].text);
    w.ev("verifyArrange=async function(p,n){const want=p.deck.slice().reverse().slice(0,Math.min(n,2));for(const x of want)p.deck.splice(p.deck.indexOf(x),1);p.deck.unshift(...want);G.rec.verify.picks.push({who:p.idx,n,cards:want.map(x=>C(x).nm)})}");
    await H.play(w,{decks:[d,d],verify:true,note:"テスト",cpu:true,cpu0:true},{maxTurns:3});
    const r=w.__G().rec.verify;assert.strictEqual(r.note,"テスト");assert.ok(r.picks.length>=3,"初手とターン開始で選んでいる");
    assert.ok(r.seq.length>=10&&r.seq.every(e=>e.c&&e.who!=null),"出たカードの順が残る");
    assert.deepStrictEqual(r.seq.slice(0,2).map(e=>e.c),r.picks[0].cards,"先頭に置いたカードが最初に引かれる");
    await H.play(w,{decks:[d,d]},{maxTurns:2});assert.strictEqual(w.__G().rec.verify,undefined)}],
  ["検証モード: FILEには架空のカードが置かれ、山札の枚数はふつうに減る。ネクストヒントで出たら本物になり、カードの総数は変わらない",async w=>{
    const d=w.parseDeckText(w.ev("PRESETS")[0].text);
    await H.play(w,{decks:[d,d],verify:true,first:"0"},{maxTurns:3});
    const G=w.__G(),p=G.P.find(q=>q.file.some(x=>x.n==="VFILE"));assert.ok(p,"FILEに架空のカードがある");const tot=()=>p.deck.length+p.hand.length+p.file.length+p.rm.length+p.ev.length+p.field.length;
    const dum=()=>p.file.filter(x=>x.n==="VFILE").length;
    assert.ok(p.file.every(x=>x.n==="VFILE"||x===p.partner),"FILEは架空のカード");
    assert.strictEqual(p.vfPool.length,dum());assert.strictEqual(tot(),d.main.length,"山札の枚数はふつうに減る");
    const hand=p.hand.length;await w.nextHint(p);
    assert.strictEqual(p.hand.length,hand+1);assert.ok(p.hand.every(x=>x.n!=="VFILE"),"手札に来たら中身が決まる");
    assert.strictEqual(p.vfPool.length,dum());assert.strictEqual(tot(),d.main.length)}],
  ["かみなり斬り: AP8000以下をリムーブし、レベル8以上の［YAIBA］にセット、デッキの上3枚をリムーブ。鉄刃 B06046 はセットされてアクティブに",async w=>{
    const G=board(w,{p0:{field:["B06046"],hand:["B06062"],deck:D},p1:{field:[R]}});const p=G.P[0],[h]=p.field,[ev]=p.hand;h.st="s";
    await w.FX.event(p,ev);
    assert.strictEqual(G.P[1].field.length,0);assert.ok(h.set.some(s=>s.c===ev&&s.up),"セットされている");
    assert.strictEqual(p.deck.length,D.length-3);assert.strictEqual(h.st,"a")}],
  ["せんぷう剣: 相手のレベル7以下を手札に移し、セットされたキャラは自分のターン中AP＋2000",async w=>{
    const G=board(w,{p0:{field:["B06046"],hand:["B06063"]},p1:{field:[R]}});const p=G.P[0],[h]=p.field;
    await w.FX.event(p,p.hand[0]);
    assert.strictEqual(G.P[1].hand.length,1);assert.strictEqual(w.apOf(h),10000);G.turn=1;assert.strictEqual(w.apOf(h),8000)}],
  ["刃新陰流風車: アクティブ状態のキャラを指定してアクションでき、相手ターンにリムーブされると［YAIBA］がスリープで登場",async w=>{
    const G=board(w,{p0:{field:["B06046"],hand:["B06064"],rm:["B06055"]}});const p=G.P[0],[h]=p.field,ev=p.hand[0];
    assert.strictEqual(w.hitsActive(h,p),false);await w.FX.event(p,ev);assert.strictEqual(w.hitsActive(h,p),true);
    G.turn=1;w.removeCard(h,"テスト");await w.runQueue();
    assert.ok(p.rm.includes(ev),"イベントはリムーブエリアへ");
    assert.deepStrictEqual(p.field.map(x=>[w.C(x).nm,x.st]),[["カゲトラ","s"]])}],
  ["刃新陰流風車: 自分のターンにリムーブされたときは登場しない",async w=>{
    const G=board(w,{p0:{field:["B06046"],hand:["B06064"],rm:["B06055"]}});const p=G.P[0],[h]=p.field;
    await w.FX.event(p,p.hand[0]);w.removeCard(h,"テスト");await w.runQueue();assert.strictEqual(p.field.length,0)}],
  ["鉄刃 B06047: 手札の【白】の［YAIBA］イベントをレベル－1",async w=>{
    const G=board(w,{p0:{field:["B06047"],hand:["B06062",R]}});const p=G.P[0];
    assert.strictEqual(w.FX.handLevel(p,p.hand[0]),6);assert.strictEqual(w.FX.handLevel(p,p.hand[1]),null)}],
  ["公開したとき: 宣言の効果を解決してから発動する（工藤新一 B06004 の公開 → 毛利蘭 B09004 はその後）",async w=>{
    const G=board(w,{p0:{field:["B06004","B09004"],hand:["B09004",R,R]},p1:{field:[R]}});const p=G.P[0],[s]=p.field;const o=G.P[1];
    const a=w.FX.abilities(p,s).find(a=>a.ok);await w.FX.useAbility(p,s,a);
    assert.strictEqual(o.deck.length,6,"相手のキャラはデッキの下へ（毛利蘭の効果が先に割り込んでいない）");
    assert.strictEqual(p.hand.length,3,"対象がもういないので毛利蘭の効果は使わない")}],
  ["毛利蘭 B10006: ［毛利蘭］を公開したらアクティブになりAP＋1000（事件青＆黒・FILE5）。オートフェイズにはアクティブにならない",async w=>{
    const G=board(w,{p0:{field:["B10097","B10006","B06004"],hand:["B09004"],file:[R,R,R,R,R]},p1:{field:[R]}});const p=G.P[0],[rb,ran]=p.field;
    p.caseC=w.inst("B08094");ran.st="s";
    const a=w.FX.abilities(p,rb).find(a=>a.ok);assert.ok(a,"毛利蘭＆ベルモットの宣言が使える");await w.FX.useAbility(p,rb,a);
    assert.strictEqual(G.P[1].field.length,0);assert.strictEqual(ran.st,"a");assert.strictEqual(w.apOf(ran),w.C(ran).ap+1000);
    assert.ok(w.FX.noAutoWake(ran))}],
  ["ターン終了時の効果が2つ以上なら、人は順番を選ぶ（1つならそのまま、CPUは選ばない）",async w=>{
    const G=board(w,{p0:{field:["B06046","B06046"]}});const p=G.P[0];
    await w.FX.endTurn(p);p.cpu=false;
    await assert.rejects(()=>w.FX.endTurn(p),/orderCards/);
    p.field.pop();await w.FX.endTurn(p)}],
  ["コンボ表: parts がそろっていれば行動を先に行う（表が空・ai2 の combo2 がオフなら何もしない）",async w=>{
    const G=board(w,{p0:{field:["B06004"],hand:["B09004",R],file:[R,R,R,R,R,R,R,R,R]},p1:{field:[R]}});const p=G.P[0];const T=w.ev("COMBO2");
    assert.strictEqual(w.comboNow(p),null,"表が空なら無し");
    T.push({parts:[{n:"B06004",where:"現場"},{n:"B09004",where:"手札"}],act:{kind:"hand",n:"B09004"}});
    try{const c=w.comboNow(p);assert.ok(c&&c.x.n==="B09004");
      T[0].parts[1].n="B99999";assert.strictEqual(w.comboNow(p),null,"手札にないカードなら無し")}finally{T.length=0}}],
  ["検証モード: デッキに無いカードを足すと、山札のまだ見えていない1枚と差し替わり（枚数は同じ）、記録の verify.edits に残る",async w=>{
    const d=w.parseDeckText(w.ev("PRESETS")[0].text);
    await H.play(w,{decks:[d,d],verify:true,first:"0"},{maxTurns:1});
    const G=w.__G(),p=G.P[0],n=p.deck.length,keep=p.deck.slice(0,2),k=w.CARD_DB.find(c=>c.t==="キャラ"&&!d.main.includes(c.n)&&w.canPlayColor(c,p));
    const x=w.vfAddOutside(p,k,keep);
    assert.strictEqual(p.deck.length,n);assert.ok(p.deck.includes(x)&&x.n===k.n);assert.ok(keep.every(y=>p.deck.includes(y)),"選んだカードは外さない");
    assert.strictEqual(G.rec.verify.edits[0].add,k.nm)}],
  ["現場を離れるキャラのセット札: リムーブされると全てリムーブエリアへ／detachだけで離れても漏れない／手札・デッキ底へ戻っても同様",async w=>{
    for(const how of ["rm","detach","hand","deckBottom"]){
      const G=board(w,{p0:{field:["B06046"],hand:["B06062"],deck:D},p1:{field:[R]}});const p=G.P[0],[h]=p.field,ev=p.hand.shift();
      h.set=[{c:ev,up:true}];
      if(how==="rm")w.removeCard(h,"テスト");else if(how==="detach"){w.detach(h);p.hand.push(h)}
      else if(how==="hand")w.FX.toHand?w.FX.toHand(h):(w.detach(h),p.hand.push(h));else{w.detach(h);p.deck.push(h)}
      assert.ok(p.rm.includes(ev),how+": セット札がリムーブエリアにある");assert.strictEqual((h.set||[]).length,0,how+": セットが空")}}],
];
