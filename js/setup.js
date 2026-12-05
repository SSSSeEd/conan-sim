"use strict";
// ================= 下部タブ（対戦／デッキ／記録／検証／フィードバック） =================
const TABS=[["play","対戦",'<path d="M5 19 19 5M14 5h5v5M5 5l14 14"/>'],
  ["decks","デッキ",'<rect x="4" y="7" width="11" height="14" rx="2"/><path d="M9 4h8a2 2 0 0 1 2 2v11"/>'],
  ["rec","記録",'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'],
  ["vf","検証",'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>'],
  ["fb","フィードバック",'<path d="M4 5h16v11H9l-5 4z"/>']];
function curTab(){let t="play";try{t=localStorage.getItem("conan-sim-tab")||"play"}catch(e){}return TABS.some(x=>x[0]===t)?t:"play"}
function showTab(t){
  try{localStorage.setItem("conan-sim-tab",t)}catch(e){}
  document.querySelectorAll("#setup .tabp").forEach(e=>e.hidden=e.dataset.tab!==t);
  const TB=document.getElementById("tabbar");
  TB.innerHTML=TABS.map(([k,l,ic])=>`<button data-t="${k}" ${k===t?'class="on" aria-current="page"':""}><svg viewBox="0 0 24 24" aria-hidden="true">${ic}</svg><span>${l}</span></button>`).join("");
  TB.querySelectorAll("button").forEach(b=>b.onclick=()=>{showTab(b.dataset.t);scrollTo(0,0)});
}

// ================= セットアップ画面 =================
function showSetup(){document.documentElement.classList.remove("spectate");
  G=null;
  document.getElementById("app").hidden=true;const S=document.getElementById("setup");S.hidden=false;const TB=document.getElementById("tabbar");TB.hidden=false;
  let saved={};try{saved=JSON.parse(localStorage.getItem("conan-sim-setup")||"{}")}catch(e){}
  const tab=curTab();
  S.innerHTML=`<div class="tabp" data-tab="play"><div><h1 style="font-size:24px">コナンTCG 卓上シミュレータ</h1>
   <div class="hint">ルールマニュアル Ver.2.5 準拠の進行（オート・手札の使用・ネクストヒント・推理・アクション・ガード・コンタクト・ミスリード・ヒラメキ・リフレッシュ・事件解決）を自動で処理します。カード個別の効果は表示のみで、右パネルの手動操作で処理します。収録カード ${window.CARD_DB.length} 枚。</div></div>
   <div class="cols">
    ${[0,1].map(i=>`<div class="box"><b>${i===0?"あなた（下側）":"相手（上側）"}</b>
      <div class="row"><input id="nm${i}" value="${esc(saved["nm"+i]||(i?"相手":"あなた"))}" size="10" aria-label="名前">
      ${i===1?`<label><input type="checkbox" id="cpu1" ${saved.cpu1===false?"":"checked"}> CPUが操作</label>`:`<label><input type="checkbox" id="cpu0"> CPUが操作（観戦）</label>`}</div>
      <div class="row"><select id="ps${i}" aria-label="デッキ一覧">${deckOptions(i,i===1?saved.cpu1!==false:false)}</select><button data-s="${i}">このデッキを使う</button></div>
      <div class="row"><label title="全45デッキの総当たり（CPU同士）で勝率が上位${DECK_TOP_N}のデッキだけをデッキ一覧に出します。外すとすべて出します"><input type="checkbox" class="topOnly" ${deckTopOnly()?"checked":""}> 勝率上位${DECK_TOP_N}デッキだけ</label></div>
      <div class="row"><button data-r="${i}" title="勝率上位${DECK_TOP_N}デッキの中からランダムに選びます">上位からランダム</button></div>
      <div class="row"><input id="sh${i}" placeholder="共有ID 例: X3zM3U7m" size="16"><button data-f="${i}">conan-tcg-appから読込</button></div>
      <div class="dprev" id="dpv${i}"></div>
      <textarea id="dk${i}" hidden spellcheck="false" aria-label="デッキリスト">${esc(saved["dk"+i]||PRESETS[i?1:0].text)}</textarea>
      <div class="dmsg" id="dm${i}"></div></div>`).join("")}
   </div>
   <div class="row"><label>先攻: <select id="first"><option value="rand">ランダム</option><option value="0">あなた</option><option value="1">相手</option></select></label>
     <label title="自分の山札の並びを表示するボタンを出します。実物のカード（プレイマット）で、アプリと同じ順に山札を積むためのものです。CPUの動きは変わりません"><input type="checkbox" id="real" ${saved.real?"checked":""}> 実物のカードで遊ぶ（山札の並びを表示）</label>
     <label title="6ターン（各自3手番）で対戦を止め、証拠・現場・手札を比べます。マリガンと序盤の練習用。勝敗の記録には入りません"><input type="checkbox" id="opening" ${saved.opening?"checked":""}> 序盤練習（6ターンで終了）</label>
     <button class="primary" id="go" style="font-size:14px;padding:8px 18px">対戦開始</button></div>
   <div class="hint">デッキリストの書き方: 1行に「カードNo x枚数」。パートナーと事件はカードNoを書けば自動で判別します。conan-tcg-app の共有IDでの読込はブラウザから直接通信するため、環境によっては失敗します。その場合はリストを貼り付けてください。<br>
   操作: カードをクリックすると右パネルに操作が出ます。アクション［キャラ］は対象（赤く点滅）をクリック、Escでキャンセル。デッキ・FILE・証拠・リムーブの枚数をクリックすると中身と手動操作が開きます。</div>
   </div>
   <div class="tabp" data-tab="decks"><h2>デッキ</h2><div class="box" id="myBox"></div><div class="box" id="fillBox"></div></div>
   <div class="tabp" data-tab="rec"><h2>記録</h2><div class="box" id="recBox"></div></div>
   <div class="tabp" data-tab="vf"><h2>検証（動画の再現）</h2><div class="box" id="vfBox"></div></div>
   <div class="tabp" data-tab="fb"><h2>フィードバック</h2><div class="box"><b>アプリへの改善点・CPUへの要望</b>
    <div class="hint">気づいたことを書いて送ると、GitHubのIssueとして届きます（対戦後の画面からも書けます）。</div>
    <div class="row"><button class="primary" id="fbTop">フィードバックを書く</button></div></div>
    <div class="box"><b>対戦記録から傾向を見る</b>
    <div class="hint">使われなかったカードや使い残しなどの傾向が見られます（書き出したJSONを読み込んでも同じです）。</div>
    <div class="row"><button id="recFb" class="primary">この端末の記録でフィードバック</button><button id="recImp">記録JSONを読み込んでフィードバック</button></div></div></div>`;
  showTab(tab);
  renderRecords();renderMyDecks();renderFill();
  const isCpu=i=>document.getElementById("cpu"+i).checked;
  const preview=(i,d)=>{const B=document.getElementById("dpv"+i);B.innerHTML="";
    if(!d.partner||!d.caseN)return;
    const cnt={};for(const n of d.main)cnt[n]=(cnt[n]||0)+1;
    const key=[...new Set(d.main)].filter(n=>DB[n]&&DB[n].t==="キャラ").sort((a,b)=>(DB[b].lv||0)-(DB[a].lv||0)||cnt[b]-cnt[a])[0]; // レベルが一番高いキャラ（MR・レベル8など）
    for(const [lab,n] of [["事件",d.caseN],["パートナー",d.partner],["主力",key]]){if(!n||!DB[n])continue;
      const w=document.createElement("div");w.className="dpc";w.innerHTML=`<div class="meta">${lab}</div>`;const x=inst(n),el=cardEl(x);el.onclick=()=>showPeek(x);w.appendChild(el);B.appendChild(w)}};
  const chk=i=>{const d=parseDeckText(document.getElementById("dk"+i).value);preview(i,d);const w=[...d.errors,...validateDeck(d)];const m=document.getElementById("dm"+i);
    if(!w.length&&isCpu(i)&&!cpuReady(d)){const r=autoRate(d);
      w.push(`CPUは効果がすべて自動で処理されるデッキだけ使えます（このデッキは ${r.pct}%）。未自動化: ${[...new Set(r.ng.map(c=>c.nm))].join("、")}`)}
    if(w.length){m.className="dmsg bad";m.textContent=w.join("\n")}else{m.className="dmsg good";m.textContent=`OK: ${C({n:d.partner}).nm} / ${C({n:d.caseN}).nm} / 40枚`}return {d,w}};
  for(const i of [0,1]){
    const ta=document.getElementById("dk"+i);ta.oninput=()=>chk(i);chk(i);
    S.querySelector(`[data-s="${i}"]`).onclick=()=>{const d=deckByKey(document.getElementById("ps"+i).value);if(d){ta.value=d.text;chk(i)}};
    document.getElementById("ps"+i).onchange=()=>S.querySelector(`[data-s="${i}"]`).click();
    S.querySelector(`#ps${i}`).closest(".box").querySelector(".topOnly").onchange=e=>{setDeckTopOnly(e.target.checked);
      for(const j of [0,1]){const ps=document.getElementById("ps"+j),v=ps.value;ps.innerHTML=deckOptions(j,isCpu(j));if([...ps.options].some(o=>o.value===v))ps.value=v;
        const c=S.querySelectorAll(".topOnly")[j];if(c)c.checked=e.target.checked}};
    document.getElementById("cpu"+i).onchange=()=>{const ps=document.getElementById("ps"+i),v=ps.value;ps.innerHTML=deckOptions(i,isCpu(i));
      if([...ps.options].some(o=>o.value===v))ps.value=v;chk(i)};
    S.querySelector(`[data-r="${i}"]`).onclick=()=>{const c=[],gs=deckGroups(),envSet=new Set(gs.find(x=>x[1]==="v")[2]);for(const [,g,arr] of gs)if(g!=="m")arr.forEach((d,k)=>{if((g==="p"||g==="e")&&envSet.has(d))return;const r=deckRank(d);if(r!==null&&r<DECK_TOP_N&&(!isCpu(i)||cpuReady(parseDeckText(d.text))))c.push(g+":"+k)});
      if(!c.length)return;const ps=document.getElementById("ps"+i),v=c[Math.floor(Math.random()*c.length)];if(![...ps.options].some(o=>o.value===v))ps.innerHTML=deckOptions(i,isCpu(i));ps.value=v;ps.onchange()};
    S.querySelector(`[data-f="${i}"]`).onclick=async()=>{const id=shareIdOf(document.getElementById("sh"+i).value);const m=document.getElementById("dm"+i);
      m.className="dmsg";m.textContent="読込中…";try{const r=await fetchShareDeck(id);ta.value=r.text;chk(i);m.textContent+=`（${r.name}）`}catch(e){m.className="dmsg bad";m.textContent="読み込めませんでした（"+e.message+"）。リストを貼り付けてください。"}};
  }
  document.getElementById("fbTop").onclick=()=>feedbackPage(null);
  const go=verify=>{
    const a=chk(0),b=chk(1);
    if(!a.d.partner||!a.d.caseN||!b.d.partner||!b.d.caseN||a.d.main.length<10||b.d.main.length<10){toast("デッキを確認してください");return}
    if(!verify&&[a,b].some((x,i)=>isCpu(i)&&!cpuReady(x.d))){toast("CPUのデッキは効果がすべて自動のものにしてください");return}
    const cfg={decks:[a.d,b.d],names:[document.getElementById("nm0").value||"あなた",document.getElementById("nm1").value||"相手"],cpu:document.getElementById("cpu1").checked,cpu0:document.getElementById("cpu0").checked,first:document.getElementById("first").value,real:document.getElementById("real").checked,opening:document.getElementById("opening").checked};
    if(verify){cfg.verify=true;cfg.cpu=false;cfg.cpu0=false;cfg.note=verify.note;cfg.first=verify.first;cfg.vfHidden=!!verify.hidden}
    try{localStorage.setItem("conan-sim-setup",JSON.stringify({nm0:cfg.names[0],nm1:cfg.names[1],dk0:document.getElementById("dk0").value,dk1:document.getElementById("dk1").value,cpu1:cfg.cpu,real:cfg.real,opening:cfg.opening}))}catch(e){}
    startGame(cfg);
  };
  document.getElementById("go").onclick=()=>go(null);
  renderVerify(go);
}
// デッキ一覧。CPUが操作する席には、効果がすべて自動で処理されるデッキだけ出す
function deckOptions(i,cpuOnly){
  const top=deckTopOnly(); // 勝率上位のデッキだけ（プリセット・環境デッキ。マイデッキは常に全部）。上位のときは勝率の高い順
  const gs=deckGroups(),envSet=new Set(gs.find(x=>x[1]==="v")[2]); // 環境デッキ分類に入れたものは、プリセット・noteの欄には出さない
  return gs.map(([lab,g,a])=>{let o=a.map((d,k)=>[d,k]).filter(([d])=>!cpuOnly||cpuReady(parseDeckText(d.text)));
    if(g==="p"||g==="e")o=o.filter(([d])=>!envSet.has(d));
    if(top&&g!=="m"&&g!=="v"){o=o.filter(([d])=>{const r=deckRank(d);return r!==null&&r<DECK_TOP_N}).sort((x,y)=>DECK_WR[y[0].name]-DECK_WR[x[0].name])}
    return o.length?`<optgroup label="${esc(lab)}${top&&g!=="m"&&g!=="v"?"（勝率上位"+DECK_TOP_N+"）":""}">${o.map(([d,k])=>`<option value="${g}:${k}" ${g==="p"&&k===(i?1:0)?"selected":""}>${esc(d.name)}${d.name in DECK_WR?`（勝率${DECK_WR[d.name]}%）`:""}</option>`).join("")}</optgroup>`:""}).join("")}
function renderMyDecks(){
  const B=document.getElementById("myBox");if(!B)return;const my=loadMyDecks(),up=loadUserPresets();
  B.innerHTML=`<b>デッキ登録（マイデッキ ${my.length}個）</b>
   <div class="hint">conan-tcg-app のデッキ共有リンク・公式デッキレシピのリンク（またはID）を貼って「登録」すると、上のデッキ一覧の「マイデッキ」に追加されます。端末に保存されます。</div>
   <div class="row"><input id="myUrl" placeholder="共有リンク または ID" style="flex:1;min-width:0"><button id="myAdd" class="primary">登録</button></div>
   <div class="row"><button id="myLast" title="対戦タブで最後に「対戦開始」したときの、あなたのデッキを登録します">最後に使ったデッキを登録</button></div>
   <div class="dmsg" id="myMsg"></div>
   <div class="reclist">${my.map((d,k)=>`<div class="row" style="gap:6px"><span style="flex:1;font-size:12px">${esc(d.name)}</span><button data-mypre="${k}">プリセットに追加</button><button data-myren="${k}">名前を変更</button><button data-mydel="${k}">削除</button></div>`).join("")}</div>
   ${up.length?`<div class="hint">端末のプリセット（${up.length}個。コード側のプリセットとは別）。総当たりの検証に使うときは「コピー」して Claude に貼ってください。</div><div class="row"><button id="upreCopy">端末プリセットをコピー</button></div><div class="reclist">${up.map((d,k)=>`<div class="row" style="gap:6px"><span style="flex:1;font-size:12px">${esc(d.name)}</span><button data-upredel="${k}">プリセットから外す</button></div>`).join("")}</div>`:""}`;
  document.getElementById("myAdd").onclick=async()=>{const id=shareIdOf(document.getElementById("myUrl").value);const m=document.getElementById("myMsg");
    if(!id){m.className="dmsg bad";m.textContent="リンクを貼ってください";return}
    m.className="dmsg";m.textContent="読込中…";
    try{const r=await fetchShareDeck(id);const d=parseDeckText(r.text);const w=[...d.errors,...validateDeck(d)];
      const nm=await askText("デッキを登録","事件・パートナー・主力カードと日付から付けた名前です。直して決定してください。",autoDeckName(d,takenDeckNames()));
      if(nm===null){m.className="dmsg";m.textContent="登録をやめました";return}
      const a=loadMyDecks();a.push({name:nm,text:r.text,id});saveMyDecks(a);
      m.className=w.length?"dmsg bad":"dmsg good";m.textContent=`登録しました: ${nm}${w.length?"\n注意: "+w.join(" / "):""}`;
      const keep=m.textContent,cls=m.className;showSetup();const m2=document.getElementById("myMsg");m2.textContent=keep;m2.className=cls}
    catch(e){m.className="dmsg bad";m.textContent="読み込めませんでした（"+e.message+"）"}};
  document.getElementById("myLast").onclick=async()=>{const m=document.getElementById("myMsg");
    let sv={};try{sv=JSON.parse(localStorage.getItem("conan-sim-setup")||"{}")}catch(e){}
    const d=parseDeckText(sv.dk0||"");if(!sv.dk0||d.errors.length||!d.partner||!d.caseN){m.className="dmsg bad";m.textContent="最後に使ったデッキがありません（一度「対戦開始」すると記録されます）";return}
    const key=t=>deckToText(parseDeckText(t));
    const hit=deckGroups().flatMap(g=>g[2]).find(x=>key(x.text)===key(sv.dk0)); // 同じ中身の登録済み・プリセットがあればその名前
    const nm=await askText("最後に使ったデッキを登録","デッキの名前を入力してください。",hit?hit.name:autoDeckName(d,takenDeckNames()));
    if(nm===null)return;
    const a=loadMyDecks();a.push({name:nm,text:deckToText(d)});saveMyDecks(a);showSetup();const m2=document.getElementById("myMsg");m2.className="dmsg good";m2.textContent=`登録しました: ${nm}`};
  B.querySelectorAll("[data-mypre]").forEach(b=>b.onclick=()=>{const d=loadMyDecks()[+b.dataset.mypre];if(!d)return;const m=document.getElementById("myMsg");
    const key=t=>deckToText(parseDeckText(t));
    const same=[...PRESETS,...((window.ENV_DECKS&&ENV_DECKS.decks)||[]),...loadUserPresets()].find(x=>x.name===d.name||key(x.text)===key(d.text));
    if(same){m.className="dmsg bad";m.textContent=`すでにあります: ${same.name}`;return}
    const a=loadUserPresets();a.push({name:d.name,text:d.text});saveUserPresets(a);showSetup();const m2=document.getElementById("myMsg");m2.className="dmsg good";m2.textContent=`プリセットに追加しました: ${d.name}`});
  const uc=document.getElementById("upreCopy");if(uc)uc.onclick=async()=>{const m=document.getElementById("myMsg");
    try{await navigator.clipboard.writeText(JSON.stringify(loadUserPresets()));m.className="dmsg good";m.textContent="コピーしました（Claude に貼ってください）"}
    catch(e){m.className="dmsg bad";m.textContent="コピーできませんでした"}};
  B.querySelectorAll("[data-upredel]").forEach(b=>b.onclick=async()=>{const a=loadUserPresets(),k=+b.dataset.upredel;if(!a[k])return;
    const ok=await ask("プリセットから外す","「"+a[k].name+"」を端末のプリセットから外します（マイデッキには残ります）。よろしいですか？",[{label:"外す",value:true,primary:true},{label:"キャンセル",value:false}]);if(ok!==true)return;
    const nm=a[k].name;a.splice(k,1);saveUserPresets(a);showSetup();const m2=document.getElementById("myMsg");m2.className="dmsg good";m2.textContent=`プリセットから外しました: ${nm}`});
  B.querySelectorAll("[data-myren]").forEach(b=>b.onclick=async()=>{const a=loadMyDecks(),k=+b.dataset.myren;
    const nm=await askText("デッキの名前を変更","新しい名前を入力してください。",a[k].name);if(nm===null)return;
    a[k].name=nm;saveMyDecks(a);showSetup();const m2=document.getElementById("myMsg");m2.className="dmsg good";m2.textContent=`名前を変更しました: ${nm}`});
  B.querySelectorAll("[data-mydel]").forEach(b=>b.onclick=async()=>{const a=loadMyDecks(),k=+b.dataset.mydel;if(!a[k])return;
    const ok=await ask("デッキを削除","「"+a[k].name+"」を削除します。元に戻せません。よろしいですか？",[{label:"削除する",value:true,primary:true},{label:"キャンセル",value:false}]);if(ok!==true)return;
    const nm=a[k].name;a.splice(k,1);saveMyDecks(a);showSetup();const m2=document.getElementById("myMsg");m2.className="dmsg good";m2.textContent=`削除しました: ${nm}`});
}
// デッキ補完（デッキタブ）。事件を選ぶと、その色の主力カード（環境デッキに出てくるレベル6以上・MR）が並ぶので、タップして枚数を選ぶ。
// 選んだカードを元に「40枚に補完」。結果はマイデッキに登録、または対戦タブのデッキ欄にセットできる。通信は不要（収録カードの中だけで動く）
function renderFill(){
  const B=document.getElementById("fillBox");if(!B)return;
  const {used,rep}=fillPoolInfo();
  const cases=[...new Map(window.CARD_DB.filter(c=>c.t==="事件").map(c=>[c.i,DB[rep[c.i]]||c])).values()]
    .sort((a,b)=>(used[b.i]||0)-(used[a.i]||0)||a.c.localeCompare(b.c)||a.nm.localeCompare(b.nm));
  const grp=c=>used[c.i]?"環境デッキで使われている事件":"そのほかの事件";
  B.innerHTML=`<b>デッキ補完</b>
   <div class="hint">① 事件を選ぶ → ② その色の主力カード（環境デッキに出てくるレベル6以上・MR）をタップして枚数を決める（タップするたびに 1→2→3→0枚）→ ③「40枚に補完」。残りは環境デッキの実績などから選びます。</div>
   <div class="row"><select id="fillCase" aria-label="事件">${[...new Set(cases.map(grp))].map(g=>`<optgroup label="${g}">${cases.filter(c=>grp(c)===g).map(c=>`<option value="${c.n}">${esc(c.nm)}（${esc(c.c)}）</option>`).join("")}</optgroup>`).join("")}</select></div>
   <div class="casev" id="fillCaseView"></div>
   <div class="row"><select id="fillPartner" aria-label="パートナー"></select></div>
   <div class="dmsg" id="fillCnt"></div>
   <div class="pickgrid" id="fillGrid"></div>
   <div class="row"><button class="primary" id="fillGo">40枚に補完</button><label title="外すと、効果が未自動化のカードも候補に入れる"><input type="checkbox" id="fillAuto" checked> 自動化済みだけ</label></div>
   <div class="dmsg" id="fillMsg"></div>
   <b style="font-size:13px">デッキの中身（＋－で枚数を変えられます）</b>
   <div class="dlist" id="fillList"></div>
   <div class="row"><input id="fillAdd" placeholder="カード名で探して追加（例: 毛利蘭）" style="flex:1;min-width:0"></div>
   <div class="addres" id="fillAddRes"></div>
   <div class="row"><button id="fillReg">マイデッキに登録</button><button id="fillSet0">あなたのデッキにセット</button><button id="fillSet1">相手のデッキにセット</button></div>
   <details><summary class="hint">リストで確認・編集（カードNoを直接書くこともできます）</summary><textarea id="fillTx" spellcheck="false" aria-label="補完するデッキリスト"></textarea></details>`;
  const ta=document.getElementById("fillTx"),m=document.getElementById("fillMsg"),cs=document.getElementById("fillCase"),ps=document.getElementById("fillPartner"),grid=document.getElementById("fillGrid"),cnt=document.getElementById("fillCnt");
  const partnerOpts=()=>{const cols=(DB[cs.value]||{}).c||"";const v=ps.value;
    ps.innerHTML=`<option value="">パートナー: おまかせ</option>`+window.CARD_DB.filter(c=>c.t==="パートナー"&&!/P\d*$/.test(c.n)&&[...c.c].every(x=>cols.includes(x))).map(c=>`<option value="${c.n}">パートナー: ${esc(c.nm)}（${esc(c.c)}）</option>`).join("");
    if([...ps.options].some(o=>o.value===v))ps.value=v};
  const counts=()=>{const d=parseDeckText(ta.value),c={};for(const n of d.main)if(DB[n])c[DB[n].i]=(c[DB[n].i]||0)+1;return c};
  const total=c=>Object.values(c).reduce((a,b)=>a+b,0);
  const write=c=>{const L=[];if(ps.value)L.push("パートナー "+ps.value);L.push("事件 "+cs.value);
    for(const i in c)if(c[i]>0)L.push(`${rep[i]||i} x${c[i]}`);ta.value=L.join("\n");refreshAll()};
  let marks=[],infoFn=()=>{};
  const refreshAll=()=>{marks.forEach(f=>f());infoFn();renderList()};
  const mkGrid=()=>{const cand=fillCandidates(cs.value);grid.innerHTML="";marks=[];
    const info=infoFn=()=>cnt.textContent=`主力カード候補 ${cand.length}枚（レベルの高い順）・デッキ ${total(counts())}枚`;info();
    for(const k of cand){const x=inst(k.n),el=cardEl(x);
      const mark=()=>{const n=counts()[k.i]||0;el.classList.toggle("picked",n>0);let t=el.querySelector(".pickn");if(!t){t=document.createElement("span");t.className="pickn";el.appendChild(t)}t.textContent=n?`×${n}`:"";t.hidden=!n};
      el.onclick=()=>{const c=counts(),mx=LIMIT1.includes(k.i)?1:3,n=(c[k.i]||0)+1;c[k.i]=n>mx?0:n;write(c)};
      el.oncontextmenu=e=>{e.preventDefault();showPeek(x)};
      marks.push(mark);grid.appendChild(el);mark()}};
  // デッキの中身（枚数の増減・追加）。元のデータは上のテキスト欄で、ここを操作するとテキストも書き換わる
  const lvKey=i=>{const c=DB[rep[i]||i];return c?(c.t==="キャラ"?c.lv||0:-1):-1};
  function renderList(){const L=document.getElementById("fillList");if(!L)return;const c=counts();
    const ids=Object.keys(c).filter(i=>c[i]>0).sort((a,b)=>lvKey(b)-lvKey(a)||(DB[rep[a]||a]||{nm:""}).nm.localeCompare((DB[rep[b]||b]||{nm:""}).nm));
    const d=parseDeckText(ta.value);
    L.innerHTML=`<div class="meta">${d.partner?esc(C({n:d.partner}).nm):"パートナー未定"} / ${esc(C({n:cs.value}).nm)} ・ ${total(c)}枚</div>`+(ids.length?"":'<div class="meta">まだありません</div>');
    for(const i of ids){const k=DB[rep[i]||i];if(!k)continue;const mx=LIMIT1.includes(i)?1:3;
      const r=document.createElement("div");r.className="drow";
      r.innerHTML=`<span class="lvb">${k.t==="キャラ"?k.lv:"E"}</span><span class="nmx">${esc(k.nm)}</span><button class="dm">－</button><b class="n">${c[i]}</b><button class="dp" ${c[i]>=mx?"disabled":""}>＋</button>`;
      r.querySelector(".nmx").onclick=()=>showPeek(inst(k.n));
      r.querySelector(".dm").onclick=()=>{const q=counts();q[i]=Math.max(0,(q[i]||0)-1);write(q)};
      r.querySelector(".dp").onclick=()=>{const q=counts();q[i]=Math.min(mx,(q[i]||0)+1);write(q)};
      L.appendChild(r)}}
  const addIn=document.getElementById("fillAdd"),addRes=document.getElementById("fillAddRes");
  addIn.oninput=()=>{const q=addIn.value.trim();addRes.innerHTML="";if(!q)return;
    const seen=new Set(),hit=[];for(const k of window.CARD_DB){if(k.t!=="キャラ"&&k.t!=="イベント")continue;if(BANNED.includes(k.i)||seen.has(k.i)||!(k.nm.includes(q)||(k.n||"").toUpperCase().includes(q.toUpperCase())))continue;seen.add(k.i);hit.push(DB[rep[k.i]||k.n]||k)}
    hit.sort((a,b)=>(b.t==="キャラ"?b.lv||0:-1)-(a.t==="キャラ"?a.lv||0:-1));
    for(const k of hit.slice(0,12)){const b=document.createElement("button");b.textContent=`${k.t==="キャラ"?"Lv"+k.lv:"イベント"} ${k.nm}（${k.c}）${isCulprit(k)?"・犯人":""}`;
      b.onclick=()=>{const c=counts(),mx=LIMIT1.includes(k.i)?1:3;c[k.i]=Math.min(mx,(c[k.i]||0)+1);write(c)};addRes.appendChild(b)}
    if(hit.length>12){const t=document.createElement("div");t.className="meta";t.textContent=`ほか${hit.length-12}件。名前をもう少し入力してください`;addRes.appendChild(t)}};
  const caseView=()=>{const V=document.getElementById("fillCaseView"),c=DB[cs.value];V.innerHTML="";if(!c)return;
    const x=inst(c.n),el=cardEl(x);el.onclick=()=>showPeek(x);
    const t=document.createElement("div");t.className="caset";
    t.innerHTML=`<div class="dn">${esc(c.nm)}</div><div class="meta">事件・${esc(c.c)}${c.df?"・"+esc(c.df):""}</div><div class="eff">${hl([c.dg,c.hr,c.ci,c.f].filter(Boolean).join("\n\n")||"効果なし")}</div><div class="meta">カードをタップで大きく表示</div>`;
    V.appendChild(el);V.appendChild(t)};
  cs.onchange=()=>{const c=counts();partnerOpts();write(c);mkGrid();caseView()};
  ps.onchange=()=>write(counts());
  ta.oninput=()=>refreshAll();
  partnerOpts();write({});mkGrid();caseView();
  document.getElementById("fillGo").onclick=()=>{const d=parseDeckText(ta.value);
    if(d.errors.length||!d.main.length){m.className="dmsg bad";m.textContent=d.errors.join("\n")||"主力カードを選んでください（15枚ほど）";return}
    const r=fillDeck(d,{onlyAuto:document.getElementById("fillAuto").checked});ta.value=fillText(r);
    if(r.partner&&![...ps.options].some(o=>o.value===r.partner))ps.insertAdjacentHTML("beforeend",`<option value="${r.partner}">パートナー: ${esc(C({n:r.partner}).nm)}（${esc(C({n:r.partner}).c)}）</option>`);
    if(r.partner)ps.value=r.partner;refreshAll();
    const w=validateDeck({partner:r.partner,caseN:r.caseN,main:r.main});
    m.className=w.length?"dmsg bad":"dmsg good";
    m.textContent=[...w,...r.warns,`補った${r.main.length-d.main.length}枚: `+r.why.map(x=>`${C({n:x.n}).nm}×${x.k}（${x.why}）`).join("、")].join("\n")};
  const okDeck=()=>{const d=parseDeckText(ta.value);if(d.errors.length||!d.partner||!d.caseN||!d.main.length){m.className="dmsg bad";m.textContent=d.errors.join("\n")||"先に「40枚に補完」を押してください（パートナーが決まります）";return null}return d};
  document.getElementById("fillReg").onclick=async()=>{const d=okDeck();if(!d)return;
    const nm=await askText("マイデッキに登録","デッキの名前を入力してください。",autoDeckName(d,takenDeckNames()));if(nm===null)return;
    const a=loadMyDecks();a.push({name:nm,text:deckToText(d)});saveMyDecks(a);showSetup();const m2=document.getElementById("fillMsg");m2.className="dmsg good";m2.textContent=`マイデッキに登録しました: ${nm}`};
  for(const i of [0,1])document.getElementById("fillSet"+i).onclick=()=>{if(!okDeck())return;
    const keep=ta.value;showSetup();const dk=document.getElementById("dk"+i);dk.value=keep;dk.oninput();showTab("play");scrollTo(0,0);toast(i?"相手のデッキにセットしました":"あなたのデッキにセットしました")};
}
function renderRecords(){
  const B=document.getElementById("recBox");if(!B)return;
  const all=loadRecords(),dls=dlLoad();
  const fmt=t=>{const d=new Date(t);return `${d.getMonth()+1}/${d.getDate()} ${String(d.getHours()).padStart(2,"0")}:${String(d.getMinutes()).padStart(2,"0")}`};
  B.innerHTML=`<b>対戦記録（${all.length}件・端末に保存）</b>
   <div class="hint">対戦が終わるたびに、行動・その時に選べた選択肢・ログを自動で保存します（最新${REC_MAX}件）。「記録からフィードバック」で使われなかったカードや使い残しなどの傾向が見られます（書き出したJSONを読み込んでも同じです）。</div>
   <div class="reclist">${all.slice().reverse().slice(0,20).map((r,i)=>{const me=r.cpu[0]?null:0;const res=me===null?`${esc(r.names[r.winner])} 勝利`:r.winner===me?"勝ち":"負け";
     return `<button class="rec" data-i="${all.length-1-i}"><span class="${me===null?"":r.winner===me?"rw":"rl"}">${res}</span>${r.feedback&&(r.feedback.app||r.feedback.cpu)?" ✎":""} ${fmt(r.start)}・${r.turns}T・${esc(r.decks[0])} vs ${esc(r.decks[1])}</button>`}).join("")||'<div class="meta">まだありません</div>'}</div>
   <div class="row"><button id="recExp" ${all.length?"":"disabled"}>全記録を書き出す（JSON）</button><button id="recClr" ${all.length?"":"disabled"}>全部消す</button></div>
   <div class="row"><button id="recCp" ${all.length?"":"disabled"}>全記録を圧縮コピー（ログなし・10戦ずつ）</button></div>
   <div class="hint">ログが長くてコピーできないときは、対戦記録を開いて「圧縮コピー」を使ってください（人には読めない短い形です）。</div>
   <hr><b>詳しい対戦ログ（直近${DLOG_MAX}戦だけ・端末に保存）</b>
   <div class="hint">CPUと対戦して1ターンごとの考えをメモし、終わったらここのログを貼って人との違いを分析する用です。通常のログに、両者の手札の中身・ドローで引いたカード・選択場面の候補と選んだ札・ガードとカットインの判断材料・探索の点数が入ります。${DLOG_MAX}戦を超えると古いものから自動で消えます。圧縮コピーとは別です。</div>
   <div class="reclist">${dls.slice().reverse().map((r,i)=>`<button class="drec" data-d="${dls.length-1-i}">${fmt(r.start)}・${r.turns}T・${esc(r.names[0])} vs ${esc(r.names[1])}（${esc(r.decks[0])} / ${esc(r.decks[1])}）・${esc(r.names[r.winner]??"未決着")} 勝利</button>`).join("")||'<div class="meta">まだありません（対戦が終わると残ります）</div>'}</div>`;
  B.querySelectorAll("[data-d]").forEach(e=>e.onclick=()=>dlogMenu(dls[+e.dataset.d]));
  B.querySelectorAll(".rec").forEach(e=>e.onclick=()=>{const r=all[+e.dataset.i];
    const sum=`${r.names[0]}（${r.decks[0]}） vs ${r.names[1]}（${r.decks[1]}）\n先攻: ${r.names[r.first]}／${r.turns}ターン／${r.names[r.winner]} の勝利（${r.why}）\n記録した行動: ${r.acts.length}回\n\n`;
    const fbt=r.feedback&&(r.feedback.app||r.feedback.cpu)?`【フィードバック】\n${r.feedback.app?"改善点: "+r.feedback.app+"\n":""}${r.feedback.cpu?"CPUへ: "+r.feedback.cpu+"\n":""}\n`:"";
    ask("対戦記録",sum+fbt+r.log.map(([t,m])=>m).join("\n"),[{label:"圧縮コピー",value:"cp"},{label:"圧縮コピー（ログなし）",value:"cp0"},{label:"フィードバックを書く",value:"fb"},{label:"閉じる",value:0,primary:true}]).then(async v=>{if(v==="fb"){await feedbackPage(r);renderRecords()}else if(v==="cp")copyPacked(r);else if(v==="cp0")copyPacked(r,{log:0})})});
  const ex=document.getElementById("recExp");if(ex)ex.onclick=async()=>{const blob=new Blob([JSON.stringify(all,null,1)],{type:"application/json"});
    const name=`conan-sim-records-${new Date().toISOString().slice(0,10)}.json`;
    try{const f=new File([blob],name,{type:"application/json"}); // スマホは共有シートで保存
      if(navigator.canShare&&navigator.canShare({files:[f]})&&matchMedia("(pointer:coarse)").matches){await navigator.share({files:[f],title:name});return}}catch(e){if(e&&e.name==="AbortError")return}
    const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`conan-sim-records-${new Date().toISOString().slice(0,10)}.json`;document.body.appendChild(a);a.click();a.remove()};
  const cp=document.getElementById("recCp");if(cp)cp.onclick=()=>copyPacked(all,{log:0});
  const fb=document.getElementById("recFb");if(fb){fb.disabled=!all.length;fb.onclick=()=>feedbackReport(all,"この端末の記録")}
  const ri=document.getElementById("recImp");if(ri)ri.onclick=()=>feedbackImport();
  const cl=document.getElementById("recClr");if(cl)cl.onclick=async()=>{if(await ask("対戦記録を全部消しますか？","元に戻せません。",[{label:"消す",value:true},{label:"やめる",value:false,primary:true}])){try{localStorage.removeItem(REC_KEY)}catch(e){}renderRecords()}};
}
// スマホ（縦・横）ではコンパクト表示
function applyCompact(){const r=document.documentElement;const mq=window.matchMedia("(max-width: 760px), (max-height: 520px)").matches;
  const was=r.classList.contains("compact");r.classList.toggle("compact",mq);r.classList.toggle("portrait",mq&&window.innerHeight>window.innerWidth);
  document.getElementById("detail").classList.toggle("zoom",mq);
  let lay="lr";try{lay=localStorage.getItem("conan-sim-layout")||"lr"}catch(e){}
  r.classList.toggle("lr",!mq&&window.innerWidth>=1280&&lay==="lr");
  if(G&&was!==mq)render()}
// 空白をタップ: アクションの対象選びや選択中のカードをキャンセル
document.addEventListener("click",e=>{if(!G||!document.getElementById("modal-bg").hidden)return;
  if(e.target.closest("#detail,.card,.stack,.filez,#modal,#topbar,button,details,#peek,.cutin,#reveal,#setup,a,input,select,textarea"))return;
  if(G.ui.mode){G.ui.mode=null;render();toast("キャンセルしました");return}
  if(_sel)clearSel()});
// カードを長押し: 効果を大きく表示（選択はしない）
const LP={t:null,fired:false,x0:0,y0:0};
function showPeek(x){
  const c=C(x);const old=document.getElementById("peek");if(old)old.remove();
  const d=document.createElement("div");d.id="peek";
  const parts=[c.dg,c.hr,c.ci,c.f].filter(Boolean).join("\n\n");
  d.innerHTML=`<div class="pk"><div class="pkc"></div><div class="pkt"><div class="dn">${esc(c.nm)}</div><div class="meta">${esc(c.t)}・${esc(c.c||"-")}${c.lv!=null?"・Lv"+c.lv:""}${c.ap!=null?"・AP"+c.ap:""}${c.lp!=null?"・LP"+c.lp:""}${c.ct?"・"+esc(c.ct):""}</div><div class="eff">${parts?hl(parts):'<span class="meta">効果なし</span>'}</div><div class="meta" style="margin-top:8px">タップで閉じる</div></div></div>`;
  const ce=cardEl(x);ce.classList.remove("s-s","s-x");d.querySelector(".pkc").appendChild(ce);
  d.onclick=ev=>{ev.stopPropagation();d.remove()};
  document.body.appendChild(d);
}
document.addEventListener("pointerdown",e=>{const el=e.target.closest(".card");if(!el||!el._x||el.classList.contains("facedown")||el.closest("#peek"))return;
  LP.fired=false;LP.x0=e.clientX;LP.y0=e.clientY;clearTimeout(LP.t);
  LP.t=setTimeout(()=>{LP.fired=true;showPeek(el._x)},450)});
document.addEventListener("pointermove",e=>{if(LP.t&&Math.hypot(e.clientX-LP.x0,e.clientY-LP.y0)>10){clearTimeout(LP.t);LP.t=null}});
for(const ev of ["pointerup","pointercancel"])document.addEventListener(ev,()=>{clearTimeout(LP.t);LP.t=null});
document.addEventListener("click",e=>{if(LP.fired){LP.fired=false;e.stopPropagation();e.preventDefault()}},true); // 長押し後のタップは無効
document.addEventListener("contextmenu",e=>{if(e.target.closest(".card"))e.preventDefault()});
document.getElementById("detail").addEventListener("click",e=>{if(e.target.id==="detail"||e.target.classList.contains("zoomcard"))clearSel()});
// 観戦中はクリック・長押し・キー操作を止める（スクロールはそのまま）
const spectating=()=>document.documentElement.classList.contains("spectate")&&G&&!G.over;
const specOk=t=>t.closest&&t.closest(".tb-quit,#modal-bg");
for(const ev of ["click","dblclick","contextmenu","pointerdown","mousedown"])document.addEventListener(ev,e=>{if(!spectating()||specOk(e.target))return;e.stopImmediatePropagation();if(ev!=="pointerdown"&&ev!=="mousedown")e.preventDefault()},true);
document.addEventListener("keydown",e=>{if(!spectating()||specOk(e.target))return;if(/^(Arrow|Page|Home|End| )/.test(e.key)&&!e.target.closest("button"))return;e.stopImmediatePropagation();e.preventDefault()},true);
applyCompact();window.addEventListener("resize",()=>{applyCompact();if(G)render()});
showSetup();
try{localStorage.removeItem("conan-sim-save")}catch(e){} // 旧版の中断データを片付ける

// ================= 検証タブ（手札公開の対戦動画を再現する） =================
// 2人とも手で操作し、初手・マリガン・毎ターンのドローとFILEで「山札から次に来るカード」を選べる（engine.js の verifyArrange 呼び出し）。
// 選んだカードと実際に山札から出た順は記録の verify に自動で残り、ここから検証データ（JSON）として書き出せる。
function verifyRecords(){const a=loadRecords().filter(r=>r.verify);let cur=null;try{cur=JSON.parse(localStorage.getItem(VF_CUR)||"null")}catch(e){}if(cur)a.push({...cur,unfinished:true});return a}
function saveJson(obj,name){const blob=new Blob([JSON.stringify(obj,null,1)],{type:"application/json"});
  try{const f=new File([blob],name,{type:"application/json"});if(navigator.canShare&&navigator.canShare({files:[f]})&&matchMedia("(pointer:coarse)").matches)return navigator.share({files:[f],title:name}).catch(()=>{})}catch(e){}
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();a.remove()}
function renderVerify(go){
  const B=document.getElementById("vfBox");if(!B)return;
  const all=verifyRecords();const fmt=s=>s?new Date(s).toLocaleString("ja-JP",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}):"";
  const deckNm=i=>{const t=document.getElementById("dk"+i);if(!t)return"?";const d=parseDeckText(t.value);try{return deckLabel(d)}catch(e){return"?"}};
  B.innerHTML=`<div class="hint">手札公開の対戦動画を、2人分を自分で操作して再現するモードです。初手・マリガン・毎ターンのドローで、山札（まだ見えていないカード）から次に来るカードを選べます（選ばなければランダム）。効果で引くときは、デッキの枚数をタップ→「【検証】次に来るカードを選ぶ…」。山札から公開して手札に加えたカード（効果の候補に無いとき）は「【検証】公開して手札に加える…」。デッキは下の欄で選べます（マイデッキ・基本デッキ。「対戦」タブの選択と同じ）。デッキが公開されていない動画は、近いデッキで始め、デッキに無いカードが出たらカードを選ぶ画面の上の「🔍 デッキに無いカードを名前・番号で探す」から入れます（山札のまだ見えていない1枚とランダムに差し替え、記録に残ります）。手札が見えない動画では手札も裏向きになり、場に出すときや公開されたときに手札をタップして中身を選びます。FILEには中身を決めない裏向きのカードが置かれ（山札の枚数はふつうに減ります）、ネクストヒントで手札に来たときに中身を選べます。手札・証拠のカードを入れ替えたいときは、デッキ・証拠の枚数をタップ→「【検証】…山札と入れ替える…」。<br>選んだカードと実際に出た順は自動で記録され、下の「検証データを書き出す」でまとめてファイルにできます。CPU・通常の対戦には影響しません。</div>
   ${[0,1].map(i=>`<div class="row"><span>${i?"上側":"下側"}: <b>${esc(deckNm(i))}</b></span><select class="vdk" data-i="${i}" aria-label="${i?"上側":"下側"}のデッキ" style="flex:1;min-width:0"><option value="">デッキを変える…（マイデッキ・基本デッキ）</option>${deckOptions(i,false).replace(/ selected/g,"")}</select></div>`).join("")}
   <div class="row"><input id="vnote" placeholder="再現元メモ（動画URL・時刻・プレイヤー名など）" style="flex:1;min-width:0" aria-label="再現元メモ"></div>
   <div class="row"><label title="手札が映らない動画用。ドローした手札も中身を決めない裏向きになり、場に出すときに手札をタップして中身を選びます"><input type="checkbox" id="vhid"> 手札が見えない動画（手札は使うときに選ぶ）</label></div>
   <div class="row"><label>先攻: <select id="vfirst"><option value="0">下側</option><option value="1">上側</option></select></label>
    <button class="primary" id="vgo" style="font-size:14px;padding:8px 18px">検証モードで開始</button></div>
   <b>検証データ（${all.length}件）</b>
   <div class="reclist">${all.slice().reverse().map(r=>`<div class="meta">${r.unfinished?"（途中）":""}${fmt(r.start)}・${r.turns||r.verify.seq.slice(-1).map(e=>e.t)[0]||0}T・${esc(r.decks[0])} vs ${esc(r.decks[1])}${r.verify.note?"・"+esc(r.verify.note):""}</div>`).join("")||'<div class="meta">まだありません</div>'}</div>
   <div class="row"><button class="primary" id="vexp" ${all.length?"":"disabled"}>検証データを書き出す（JSON）</button><button id="vclr" ${all.some(r=>r.unfinished)?"":"disabled"}>途中の検証を消す</button></div>`;
  B.querySelectorAll(".vdk").forEach(e=>e.onchange=()=>{const i=e.dataset.i,ps=document.getElementById("ps"+i);if(!e.value||!ps)return;ps.value=e.value;const b=document.querySelector(`[data-s="${i}"]`);if(b)b.click();renderVerify(go)}); // 対戦タブのデッキ欄と同じものを変える
  document.getElementById("vgo").onclick=()=>go({note:document.getElementById("vnote").value.trim(),first:document.getElementById("vfirst").value,hidden:document.getElementById("vhid").checked});
  document.getElementById("vexp").onclick=()=>saveJson({kind:"conan-sim-verify",v:1,exported:new Date().toISOString(),games:verifyRecords()},`conan-sim-verify-${new Date().toISOString().slice(0,10)}.json`);
  document.getElementById("vclr").onclick=()=>{try{localStorage.removeItem(VF_CUR)}catch(e){}renderVerify(go)};
}
