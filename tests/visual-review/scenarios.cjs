// Each scenario runs in a fresh synthetic browser profile.
// ムービーの画面の形。窓の中に収まる最大の4:3で、真ん中にあること。
const movieShape=element=>{const r=element.getBoundingClientRect(),near=(a,b)=>Math.abs(a-b)<=1;
  return {fills:near(r.width,innerWidth)||near(r.height,innerHeight),centred:near(r.left+r.right,innerWidth)&&near(r.top+r.bottom,innerHeight),ratio:Math.round(r.width/r.height*1000)/1000};};
async function start(page, url) {
  await page.goto(url, {waitUntil:"domcontentloaded"});
  if (await page.locator("#profile-setup-overlay").isVisible()) {
    await page.locator("#profile-setup-name").fill("UIレビュー");
    await page.locator("#profile-setup-form button[type=submit]").click();
    await page.locator("#profile-setup-overlay").waitFor({state:"hidden"});
  }
  await page.locator("#start-screen.active").waitFor();
  // 合体研究所の招待状は受け取りずみにする。高レベルの合成データで、ほかの画面の撮影を止めないため。
  await page.evaluate(() => window.MQFusionLab && window.MQProfileStorage.createProfileStorage(localStorage).setFusionLab(window.MQFusionLab.invite()));
  // 週1回の操作説明（MQ-58）は collection-guide だけで確かめる。ほかの画面の操作と撮影を止めないため。
  await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).setCollectionGuideLastShownJst?.(new Intl.DateTimeFormat("sv-SE", {timeZone:"Asia/Tokyo"}).format()));
  // カプセルのお知らせ（MQ-170）は energy-capsule だけで確かめる。
  await page.evaluate(() => window.MQProfileStorage.createProfileStorage(localStorage).setCapsulePowerUpShownJst?.("2026-12-31"));
}
module.exports = [
  // お友達のお知らせ（MQ-132）。ロゴと同じ中央にあり、アバターにも「あと○ポイント」の吹き出しにも重ならず、名前が全部見えること。
  {id:"friend-news", async run({page,url,snap}) {
    await start(page,url);
    await page.locator("#startup-loader").waitFor({state:"hidden",timeout:20000});
    if (!await page.evaluate(() => Boolean(window.MQFriendNews))) { await snap("not-available"); return; } // 変更前の版
    const cases = {one:["はると"], two:["クリスティナ","アレクサンダ"], three:["はると","ゆい","そうた"], four:["クリスティナ","アレクサンダ","カトリーナ","けんたろう"], "four-next":["クリスティナ","アレクサンダ","カトリーナ","けんたろう"], "four-both":["はると","ゆい","そうた","めい"], "two-previous":["りく","クリスティナ"], "one-previous":["りく"], kanji:["陽翔","結衣","Christopher1","WWWWWWWWWWWW"], "one-wide":["WWWWWWWWWWWW"]};
    for (const [name,nicknames] of Object.entries(cases)) {
      const result = await page.evaluate(async ([nicknames,previous,next]) => {
        const bubble = document.getElementById("level-up-notice"), avatar = document.getElementById("top-player-avatar");
        avatar.src = window.MQPlayerAvatar.frontPath("Sumire", 25); // いちばん右まで広がる装備
        await avatar.decode();
        window.MQLevelUpNotice.render(bubble, 180);
        window.MQLevelUpNotice.place(bubble, avatar);
        window.MQLevelUpNotice.fit(bubble);
        const view = window.friendNewsView ??= window.MQFriendNews.createView(document);
        const before = document.querySelector(".friend-news"), text = before?.innerText;
        const shown = view.show(nicknames.map((nickname,index) => ({nickname, person:index%2 ? "Sumire" : "Minato"})), {onPrevious:previous ? () => {} : null, onNext:next ? () => {} : null});
        const waits = document.querySelector(".friend-news") === before && before?.innerText === text; // そろうまでは、前のページのまま
        await shown;
        const ready = [...document.querySelectorAll(".friend-news img")].every(image => image.complete && image.naturalWidth) && document.fonts.check('400 35px "Mique Friend News"');
        const kept = !before || document.querySelector(".friend-news") === before; // 枠は作り直さない
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const box = rect(".friend-news-box"), layer = rect("#start-screen .start-layer"), frame = avatar.getBoundingClientRect(), scale = layer.width/1400;
        // アバターの絵の、色がある右端。
        const canvas = Object.assign(document.createElement("canvas"), {width:avatar.naturalWidth, height:avatar.naturalHeight}), context = canvas.getContext("2d");
        context.drawImage(avatar,0,0);
        const {data} = context.getImageData(0,0,canvas.width,canvas.height);
        let right = 0;
        for (let i=3;i<data.length;i+=4) if (data[i]>40) right = Math.max(right,(i>>2)%canvas.width+1);
        return {centred:Math.abs(box.left+box.right-layer.left-layer.right)<=2,
          offAvatar:box.left-6*scale > frame.left+frame.width*right/canvas.width,
          below:box.top>bubble.querySelector("p").getBoundingClientRect().bottom,
          aboveButtons:box.bottom+6*scale<rect("#start-button").top,
          whole:[...document.querySelectorAll(".friend-news-name")].every(item => item.scrollWidth<=item.clientWidth),
waits, ready, kept,
          // 反応するのは、矢印のまわりだけ。名前・文・枠の真ん中は反応しない。押しても暗くならない。
          arrows:[[.18,previous,"previous"],[.82,next,"next"]].every(([y,on,name]) => Boolean(document.elementFromPoint(box.right-38*scale, box.top+box.height*y)?.closest(".friend-news-"+name)) === Boolean(on)),
          quiet:[...document.querySelectorAll(".friend-news-person,.friend-news-message,.friend-news-box")].every(item => {const r=item.getBoundingClientRect(); return [.1,.3,.5,.7,.9].every(y => [.05,.5,.85].every(x => !document.elementFromPoint(r.left+r.width*x, r.top+r.height*y)?.closest(".friend-news button")));}),
          noFlash:[...document.querySelectorAll(".friend-news button")].every(item => getComputedStyle(item).webkitTapHighlightColor==="rgba(0, 0, 0, 0)"),
          sameSize:Math.abs(box.height/scale-222)<1,
          offArrows:[...document.querySelectorAll(".friend-news-person")].every(item => item.getBoundingClientRect().right<=box.right-54*scale),
          inside:document.querySelector(".friend-news-box").scrollWidth<=document.querySelector(".friend-news-box").clientWidth};
      }, [nicknames,/both|previous/.test(name),/both|next/.test(name)]);
      if (Object.values(result).includes(false)) throw Error(name+": "+JSON.stringify(result));
      await snap(name);
    }
  }},
  {id:"family-account", async run({page,url,snap}) {
    // 架空の家庭の応答を返す。サーバーの動作は tests/family-account-browser.cjs で確かめる。
    let users = [], signedIn = false, suspended = false, save = null;
    await page.route("**/api/v1/**", async route => {
      const path = new URL(route.request().url()).pathname.replace("/api/v1/", "");
      const method = route.request().method();
      const reply = (status, body) => route.fulfill({status, contentType:"application/json", body:JSON.stringify(body)});
      if (path === "session") { signedIn = true; return reply(201, {recoveryCode:"9DWP-3HVE-K6N2-YB8M"}); }
      if (!signedIn) return reply(401, {error:"unauthenticated"});
      if (suspended) return reply(403, {error:"account_suspended"});
      if (path.endsWith("/device")) return reply(200, {save});
      if (path.endsWith("/save")) {
        if (method === "GET") return reply(200, {save});
        const {profile, baseVersion} = route.request().postDataJSON();
        if (baseVersion !== (save?.version ?? 0)) return reply(409, {error:"save_conflict"});
        save = {version:baseVersion+1, savedAt:Date.now(), points:profile.pointLedger?.total ?? 0, acquisitions:0, profile};
        return reply(200, {save});
      }
      if (path === "device-codes") return reply(201, {code:"4TRC-7KQ2", expiresAt:Date.now()+600000});
      if (path === "users" && method === "POST") {
        users.push({id:"u"+users.length, number:"H7K-3QD-"+(users.length+1), status:"active", device:"here", ...route.request().postDataJSON()});
        return reply(201, {user:users.at(-1)});
      }
      return reply(200, {account:{number:"H7K-3QD", userLimit:3, userCount:users.length, users}});
    });
    await page.goto(url+"?family=1", {waitUntil:"load"});
    await page.locator("#startup-loader").waitFor({state:"hidden", timeout:20000});
    if (!await page.locator("#family-overlay").count()) { await snap("not-available"); return; } // 変更前の版
    const press = name => page.locator("#family-overlay").getByRole("button", {name, exact:true}).click();
    await page.locator("#family-code").waitFor();
    await snap("welcome");
    await page.locator("#family-code").fill("7KQ2-M9XA-4TRC");
    await page.locator("#family-passphrase").fill("305172");
    await press("次へ");
    await page.locator("#family-recovery-code").waitFor();
    await snap("recovery");
    await press("次へ");
    await page.locator("#family-nickname").fill("そら");
    await press("女の子");
    await page.getByLabel("生まれた年", {exact:true}).selectOption({index:7});
    await page.getByLabel("生まれた月", {exact:true}).selectOption("4");
    await snap("child");
    await press("登録する");
    await page.getByRole("button", {name:"マイクエをはじめる"}).waitFor();
    await snap("registered");
    await Promise.all([page.waitForEvent("load"), press("マイクエをはじめる")]);
    await page.locator("#startup-loader").waitFor({state:"hidden", timeout:20000});
    await page.evaluate(() => document.getElementById("family-account-button").click());
    await page.locator(".family-number").waitFor();
    await snap("manage");
    await press("作り直す");
    await snap("confirm-replace");
    await press("やめる");
    await press("コードを出す");
    await page.locator("#family-device-code").waitFor();
    await snap("device-code");
    if (!save) return; // 変更前の版
    if (await page.evaluate(async () => (await (await fetch("scripts/family-sync.js")).text()).includes("setClosed"))) {
      // 利用停止した家庭（MQ-197）。端末に記録が残っていても、トップ画面で止まる。
      suspended = true;
      await page.reload();
      await page.getByRole("heading", {name:"そらさんは、いま遊べません"}).waitFor();
      await page.locator("#startup-loader").waitFor({state:"hidden", timeout:20000});
      await snap("closed");
      suspended = false;
    }
    // 新しい端末に移ったことにして、古い端末の画面と、選び直す画面を出す。
    users = [...users, {...users[0], id:"u1", number:"H7K-3QD-2", nickname:"うみ"}].map(user => ({...user, device:"other"}));
    await page.reload();
    await page.getByRole("heading", {name:"そらさんは、この端末では遊べません"}).waitFor();
    await page.locator("#startup-loader").waitFor({state:"hidden", timeout:20000});
    await snap("moved");
    await press("コードを入れて、この端末で遊ぶ");
    await page.locator("#family-code").fill("4TRC-7KQ2");
    await press("次へ");
    await page.getByRole("heading", {name:"復旧コードをメモしてください"}).waitFor();
    await press("次へ");
    await page.getByRole("heading", {name:"この端末で遊ぶお子さま"}).waitFor();
    await press("そら");
    await snap("choose-child");
  }},
  {id:"save-failure-notice", async run({page,url,snap}) {
    // MQ-154：保存に失敗したことを知らせる画面。失敗の記録を1件足して、モード選択に入ったときに出るのを撮る。
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.locator("#startup-loader").waitFor({state:"hidden",timeout:30000});
    const notice=page.locator("#save-failure-notice");
    if(!await notice.count()){await snap("not-available");return;} // 変更前の版
    // 2つの文を撮る。両方の失敗があると「いっぱい」の文になるので、そうでないほうを先に撮る。
    for(const [cause,name,message] of [["other","SecurityError","The operation is insecure."],["quota","QuotaExceededError","The quota has been exceeded."]]){
      await page.evaluate(([name,message])=>{
        localStorage.removeItem(window.MQSaveFailureNotice.shownKey); // 1日1回の決まりを、撮影の間だけ外す。
        window.MQProfileStorage.recordSaveFailure({operation:"dolchPersist",target:"dolchHistory",key:"k",value:"v",error:new DOMException(message,name),storage:localStorage});
      },[name,message]);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator("#startup-loader").waitFor({state:"hidden",timeout:30000});
      await notice.waitFor();
      assert.equal(await page.locator("#start-screen.active").count(),1);
      assert.equal(await notice.locator(`[data-save-failure-cause="${cause}"]`).first().isVisible(),true);
      const fit=await page.evaluate(()=>{const card=document.querySelector("#save-failure-notice .answer-confirm-card"),box=card.getBoundingClientRect();return box.left>=0&&box.top>=0&&box.right<=innerWidth&&box.bottom<=innerHeight&&card.scrollHeight<=card.clientHeight&&card.scrollWidth<=card.clientWidth;});
      assert.equal(fit,true,"notice does not fit");
      await snap(cause);
      await page.locator("#save-failure-notice-close").click();
      await notice.waitFor({state:"hidden"});
    }
  }},
  {id:"save-version-guard", expectedError:/^save was written by a newer app$/, async run({page,url,snap}) {
    // MQ-168：保存が新しい版のアプリで書かれていたときの画面。自動で読み込み直したあとの「ボタンで待つ」画面を撮る。
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.locator("#startup-loader").waitFor({state:"hidden",timeout:30000});
    if(!await page.evaluate(()=>Boolean(window.MQSaveVersionGuard))){await snap("not-available");return;} // 変更前の版
    await page.evaluate(()=>{const key=window.MQProfileStorage.keys.profiles,registry=JSON.parse(localStorage.getItem(key));registry.schemaVersion=window.MQProfileStorage.SCHEMA_VERSION+1;localStorage.setItem(key,JSON.stringify(registry));});
    await page.goto(url,{waitUntil:"domcontentloaded"});
    const guard=page.locator("#save-version-guard");
    await guard.getByRole("button",{name:"あたらしくする"}).waitFor({timeout:30000});
    const fit=await page.evaluate(()=>{const box=document.querySelector("#save-version-guard > div").getBoundingClientRect();return box.left>=0&&box.top>=0&&box.right<=innerWidth&&box.bottom<=innerHeight;});
    assert.equal(fit,true,"guard does not fit");
    await snap("ask");
  }},
  {id:"top-screen", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    const plate=page.locator("#top-player-plate"),avatar=page.locator("#top-player-avatar");
    // 2人の記録を作り、name と level の子をトップに出す。
    const seed=(name,level)=>page.evaluate(([name,level])=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage),data=JSON.parse(localStorage.getItem(store.keys.profiles));
      const total=window.MiqueLevelSystem.requiredPoints(level),id=store.getActiveProfileId(),profile=data.profiles.find(p=>p.profileId===id);
      profile.displayName=name;profile.levelAcknowledged=level;
      profile.pointLedger={schemaVersion:1,total,initialPoints:total,observedProgress:[],nextSequence:1,recentEvents:[]};
      localStorage.setItem(store.keys.profiles,JSON.stringify(data));
    },[name,level]);
    const open=async()=>{await page.reload({waitUntil:"domcontentloaded"});await page.locator("#startup-loader").waitFor({state:"hidden",timeout:30000});await page.locator("#start-screen.active").waitFor();};
    const box=selector=>page.locator(selector).evaluate(e=>{const r=e.getBoundingClientRect(),s=document.querySelector("#start-screen .start-layer").getBoundingClientRect(),k=1448/s.width;return {left:(r.left-s.left)*k,right:(r.right-s.left)*k,top:(r.top-s.top)*k,bottom:(r.bottom-s.top)*k};});
    const shown=(person,level)=>page.waitForFunction(end=>{const e=document.getElementById("top-player-avatar");return !e.hidden&&e.src.endsWith(end);},`${person}-Lv${String(level).padStart(2,"0")}-front.webp`);
    for(const [name,person,level] of [["Minato","Minato",6],["すみれ","Sumire",48],["じゅんたろうくん","Minato",50]]){
      await seed(name,level);await open();await shown(person,level);
      assert.equal(await page.locator("#active-profile-name").innerText(),name);
      assert.equal(await page.locator("#top-level-value").textContent(),`Level ${level}`);
      assert.equal(await page.evaluate(()=>document.fonts.check('30px "Mique Level"',"0123456789")),true);
      // 2けたでも1行のまま、プレートの内側の面に収まる。
      const line=await box("#top-level-value"),digits=await box("#top-level-number"),face=await box("#top-player-plate"),wide=face.right-face.left;
      assert.equal(await page.locator("#top-level-value").evaluate(el=>getComputedStyle(el).whiteSpace),"nowrap");
      const word=await page.locator("#top-level-value").evaluate(el=>{const r=document.createRange();r.selectNodeContents(el.firstChild);return {rows:r.getClientRects().length,left:r.getBoundingClientRect().left};});
      const digitRows=await page.locator("#top-level-number").evaluate(el=>{const r=document.createRange();r.selectNodeContents(el);return r.getClientRects().length;});
      assert.deepEqual([word.rows,digitRows],[1,1],"level wraps");
      assert.ok(digits.right<face.right-wide*.15&&digits.bottom-digits.top<40&&line.bottom-line.top<40,JSON.stringify({line,digits,face}));
      const label=await box("#active-profile-name"),button=await box("#profile-switch-button");
      assert.ok(label.left>=button.left&&label.right<=button.right,"name overflows the plate");
      await snap(`${person.toLowerCase()}-lv${level}`);
    }
    // 書体の読み込みの合図が来ない端末（iPad）でも、短い名前を小さくしない。長い名前だけを枠に収める。
    await page.addInitScript(()=>{document.fonts.addEventListener=()=>{};});
    for(const [name,small] of [["ぱぱ",false],["じゅんたろうくん",true]]){
      await seed(name,1);await open();
      await page.waitForFunction(small=>{
        const label=document.getElementById("active-profile-name"),size=parseFloat(getComputedStyle(label).fontSize);
        return small?size>20&&size<36&&label.offsetWidth<=document.getElementById("profile-switch-button").clientWidth-23:size===36.7;
      },small,{timeout:3000});
      await snap(`name-without-font-event-${small?"long":"short"}`);
    }
    // まばたき：目のまわりだけを重ねて描き、終わったら元の絵に戻す。
    for(const [name,person,level] of [["Minato","Minato",19],["すみれ","Sumire",48]]){
      await seed(name,level);await page.evaluate(()=>window.MQRefreshTopPlayer());await shown(person,level);
      const painted=()=>{const c=document.getElementById("top-player-avatar-blink");if(c.hidden||c.width!==512)return false;const d=c.getContext("2d").getImageData(180,310,140,50).data;for(let i=3;i<d.length;i+=4)if(d[i])return true;return false;};
      await page.waitForFunction(painted,null,{polling:20,timeout:12000});await snap(`blink-lv${level}`);
      await page.waitForFunction(()=>{const c=document.getElementById("top-player-avatar-blink"),d=c.getContext("2d").getImageData(180,310,140,50).data;for(let i=3;i<d.length;i+=4)if(d[i])return false;return true;},null,{polling:20,timeout:3000});
    }
    // 間を置かずに切り替えても、最後に選んだ子とレベルになる。
    for(const level of [1,8,19,50])for(const [name,person] of [["Minato","Minato"],["すみれ","Sumire"]]){
      await seed(name,level);await page.evaluate(()=>window.MQRefreshTopPlayer());
      if(person==="Sumire"){await shown(person,level);await snap(`refresh-lv${level}`);}
    }
    // レベルアップの吹き出し：80%から出し、残りポイントを正しく書く。
    const notice=page.locator("#level-up-notice"),lines=()=>notice.locator("span").allTextContents();
    const setPoints=(name,total)=>page.evaluate(([name,total])=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage),data=JSON.parse(localStorage.getItem(store.keys.profiles)),profile=data.profiles.find(p=>p.profileId===store.getActiveProfileId());
      profile.displayName=name;profile.levelAcknowledged=window.MiqueLevelSystem.levelAt(total);profile.pointLedger={schemaVersion:1,total,initialPoints:total,observedProgress:[],nextSequence:1,recentEvents:[]};
      localStorage.setItem(store.keys.profiles,JSON.stringify(data));window.MQRefreshTopPlayer();
    },[name,total]);
    for(const [total,left] of [[13300,null],[14899,null],[14900,"400"],[15120,"180"],[15299,"1"],[15300,null],[89300,null]]){
      await setPoints("Minato",total);assert.equal(await notice.isVisible(),left!==null,String(total));
      if(left)assert.deepEqual(await lines(),[`あと${left}ポイントで`,"レベルアップ！"]);
    }
    const fits=async label=>{
      const bubble=await box("#level-up-notice"),first=await box(".level-up-notice-points"),avatarBox=await box("#top-player-avatar");
      assert.ok(first.left>=bubble.left+24&&first.right<=bubble.right-24&&first.bottom-first.top<60,`${label} ${JSON.stringify({bubble,first})}`);
      assert.ok(Math.abs((bubble.left+bubble.right)-(avatarBox.left+avatarBox.right))<2,label);
      assert.notEqual(await notice.evaluate(el=>el.style.getPropertyValue("--head-top")),"",`${label} head`);
    };
    for(const [name,person,total,level] of [["Minato","Minato",15120,12],["すみれ","Sumire",15120,12],["Minato","Minato",83180,46],["すみれ","Sumire",83299,46],["すみれ","Sumire",79300-20,44]]){
      await setPoints(name,total);await shown(person,level);await fits(`${person} ${level}`);await snap(`near-${person.toLowerCase()}-lv${level}`);
    }
    for(const points of [1234,12345]){await page.evaluate(points=>window.MQLevelUpNotice.render(document.getElementById("level-up-notice"),points),points);await fits(String(points));await snap(`near-digits-${points}`);}
    // 吹き出しの字は、すべてアプリに入れた書体で出す（端末の書体に頼らない）。
    assert.deepEqual(await page.evaluate(async()=>{
      const el=document.getElementById("level-up-notice"),text=[...el.querySelectorAll("span")].flatMap(s=>[...s.childNodes]).filter(n=>n.nodeType===3).map(n=>n.data).join(""),missing=[];
      for(const [family,chars] of [["Mique Notice Text",text],["Mique Notice Number","0123456789,"]]){
        await document.fonts.load(`28px "${family}"`);const g=document.createElement("canvas").getContext("2d");
        const draw=(c,font)=>{g.canvas.width=60;g.canvas.height=60;g.font=font;g.fillText(c,10,45);return g.canvas.toDataURL();};
        for(const c of new Set(chars))if(draw(c,`28px "${family}",serif`)===draw(c,"28px serif"))missing.push(family+c);
      }
      return missing;
    }),[]);
    // 配置：プレートと白いパネルの中心をそろえる。右下に「おうちの人へ」、右上の端に開発者用を置く。
    const p=await box("#top-player-plate"),w=await box(".top-image-buttons"),parent=await box("#parent-settings-button"),reload=await box("#top-reload-button"),version=await box("#app-version"),gear=await box("#admin-settings-button"),sha=await box("#app-commit"),a=await box("#top-player-avatar");
    assert.ok(Math.abs((p.top+p.bottom)-(w.top+w.bottom))<2);
    assert.ok(Math.abs((p.top+p.bottom)/2-913.5)<2&&Math.abs((p.left+p.right)/2-242)<2&&Math.abs((a.left+a.right)/2-242)<2);
    assert.ok(Math.abs(parent.right-w.right)<2&&parent.left>reload.right&&reload.left>version.right,"footer order");
    assert.ok(parent.top-w.bottom>=20&&parent.bottom<=1086,JSON.stringify({w,parent}));
    assert.ok(gear.top<8&&1448-gear.right<8&&gear.bottom-gear.top<40&&sha.right<=gear.left,JSON.stringify({gear,sha}));
    // SHAは、離れても読めるように大きく、半透明にしない（MQ-202）。
    assert.deepEqual(await page.locator("#app-commit").evaluate(el=>{const s=getComputedStyle(el);return [s.fontSize,s.opacity];}),["24px","1"]);
    // 名前だけを押せる。レベルとアバターは押しても何も起きない。
    const picker=page.locator("#profile-manager-overlay");
    for(const selector of ["#top-level-value",".top-player-avatar","#level-up-notice"]){const r=await page.locator(selector).boundingBox();await page.mouse.click(r.x+r.width/2,r.y+r.height/2);assert.equal(await picker.isVisible(),false,selector);}
    await page.getByRole("button",{name:"プレイヤーを切り替える"}).click();await picker.waitFor();await snap("switch-player");
    // 絵が読めない時は、名前とレベルだけで遊べる。
    await page.route("**/assets/avatar/**",route=>route.abort());
    await open();await plate.waitFor();assert.equal(await avatar.isVisible(),false);await snap("avatar-missing");
    await page.locator("#start-button").click();await page.locator("#mode-select-screen.active").waitFor();
  }},
  {id:"charge-search", video:true, async run({page,url,snap}) {
    const assert = require("node:assert/strict");
    // Enter the real reward screen without depending on a YouTube session.
    await page.route("**/app.js", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/\}\)\(\);\s*$/, "window.enterScan=openPhonicsRewardSelection;})();");
      await route.fulfill({response,body});
    });
    await start(page,url);
    await page.evaluate(() => {
      const store = window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23}, (_,i) => i === 0
        ? {discovered:true,friendship:5,friendly:true,stage:2,energy:7,masterMedal:false}
        : {discovered:false,friendship:0,friendly:false,stage:1,energy:0,masterMedal:false}));
    });
    await page.reload();
    await page.locator("#start-button").click();
    await page.locator("#mode-select-screen.active").waitFor();
    await page.evaluate(() => window.enterScan());
    await page.evaluate(()=>{
      window.legacyHandoffSeen=false;
      const observer=new MutationObserver(()=>{
        if(document.querySelector(".is-collection-handoff"))window.legacyHandoffSeen=true;
      });
      observer.observe(document.body,{childList:true,subtree:true});
    });
    await page.locator("#phonics-reward-intro-continue").click();
    await page.locator("#phonics-cross-scan").waitFor();
    await snap("cross-scan");
    const panel = page.locator("#phonics-scan-showcase .energy-value");
    await panel.waitFor({timeout:25000});
    await snap("search-charge");
    await page.waitForFunction(() => document.querySelector("#phonics-scan-showcase .energy-value span")?.textContent==="22");
    assert.equal(await panel.locator("span").last().textContent(),"30");
    await snap("search-full");
    await page.waitForFunction(() => window.MQProfileStorage.createProfileStorage(localStorage).getRewardProgress()[0].energy===22);
    await page.locator("#collection-screen:not(.is-phonics-reward-select)").waitFor({timeout:12000});
    if(await page.evaluate(()=>!!window.MQCharge))assert.equal(await page.evaluate(()=>window.legacyHandoffSeen),false);
    await snap("collection-handoff");
  }},
  // MQ-140: every form on the bonus screen. The final frame is held by reduced motion.
  {id:"charge-forms", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.route("**/app.js", async route => {
      const response = await route.fetch();
      const body = (await response.text()).replace(/\}\)\(\);\s*$/, "window.reviewCharge={open:openPhonicsRewardSelection,show:showChargeScene};})();");
      await route.fulfill({response,body});
    });
    await start(page,url);
    const base={discovered:true,friendship:5,friendly:true,stage:2,energy:10,masterMedal:false};
    const medal={...base,stage:5,masterMedal:true};
    const forms={vehicle:base,robot:{...base,stage:3},super:{...base,stage:4},equipped:{...base,stage:5},medal,
      egg:{...medal,egg:true},buddy:{...medal,egg:true,hatched:true,energy:200,fusionEnergy:80},
      beast:{...medal,egg:true,hatched:true,energy:200,fusionEnergy:300,beastEnergy:200}};
    for(const [name,form] of Object.entries(forms)){
      await page.evaluate(form=>window.MQProfileStorage.createProfileStorage(localStorage)
        .setRewardProgress(Array.from({length:23},()=>form)),form);
      await page.reload();
      await page.locator("#start-button").click();
      await page.locator("#mode-select-screen.active").waitFor();
      await page.evaluate(()=>window.reviewCharge.open());
      await page.locator("#phonics-reward-intro-continue").waitFor();
      // The concrete mixer (8) carries the tallest equipment.
      for(const index of ["equipped","medal"].includes(name)?[0,8]:[0]){
        await page.evaluate(index=>{
          document.querySelector("#phonics-reward-intro").hidden=true;
          document.querySelector("#phonics-scan-showcase")?.remove();
          window.reviewCharge.show(document.querySelector('.collection-card[data-vehicle="'+index+'"]'),index,{energy:19,friendship:5},"quest");
        },index);
        await page.waitForFunction(()=>document.querySelector("#phonics-scan-showcase")?.dataset.done==="true");
        assert.ok(await page.locator("#phonics-scan-showcase canvas").isVisible());
        await snap(name+(index?"-tall":""));
      }
    }
  }},
  {id:"acquisition", video:true, async run({page,url,snap}) {
    // Test-only access in the isolated local response. No progress writes.
    await page.route("**/app.js",async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace(/\}\)\(\);\s*$/, "window.reviewReward=showReward;})();");
      await route.fulfill({response,body});
    });
    await start(page,url);
    if(!await page.evaluate(()=>!!window.AcquisitionMovie)){
      await snap("before-movies","unavailable");
      return;
    }
    await page.mouse.click(2,2);
    const canvas=page.locator("#acquisition-movie");
    for(const [k,seconds] of [5.5,5.5,7.5,8.5,9.5,11.5].entries()){
      await page.evaluate(k=>{
        window.reviewDone=false;
        window.reviewReward({stage:Math.max(k,1),vehicleIndex:0,isNew:true,
          kind:k===0?"discovery":k===1?"friendship":"evolution"},false,()=>{window.reviewDone=true});
      },k);
      await canvas.waitFor({state:"visible",timeout:12000});
      await page.waitForTimeout(seconds*1000-1200);
      await canvas.waitFor({state:"visible",timeout:500});
      await snap("event-"+k);
      await page.waitForFunction(()=>window.reviewDone,null,{timeout:5000});
      await canvas.waitFor({state:"detached"});
      if(await page.evaluate(()=>!!window.MQCharge)){
        await page.locator("#reward-vehicle-meta").waitFor({state:"hidden",timeout:500});
        if(await page.locator("#reward-vehicle-meta").textContent().then(t=>t.trim()))throw Error("Legacy reward caption retained");
        await snap("after-event-"+k);
      }
    }
  }},
  // MQ-130: a full gauge sparkles first, then the acquisition leads straight to the next vehicle.
  ...["acquisition-flow","acquisition-flow-evolution","acquisition-flow-egg"].map(id=>({id, video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await page.route("**/app.js",async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text()).replace(/\}\)\(\);\s*$/, "window.reviewState=state;})();")});
    });
    await start(page,url);
    const revised=await page.evaluate(()=>"rewardCurtain" in window.reviewState);
    const grown={discovered:true,friendship:5,friendly:true,masterMedal:false};
    const medal={...grown,stage:5,masterMedal:true};
    const all=[
      ["friendship",{discovered:true,friendship:4,friendly:false,stage:2,energy:0,masterMedal:false}],
      ["medal",{...grown,stage:5,energy:199}],
      ["medal-last-question",{...grown,stage:5,energy:199}],
      ["robot",{...grown,stage:2,energy:29}],
      ["super-robot",{...grown,stage:3,energy:49}],
      ["equipment",{...grown,stage:4,energy:99}],
      ["egg",{...medal,energy:499}],
      ["buddy",{...medal,egg:true,energy:199}],
      ["beast",{...medal,egg:true,hatched:true,energy:200,fusionEnergy:299}]
    ];
    // Three independent parts. One size covers every kind; the others only check the layout.
    const part={"acquisition-flow":all.slice(0,3),"acquisition-flow-evolution":all.slice(3,6),"acquisition-flow-egg":all.slice(6)}[id];
    const cases=page.viewportSize().width===1024?part:part.slice(0,1);
    for(const [name,seed] of cases){
      await page.evaluate(seed=>window.MQProfileStorage.createProfileStorage(localStorage)
        .setRewardProgress(Array.from({length:23},()=>({...seed}))),seed);
      await page.reload();
      await page.locator("#startup-loader").waitFor({state:"hidden",timeout:30000});
      if(await page.locator("#level-up-overlay").isVisible())await page.locator("#level-up-close").click();
      await page.locator("#start-button").click();
      await page.locator("#mode-select-normal").click();
      await page.locator("#play-screen.active").waitFor({timeout:30000});
      await page.waitForFunction(()=>window.reviewState.current&&!window.reviewState.transitioning,null,{timeout:30000});
      const last=name.endsWith("last-question");
      await page.evaluate(last=>{
        const state=window.reviewState,shown=e=>!!e&&!e.hidden&&e.getClientRects().length>0;
        if(last)state.initialIndex=state.questions.length-1;
        window.flow=[];
        const first=state.current,vehicle=first.vehicleIndex,art=document.querySelector("#answer-character").src;
        const sample=()=>{
          const cover=document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest("#acquisition-movie,#reward-curtain,dialog,#collection-screen,#transition-screen,#result-screen");
          const gauge=document.querySelector("#friendship-progress:not([hidden]),#energy-progress:not([hidden])");
          const character=document.querySelector("#answer-character");
          window.flow.push({t:performance.now(),movie:!!document.querySelector("#acquisition-movie,dialog[open]"),
            covered:!!cover,flash:!!gauge?.classList.contains("is-gauge-full"),
            full:gauge?.id==="friendship-progress"?gauge.querySelectorAll(".is-filled").length===5
              :document.querySelector("#energy-current").textContent===document.querySelector("#energy-required").textContent,
            // The guide must be on top, not only present behind the last picture.
            overlay:document.elementFromPoint(innerWidth/2,innerHeight/2)?.matches(".reward-next-vehicle-overlay,#reward-next-vehicle-overlay")
              ||shown(document.querySelector("#reward-next-vehicle-overlay")),
            old:!character.hidden&&character.src===art});
          const next=last?!document.querySelector("#play-screen").classList.contains("active")&&!document.querySelector("#reward-curtain")
            :state.current!==first&&!state.transitioning;
          if(next){window.flowDone={vehicle,next:state.current?.vehicleIndex};return;}
          requestAnimationFrame(sample);
        };
        sample();
      },last);
      const [,a,b]=(await page.locator("#problem-card").innerText()).match(/(\d+)\s*÷\s*(\d+)/).map(Number);
      for(const d of String(Math.floor(a/b)))await page.locator('.number-key[data-number="'+d+'"]').click();
      if(a%b===0)await page.locator("#no-remainder-key").click();
      else {await page.locator("#remainder-key").click();for(const d of String(a%b))await page.locator('.number-key[data-number="'+d+'"]').click();}
      await page.waitForFunction(()=>window.flow.at(-1).full,null,{timeout:10000});
      await page.waitForTimeout(700);
      await snap(name+"-full");
      // Before this change egg, buddy and beast did not reach the guide in this flow.
      if(!last&&(revised||!["egg","buddy","beast"].includes(name))){
        await page.waitForFunction(()=>window.flow.at(-1).overlay,null,{timeout:45000});
        await page.waitForTimeout(600);
        await snap(name+"-overlay");
      }
      await page.waitForFunction(()=>window.flowDone,null,{timeout:45000});
      await snap(name+"-next");
      const {flow,done}=await page.evaluate(()=>({flow:window.flow,done:window.flowDone}));
      const movieAt=flow.findIndex(f=>f.movie),fullAt=flow.findIndex(f=>f.full),flashAt=flow.findIndex(f=>f.flash);
      const after=flow.slice(movieAt),leaked=after.filter(f=>!f.covered&&f.old).length;
      const overlays=after.filter(f=>f.overlay);
      const report={name,fullMs:Math.round(flow[movieAt].t-flow[fullAt].t),
        flashMs:flashAt<0?0:Math.round(flow[movieAt].t-flow[flashAt].t),oldVehicleFrames:leaked,
        overlayMs:overlays.length?Math.round(overlays.at(-1).t-overlays[0].t):0,...done};
      console.log("MQ-130",JSON.stringify(report));
      if(revised){
        assert.ok(report.flashMs>=1200,"gauge must sparkle about 1.5s: "+JSON.stringify(report));
        assert.equal(leaked,0,"finished vehicle came back: "+JSON.stringify(report));
        assert.equal(await page.locator("#reward-curtain,dialog[open]").count(),0);
        if(last)assert.equal(report.overlayMs,0);
        else {assert.ok(report.overlayMs>=1800,JSON.stringify(report));assert.notEqual(done.vehicle,done.next);}
      }
    }
  }})),
  // MQ-135: the vehicle detail must not replay the sparkle of a gauge that was full in the last question.
  {id:"detail-gauge", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await page.route("**/app.js",async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text()).replace(/\}\)\(\);\s*$/, "window.reviewState=state;window.reviewDetail=openVehicleDetail;})();")});
    });
    for(const [name,seed] of [["energy",{friendship:5,friendly:true,energy:29}],["friendship",{friendship:4,friendly:false,energy:0}]]){
      // A fresh profile each time: a finished mode cannot be started again on the same day.
      await start(page,url);
      await page.evaluate(seed=>window.MQProfileStorage.createProfileStorage(localStorage)
        .setRewardProgress(Array.from({length:23},()=>({discovered:true,stage:2,masterMedal:false,...seed}))),seed);
      await page.reload();
      await page.locator("#startup-loader").waitFor({state:"hidden",timeout:30000});
      if(await page.locator("#level-up-overlay").isVisible())await page.locator("#level-up-close").click();
      await page.locator("#start-button").click();
      await page.locator("#mode-select-normal").click();
      await page.locator("#play-screen.active").waitFor({timeout:30000});
      await page.waitForFunction(()=>window.reviewState.current&&!window.reviewState.transitioning,null,{timeout:30000});
      await page.evaluate(()=>{window.reviewState.initialIndex=window.reviewState.questions.length-1;});
      const [,a,b]=(await page.locator("#problem-card").innerText()).match(/(\d+)\s*÷\s*(\d+)/).map(Number);
      for(const d of String(Math.floor(a/b)))await page.locator('.number-key[data-number="'+d+'"]').click();
      if(a%b===0)await page.locator("#no-remainder-key").click();
      else {await page.locator("#remainder-key").click();await page.locator('.number-key[data-number="'+a%b+'"]').click();}
      // The real sparkle still plays before the acquisition.
      await page.locator("#vehicle-progress-ui .is-gauge-full").waitFor({timeout:15000});
      await page.waitForFunction(()=>!document.querySelector("#play-screen").classList.contains("active"),null,{timeout:45000});
      await page.evaluate(()=>window.reviewDetail(0));
      await page.locator("#collection-detail-screen.active #detail-progress-ui > *").waitFor();
      await page.waitForTimeout(1200);
      const sparkling=await page.locator("#detail-progress-ui .is-gauge-full").count();
      console.log("MQ-135",name,sparkling);
      if(!process.env.REVIEW_BASE)assert.equal(sparkling,0);
      await snap(name);
      await page.evaluate(()=>localStorage.clear());
    }
  }},
  // MQ-134: a zero before the first quotient digit skips the slot; a zero inside the quotient is written.
  {id:"long-division-zero", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await page.route("**/app.js",async route=>{
      const response=await route.fetch();
      await route.fulfill({response,body:(await response.text()).replace(/\}\)\(\);\s*$/, "window.reviewState=state;window.reviewDivision=setupLongDivision;})();")});
    });
    await start(page,url);
    await page.locator("#start-button").click();
    await page.locator("#mode-select-long-division").click();
    await page.locator("#play-screen.active").waitFor({timeout:30000});
    await page.waitForFunction(()=>window.reviewState.current&&!window.reviewState.transitioning,null,{timeout:30000});
    const ask=(dividend,divisor)=>page.evaluate(q=>{Object.assign(window.reviewState.current,q);window.reviewDivision(window.reviewState.current);},
      {dividend,divisor,quotient:Math.floor(dividend/divisor),remainder:dividend%divisor});
    const press=n=>page.locator('.number-key[data-number="'+n+'"]').click();
    const slots=()=>page.locator("#long-division-slots .long-division-slot").evaluateAll(all=>all.map(e=>
      (e.classList.contains("is-skipped-or-unused")?"skip":e.textContent||"-")+(e.classList.contains("is-active")?"*":"")).join(" "));
    await ask(912,3);
    await press(0);assert.equal(await slots(),"0 -* -","a zero where a digit is needed is written as before");
    await page.locator("#clear-key").click();
    for(const n of [3,0,4])await press(n);
    assert.equal(await slots(),"3 0 4");
    await ask(618,9);
    await press(0);
    assert.equal(await slots(),"skip -* -");
    await snap("skipped");
    await page.locator("#clear-key").click();assert.equal(await slots(),"-* - -");
    await page.locator("#long-division-skip-key").click();assert.equal(await slots(),"skip -* -");
    await ask(424,6);
    for(const n of [0,7,0])await press(n);
    assert.equal(await slots(),"skip 7 0");
    await snap("inside-zero");
    await press(4);
    await page.waitForFunction(()=>document.querySelector("#question-answer-card").classList.contains("correct"));
    await snap("correct");
    assert.equal(await page.locator("#long-division-skip-key").count(),1);
  }},
  // MQ-125: the rarity badge in every acquisition scene, longest name (four stars) included.
  {id:"rarity-badge", video:true, async run({page,url,snap}) {
    await page.route("**/app.js",async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace(/\}\)\(\);\s*$/, "window.reviewReward=showReward;})();");
      await route.fulfill({response,body});
    });
    await start(page,url);
    await page.mouse.click(2,2);
    // [name, stage, kind, vehicle, seconds until the shot]
    for(const [name,stage,kind,vehicle,at] of [
      ["discovery",1,"discovery",0,4.3],["equipment-falling",4,"evolution",15,2],["medal-falling",5,"evolution",15,2.7],
      ["medal-get",5,"evolution",19,9],["buddy",0,"buddy",15,8],["beast",0,"fusion",15,11.5]
    ]){
      await page.evaluate(([stage,kind,vehicleIndex])=>{
        window.reviewDone=false;
        window.reviewReward({stage,vehicleIndex,isNew:true,kind},false,()=>{window.reviewDone=true});
      },[stage,kind,vehicle]);
      await page.locator("#acquisition-movie, #beast-fusion canvas, dialog[open] canvas").first().waitFor({state:"visible",timeout:15000});
      await page.waitForTimeout(at*1000);
      await snap(name);
      await page.waitForFunction(()=>window.reviewDone,null,{timeout:20000});
    }
  }},
  // MQ-39: no energy setting on the parent screen or on the quest list.
  {id:"parent-settings", async run({page,url,snap}) {
    await start(page,url);
    // A child whose parent had chosen levels before the setting was removed.
    await page.evaluate(()=>{const store=window.MQProfileStorage.createProfileStorage(localStorage),id=store.getActiveProfileId(),settings=store.getProfileLearningSettings(id);
      store.setProfileLearningSettings(id,{...settings,energyMultipliers:{normal:"large",counting1:"almost-zero"},freePlayEnabled:true,freePlayEnergyMode:"almost-zero"});});
    await page.reload();
    await page.locator("#parent-settings-button").click();
    for(const digit of "3710")await page.locator(`[data-parent-pin-digit="${digit}"]`).click();
    await page.locator("#parent-settings-overlay").waitFor();
    await snap("parent-top");
    // The collection button and both ways out are usable without scrolling, and work.
    await page.locator("#parent-reenable-collection").click();
    const quick=page.locator(".parent-settings-quick-actions");
    const low=await quick.evaluate(row=>row.getBoundingClientRect().bottom>document.querySelector(".parent-settings-card").getBoundingClientRect().bottom);
    if(low)throw Error("The top buttons need scrolling");
    await snap("parent-collection-done");
    const target=()=>page.evaluate(()=>{const store=window.MQProfileStorage.createProfileStorage(localStorage);return store.getProfileLearningSettings(store.getActiveProfileId()).dailyTargetCounts.numbercards;});
    const plus=page.locator('.parent-mode-row[data-mode="numbercards"] .parent-target-control button').last();
    const before=await target();
    for(const [exit,saved] of [["cancel",false],["save",true]]){
      if(!await page.locator("#parent-settings-overlay").isVisible()){
        await page.locator("#parent-settings-button").click();
        for(const digit of "3710")await page.locator(`[data-parent-pin-digit="${digit}"]`).click();
      }
      await plus.click();
      await quick.locator(".parent-settings-"+exit).click();
      await page.locator("#parent-settings-overlay").waitFor({state:"hidden"});
      if((await target()!==before)!==saved)throw Error(exit+": wrong target "+await target());
    }
    await page.locator("#parent-settings-button").click();
    for(const digit of "3710")await page.locator(`[data-parent-pin-digit="${digit}"]`).click();
    await page.locator("#parent-settings-save").scrollIntoViewIfNeeded();
    await snap("parent-bottom");
    await page.locator("#parent-settings-close").click();
    await page.locator("#start-button").click();
    await page.locator("#mode-select-screen.active").waitFor();
    await snap("quest-list");
    // The cards stay clear of the characters painted on the background (x 370-1030 of 1400), and every name fits.
    const cards=await page.evaluate(()=>{const stage=document.querySelector(".mode-select-stage").getBoundingClientRect(),scale=stage.width/1400;
      return [...document.querySelectorAll(".mode-select-choice:not([hidden])")].map(card=>{const r=card.getBoundingClientRect(),name=card.querySelector(".mode-select-name");
        return {id:card.dataset.mode,left:(r.left-stage.left)/scale,right:(r.right-stage.left)/scale,height:r.height/scale,fits:name.scrollWidth<=name.clientWidth};});});
    const bad=cards.filter(card=>card.left<369||card.right>1031||card.height>92||!card.fits);
    if(!cards.length||bad.length)throw Error("mode cards: "+JSON.stringify(bad));
    await page.locator("#mode-select-phonics-words").scrollIntoViewIfNeeded();
    await snap("quest-list-longest");
    // One quest left, then everything finished with free play on.
    const finish=left=>page.evaluate(left=>{const store=window.MQProfileStorage.createProfileStorage(localStorage),mission=store.getDailyMission();
      const ids=[...document.querySelectorAll(".mode-select-choice[data-mode]")].map(button=>button.dataset.mode);
      const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format();
      store.setDailyMission({...mission,date,completedCounts:Object.fromEntries(ids.map((id,index)=>[id,index===left?0:9]))});},left);
    for(const [left,name] of [[1,"quest-list-done"],[-1,"quest-list-free-play"]]){
      await finish(left);
      await page.locator("#mode-select-back").click();
      await page.locator("#start-screen.active").waitFor();
      await page.locator("#start-button").click();
      await page.locator("#mode-select-screen.active").waitFor();
      await snap(name);
      if(left===1){await page.locator("#mode-select-phonics-words").scrollIntoViewIfNeeded();await snap("quest-list-longest-done");}
    }
  }},
  // MQ-86: a tapped quest must respond at once, also after leaving a quest.
  {id:"quest-select", video:true, async run({page,url,snap}) {
    await start(page,url);
    await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).setRewardProgress(
      Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:2,energy:0,masterMedal:false}))));
    await page.reload();
    const quest=page.locator("#mode-select-normal");
    await page.locator("#start-button").click();
    await page.locator("#mode-select-screen.active").waitFor();
    for(const round of ["first","second"]){
      await quest.click();
      await page.locator("#play-screen.active").waitFor();
      await page.waitForFunction(()=>!document.querySelector("#assist-button").disabled);
      await snap(round+"-start");
      await page.locator("#quit-button").click();
      await page.locator("#quit-confirm-cancel").click();
      await page.locator("#mode-select-screen.active").waitFor();
    }
    await snap("list");
    // Hold image decoding so the accepted state can be photographed.
    await page.evaluate(()=>{
      const decode=HTMLImageElement.prototype.decode,gate=new Promise(resolve=>{window.releaseDecode=resolve;});
      HTMLImageElement.prototype.decode=function(){return gate.then(()=>decode.call(this));};
    });
    await quest.click();
    await page.mouse.move(2,2);
    await snap("tapped");
    await page.evaluate(()=>window.releaseDecode());
    await page.locator("#play-screen.active").waitFor();
  }},
  // MQ-123: the previous gauge must stay until the next question replaces it.
  {id:"gauge-hold", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    const revised=await page.evaluate(async()=>(await (await fetch("./app.js")).text()).includes("friendshipComplete"));
    const cases=[
      {name:"friendship",mode:"#mode-select-normal",seed:{discovered:true,friendship:4,friendly:false,stage:2,energy:0,masterMedal:false},
        ok:s=>s.hearts>=4&&s.energy===null,held:s=>s.hearts===5},
      {name:"cards-robot",mode:"#mode-select-number-cards",seed:{discovered:true,friendship:5,friendly:true,stage:2,energy:29,masterMedal:false},
        ok:s=>s.hearts===null&&s.energy?.required===30,held:s=>s.energy.value===30}
    ];
    for(const c of cases){
      await page.evaluate(seed=>window.MQProfileStorage.createProfileStorage(localStorage)
        .setRewardProgress(Array.from({length:23},()=>({...seed}))),c.seed);
      await page.reload();
      await page.locator("#start-button").click();
      await page.locator(c.mode).click();
      await page.locator("#play-screen.active").waitFor({timeout:30000});
      await page.waitForFunction(()=>document.querySelector("#progress-count")?.textContent.trim().startsWith("1 "));
      await page.waitForFunction(()=>!document.querySelector("#assist-button")?.disabled,null,{timeout:25000});
      await page.evaluate(()=>{
        window.holdSamples=[];
        const first=document.querySelector("#progress-count").textContent,visible=e=>e&&!e.hidden&&e.getClientRects().length>0;
        const sample=()=>{
          if(document.querySelector("#progress-count").textContent!==first)return;
          const h=document.querySelector("#friendship-progress"),e=document.querySelector("#energy-progress");
          window.holdSamples.push({hearts:visible(h)?h.querySelectorAll(".friendship-heart.is-filled").length:null,
            energy:visible(e)?{value:Number(document.querySelector("#energy-current").textContent),required:Number(document.querySelector("#energy-required").textContent)}:null,
            movie:Boolean(document.querySelector("#acquisition-movie"))});
          requestAnimationFrame(sample);
        };
        sample();
      });
      await snap(c.name+"-before");
      if(c.name==="friendship"){
        const [,a,b]=(await page.locator("#problem-card").innerText()).match(/(\d+)\s*÷\s*(\d+)/).map(Number);
        for(const d of String(Math.floor(a/b)))await page.locator('.number-key[data-number="'+d+'"]').click();
        if(a%b===0)await page.locator("#no-remainder-key").click();
        else {await page.locator("#remainder-key").click();for(const d of String(a%b))await page.locator('.number-key[data-number="'+d+'"]').click();}
      }else await page.evaluate(()=>{
        const cards=[...document.querySelectorAll("#play-stage .number-card")].sort((a,b)=>parseInt(a.textContent)-parseInt(b.textContent));
        if(!cards.length)throw Error("Number cards missing");
        cards.forEach(card=>card.click());
      });
      // The frame just before the movie is where the next stage used to leak.
      await page.waitForFunction(()=>window.holdSamples.at(-1)?.hearts===5||window.holdSamples.at(-1)?.energy?.value>=30||window.holdSamples.at(-1)?.energy?.value===0,null,{timeout:15000});
      await snap(c.name+"-held");
      await page.locator("#acquisition-movie").waitFor({timeout:20000});
      await page.waitForFunction(()=>!document.querySelector("#progress-count").textContent.trim().startsWith("1 "),null,{timeout:40000});
      const samples=await page.evaluate(()=>window.holdSamples);
      const bad=samples.filter(s=>!c.ok(s));
      console.log("MQ-123",c.name,JSON.stringify({frames:samples.length,movie:samples.filter(s=>s.movie).length,bad:bad.length,firstBad:bad[0]}));
      if(revised){
        assert.equal(bad.length,0,JSON.stringify(bad[0]));
        assert.ok(samples.some(s=>s.movie)&&c.held(samples.filter(s=>s.movie)[0]),"gauge not held at movie start: "+JSON.stringify(samples.filter(s=>s.movie)[0]));
      }
      await snap(c.name+"-next");
    }
  }},
  // MQ-129: a new round must show 0秒 from its first visible frame.
  {id:"round-timer", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    // Test-only access: end a round without answering every question, and
    // allow replaying a mode whose daily mission is already complete.
    await page.route("**/app.js",async route=>{
      const response=await route.fetch();
      const body=(await response.text()).replace(/\}\)\(\);\s*$/, "window.reviewFinishRound=finishRound;isModeAvailableForMission=()=>true;})();");
      await route.fulfill({response,body});
    });
    await start(page,url);
    // The timer waits for the character entrance (about one second), which
    // only plays for vehicles the child has already discovered.
    await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).setRewardProgress(
      Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:3,energy:0,masterMedal:false}))));
    await page.reload();
    await page.locator("#startup-loader").waitFor({state:"hidden",timeout:20000});
    const revised=await page.evaluate(async()=>(await (await fetch("./app.js")).text()).includes('$("elapsed-time").textContent = formatTime(0)'));
    const elapsed=page.locator("#elapsed-time");
    // Record every distinct time shown while the play screen is visible.
    const watch=()=>page.evaluate(()=>{
      const seen=window.timerSeen=[];
      const sample=()=>{
        if(window.timerSeen!==seen)return;
        const text=document.querySelector("#elapsed-time").textContent;
        if(document.querySelector("#play-screen.active")&&seen.at(-1)!==text)seen.push(text);
        requestAnimationFrame(sample);
      };
      sample();
    });
    const play=async(name,open)=>{
      await watch();
      await open();
      await page.locator("#play-screen.active").waitFor({timeout:30000});
      await snap(name+"-first");
      await page.waitForFunction(()=>window.timerSeen.includes("0秒")&&window.timerSeen.at(-1)==="3秒",null,{timeout:30000});
      const seen=await page.evaluate(()=>window.timerSeen);
      console.log("MQ-129",name,JSON.stringify(seen));
      if(revised)assert.deepEqual(seen,["0秒","1秒","2秒","3秒"],name);
    };
    const finish=async()=>{
      const shown=await elapsed.textContent();
      await page.evaluate(()=>{window.timerSeen=null;window.reviewFinishRound();});
      await page.locator("#result-screen.active").waitFor({timeout:30000});
      const result=await page.locator("#result-time").textContent();
      assert.equal(await elapsed.textContent(),result);
      assert.ok(parseInt(result)>=parseInt(shown),"result time "+result+" < "+shown);
    };
    await page.locator("#start-button").click();
    await page.locator("#mode-select-screen.active").waitFor();
    await play("initial",()=>page.locator("#mode-select-normal").click());
    // Pausing keeps the time; quitting returns to the mode list.
    await page.locator("#quit-button").click();
    await page.locator("#quit-confirm").waitFor();
    const paused=await elapsed.textContent();
    await page.waitForTimeout(1500);
    assert.equal(await elapsed.textContent(),paused);
    await page.locator("#quit-confirm-continue").click();
    await page.waitForFunction(before=>parseInt(document.querySelector("#elapsed-time").textContent)===parseInt(before)+1,paused,{timeout:5000});
    await page.locator("#quit-button").click();
    await page.locator("#quit-confirm-cancel").click();
    await page.locator("#mode-select-screen.active").waitFor();
    await play("after-quit",()=>page.locator("#mode-select-number-cards").click());
    await finish();
    await play("after-finish-again",()=>page.locator("#again-button").click());
    await finish();
    await page.locator("#finish-button").click();
    await page.locator("#mode-select-screen.active").waitFor();
    await play("after-finish-other",()=>page.locator("#mode-select-normal").click());
  }},
  {id:"incubator-progress", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    // Seed an isolated browser profile with known before/after values.
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      const p=Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:i<10,energy:i===0?199:i===1?200:50,hatched:i===1,fusionEnergy:i===1?2:0}));
      store.setRewardProgress(p);
      store.setIncubator({unlocked:3,announced:3,targets:[0,1,2],seen:{0:{hatched:false,energy:196},1:{hatched:false,energy:198},2:{hatched:false,energy:50}}});
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    await page.locator("#incubator-room-button").click();
    await page.locator("#incubator-room").waitFor({state:"visible"});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    const status=page.locator("#incubator-room .incubator-energy-digital");
    await status.nth(2).waitFor();
    const revised=await page.evaluate(()=>typeof window.MQIncubator.previousEnergy==="function");
    if(revised){
      assert.deepEqual(await status.evaluateAll(es=>es.map(e=>Array.from(e.children).map(c=>c.textContent))),[["196","▼","199","200"],["0","▼","2","300"],["50","200"]]);
      const layout=await status.evaluateAll(es=>es.map(e=>({size:e.getBoundingClientRect().width,children:[...e.children].map(c=>({width:c.scrollWidth,client:c.clientWidth,font:parseFloat(getComputedStyle(c).fontSize)}))})));
      assert.ok(layout.every(x=>x.size>0&&x.children.every(c=>c.width<=c.client+1)),JSON.stringify(layout));
      assert.ok(layout[0].children[0].font<layout[0].children[2].font);
    }
    await snap("comparison");
    await page.locator("#incubator-room-back").click();
    await page.locator("#incubator-room").waitFor({state:"hidden"});
    if(revised){
      const seen=await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getIncubator().seen);
      assert.deepEqual(seen[0],{hatched:false,energy:199});
      assert.deepEqual(seen[1],{hatched:true,energy:2});
    }
    await page.locator("#incubator-room-button").click();
    await page.locator("#incubator-room").waitFor({state:"visible"});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    await status.nth(2).waitFor();
    if(revised)assert.equal(await page.locator("#incubator-room .incubator-energy-previous").count(),0);
    await snap("reopened");
  }},
  {id:"vehicle-exit", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,energy:200,masterMedal:true,egg:true,hatched:true,fusionEnergy:10})));
    });
    await page.reload();
    await page.locator("#start-button").click();
    await page.locator("#mode-select-normal").click();
    await page.locator("#play-screen.active").waitFor();
    const revised=await page.evaluate(async()=> (await (await fetch("./app.js")).text()).includes("MQ-66: companion and medal"));
    await page.locator("#play-time-hourglass").waitFor();
    await snap("time-bonus");
    const badge=await page.locator("#progress-badge").boundingBox();
    const bonus=await page.locator("#play-time-hourglass").boundingBox();
    assert.ok(badge.x+badge.width < bonus.x || badge.y+badge.height < bonus.y, "問題数とタイムボーナスが重複");
    await page.locator(".play-egg.is-buddy").waitFor();
    await snap("buddy-initial");
    if(await page.evaluate(()=>getComputedStyle(document.querySelector(".play-egg.is-buddy")).width==="185px")){
      assert.ok(await page.evaluate(()=>{
        const pet=document.querySelector(".play-egg.is-buddy"),egg=pet.cloneNode();
        egg.classList.remove("is-buddy");pet.after(egg);
        const aligned= Math.abs(egg.getBoundingClientRect().bottom-pet.getBoundingClientRect().bottom)<1;
        egg.remove();return aligned;
      }),"卵とバディの下端");
    }
    await page.evaluate(()=>{
      const old=document.querySelector("#answer-character").src;
      window.exitSamples=[];
      window.exitSampling=true;
      const sample=()=>{
        if(!window.exitSampling)return;
        const c=document.querySelector("#answer-character"),e=document.querySelector(".play-egg"),m=document.querySelector("#play-master-medal");
        window.exitSamples.push({old:c.src===old,hidden:c.hidden,buddy:!!e&&!e.hidden,medal:!m.hidden});
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    const original=await page.locator("#answer-character").getAttribute("src");
    for(let i=1;i<=5;i++){
      await page.waitForFunction(()=>document.querySelector("#keypad")?.getAttribute("aria-busy")==="false"&&!document.querySelector("#assist-button")?.disabled,null,{timeout:25000});
      const match=(await page.locator("#problem-card").innerText()).match(/(\d+)\s*÷\s*(\d+)/);
      assert.ok(match);
      const a=Number(match[1]),b=Number(match[2]);
      for(const d of String(Math.floor(a/b)))await page.locator('.number-key[data-number="'+d+'"]').click();
      if(a%b===0)await page.locator("#no-remainder-key").click();
      else {await page.locator("#remainder-key").click();for(const d of String(a%b))await page.locator('.number-key[data-number="'+d+'"]').click();}
      if(i<5)await page.waitForFunction(n=>document.querySelector("#progress-count")?.textContent?.trim()===(n+1)+" / 10",i,{timeout:25000});
    }
    await page.waitForFunction(src=>document.querySelector("#answer-character").getAttribute("src")!==src,original,{timeout:35000});
    await snap("next-vehicle");
    const samples=await page.evaluate(()=>{window.exitSampling=false;return window.exitSamples;});
    const gap=samples.filter(s=>s.old&&s.hidden);
    assert.ok(gap.length>0,"outgoing hidden interval not observed");
    if(revised)assert.ok(gap.every(s=>!s.buddy&&!s.medal),JSON.stringify(gap.slice(0,5)));
    console.log("MQ-66 outgoing hidden frames",JSON.stringify(gap.slice(0,8)),gap.length);
  }},

  {id:"reward-gauge", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      const date=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format(new Date());
      store.setDailyMission({date,completedCounts:Object.fromEntries([...document.querySelectorAll(".mode-select-choice[data-mode]")].map(e=>[e.dataset.mode,10])),questRewardLevel:1});
      store.setRewardProgress(Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,energy:120,masterMedal:true})));
      store.creditTimeEnergy(8,"visual-gauge-test");
    });
    await page.reload();
    await page.locator("#start-button").click();
    await page.locator("#quest-bonus-continue").click();
    const patrol=page.locator('#collection-grid .collection-card[data-vehicle="0"]');
    const revised=await page.evaluate(async()=> (await (await fetch("./app.js")).text()).includes("function prepareChargeProgressPanel("));
    async function charge(name,initial,final) {
      await patrol.click();
      // Observe actual painted frames from the first instant the panel exists.
      await page.evaluate(()=>{
        window.gaugeSamples=[];
        window.gaugeSampling=true;
        const sample=()=>{
          if(!window.gaugeSampling)return;
          const p=document.querySelector("#phonics-scan-showcase .phonics-scan-progress .energy-progress");
          if(p){
            const f=p.querySelector(".energy-fill"),v=p.querySelectorAll(".energy-value span"),cap=p.querySelector(".energy-capsule");
            window.gaugeSamples.push({value:Number(v[0].textContent),required:Number(v[v.length-1].textContent),ratio:f.getBoundingClientRect().height/cap.getBoundingClientRect().height});
          }
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await page.locator("#phonics-grow-accept").click();
      const gauge=page.locator("#phonics-scan-showcase .phonics-scan-progress .energy-progress");
      await gauge.waitFor({timeout:15000});
      await snap(name+"-initial");
      await page.waitForFunction(target=>Number(document.querySelector("#phonics-scan-showcase .phonics-scan-progress .energy-value span")?.textContent)===target,final,{timeout:15000});
      await snap(name+"-final");
      const samples=await page.evaluate(()=>{window.gaugeSampling=false;return window.gaugeSamples;});
      assert.ok(samples.length>0);
      if(revised){
        assert.equal(samples[0].value,initial,JSON.stringify(samples[0]));
        assert.ok(samples.every(s=>s.value>=initial&&s.value<=final&&s.required===500&&Math.abs(s.ratio-s.value/s.required)<.04),JSON.stringify(samples.filter(s=>Math.abs(s.ratio-s.value/s.required)>=.04).slice(0,8)));
        assert.ok(samples.some(s=>s.value===final));
      }
      console.log(name,JSON.stringify({first:samples[0],last:samples.at(-1),count:samples.length}));
    }
    await page.locator("#collection-screen.is-time-bonus-select").waitFor();
    await charge("time",120,128);
    await page.locator("#collection-header-title").filter({hasText:"クエスト"}).waitFor({timeout:25000});
    await charge("quest",128,138);
  }},

  // MQ-77: まねする練習とテストを1つにした「えいごのことば」。声は鳴らさず、場面ごとに止めて撮る。
  {id:"word-lesson", async run({page,url,snap}) {
    await start(page,url);
    if(!await page.locator("#word-lesson-screen").count()){await snap("not-available","unavailable");return;}
    await page.addInitScript(()=>{const wait=window.setTimeout;
      window.setTimeout=(fn,ms,...rest)=>ms===2000&&window.reviewHold?(window.reviewNext=fn,0):wait(fn,ms===2000?(window.reviewNote&&!document.querySelector('#word-lesson-note').hidden?1e8:5):[1200,900,600,500].includes(ms)?5:ms,...rest);});
    const open=async({rounds,hold,part="part3",testFirst=false})=>{
      await page.evaluate(({rounds,part,testFirst})=>{
        const store=window.MQProfileStorage.createProfileStorage(localStorage),id=store.getActiveProfileId();
        localStorage.setItem("mq.dolch-test.v1."+encodeURIComponent(id)+(part==="part1"?"":"."+part),JSON.stringify({version:1,words:{},
          runs:testFirst?[{lesson:true,testFirst:true,day:"2026-01-01",english:12,meaning:12,seconds:60,mistakes:Object.fromEntries(Array.from({length:12},(_,i)=>[i,{}]))}]:[],
          lesson:{rounds,...(testFirst?{testFirstOn:"2026-01-01"}:{})}}));
      },{rounds,part,testFirst});
      await page.reload();
      await page.evaluate(hold=>{window.reviewHold=hold;
        window.MQEnglishVoice={prepare(){},keepOpen(){},stop(){},speak(word,on){window.reviewWord=word;window.reviewSaid=(window.reviewSaid||0)+1;window.reviewEnd=()=>on.onend?.();if(!window.reviewHold)setTimeout(window.reviewEnd,5);}};},hold);
      await page.locator("#start-button").click();
      await page.locator("#mode-select-dolch-"+(part==="part1"?"basic":part)).scrollIntoViewIfNeeded();
      if(hold&&part==="part3")await snap("mode-select");
      await page.locator("#mode-select-dolch-"+(part==="part1"?"basic":part)).click();
      await page.locator((testFirst?"#dolch-test-screen":"#word-lesson-screen")+".active").waitFor({timeout:30000});
    };
    for(const part of ["part3","part1"]){
      await open({rounds:0,hold:true,part});
      // （英語 → まね）を3回 → 日本語、の順に進める（MQ-192）。
      await page.addStyleTag({content:".word-lesson-cue *{animation:none!important}#word-lesson-track b{transition:none!important}"});
      await page.waitForFunction(()=>window.reviewSaid===1);
      await snap(part+"-listen");
      for(const said of [2,3,4]){
        await page.evaluate(()=>window.reviewEnd());
        await page.locator(".word-lesson-cue.is-turn").waitFor();
        if(said===2)await snap(part+"-imitate");
        await page.evaluate(()=>window.reviewNext());await page.waitForFunction(n=>window.reviewSaid===n,said);
      }
      await snap(part+"-meaning");
    }
    // Previewだけに出る確認用のボタン。押すと、4回目の最初から始まる。
    if(await page.locator("#word-lesson-jump").count()){
      await page.evaluate(()=>document.querySelector("#app-version").classList.add("is-preview"));
      await page.locator("#word-lesson-quit").click();await page.locator("#lesson-quit-cancel").click();
      await page.locator("#mode-select-dolch-basic").click();
      await page.locator("#word-lesson-jump").waitFor();
      await snap("preview-jump");
      await page.evaluate(()=>{window.reviewHold=false;});
      await page.locator("#word-lesson-jump").click();
      await page.locator("#word-lesson-action",{hasText:"はじめる"}).waitFor({timeout:30000});
    }
    await page.evaluate(()=>window.dispatchEvent(new Event("blur")));
    await open({rounds:3,hold:false});
    await page.locator("#word-lesson-action",{hasText:"はじめる"}).waitFor({timeout:30000});
    await snap("ready");
    await page.locator("#word-lesson-action").click();
    await page.locator("#dolch-test-screen.active").waitFor();
    await snap("test-spelling");
    const card=word=>page.locator('#dolch-test-board .dt-card[data-word="'+word+'"]');
    const takeTest=async(count,misses)=>{for(let i=0;i<count;i++){
      const word=await page.evaluate(()=>window.reviewWord);
      if(i<misses){await page.locator("#dolch-test-board .dt-card:not(.dt-used):not([data-word="+word+"])").first().click();await page.locator(".dt-card-mark").waitFor({state:"detached"});}
      await card(word).click();await page.locator("#dolch-test-word").waitFor();
      if(i===0&&misses===2)await snap("test-meaning");
      await card(word).click();await page.locator(".dt-card-mark").waitFor({state:"detached"});
    }
    await page.locator("#dolch-test-finish").waitFor();};
    await takeTest(20,2);
    await snap("result");
    await page.evaluate(()=>{window.reviewHold=true;});
    await page.locator("#dolch-test-finish").click();
    await page.locator("#word-lesson-screen.active").waitFor();
    await snap("missed-words");
    // テストから始まる段階：2日続けて全問正解で卒業。間違えた言葉には理由を出す。
    for(const misses of [0,1]){
      await open({rounds:6,hold:false,part:"part1",testFirst:true});
      await page.locator("#dolch-test-board .dt-card:not(:disabled)").first().waitFor();
      await takeTest(12,misses);
      await snap(misses?"test-first-result":"graduated");
    }
    // 間違えた言葉の、子どもの番で止める。
    await page.evaluate(()=>{window.reviewNote=true;});
    await page.locator("#dolch-test-finish").click();
    await page.locator("#word-lesson-note").waitFor({timeout:30000});
    await page.locator(".word-lesson-cue.is-turn").waitFor();
    await snap("note");
  }},

  // MQ-157・166: 「フォニックスでよんでみよう」の場面と、英語の学習画面で使う全部の字。どの字も、アプリに入れた1つの書体で出す。
  {id:"english-letters", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.locator("#start-button").click();
    await page.locator("#mode-select-phonics-words").scrollIntoViewIfNeeded();
    await page.locator("#mode-select-phonics-words").click();
    await page.locator("#phonics-words-screen.active").waitFor({timeout:30000});
    // 声は鳴らさず、間を縮めて進め、決めた声で止めて撮る。
    const until=async(target,name)=>{
      await page.evaluate(target=>{window.reviewStop=target;window.reviewStopped="";const next=window.reviewNext;window.reviewNext=null;next?.();},target);
      await page.waitForFunction(target=>window.reviewStopped===target,target,{timeout:30000});
      await page.waitForTimeout(700);
      await snap(name);
    };
    await page.evaluate(()=>{const wait=window.setTimeout;window.setTimeout=(fn,ms,...rest)=>wait(fn,ms===10000?ms:Math.min(ms,20),...rest);
      window.MQEnglishVoice={prepare(){},keepOpen(){},stop(){},speak(text,on){on.onstart?.(300);
      if(window.reviewStop===on.clip){window.reviewStopped=on.clip;window.reviewNext=on.onend;}else setTimeout(()=>on.onend?.(),30);}};});
    const word=await page.locator("#phonics-lesson-letters .is-small").allTextContents();
    await until("phonics/"+word[1],"letters");
    await until("phonics/guide-ball","ball");
    await until("phonics/guide-touch","read");
    await until("phonics/"+word.join(""),"answer");
    // 残りの言葉は、最後の場面まで自動で進める。
    await page.evaluate(()=>{window.reviewStop="";window.reviewNext?.();});
    await page.locator("#phonics-lesson-cheer").waitFor({timeout:60000});
    await page.waitForTimeout(1500);
    await snap("finish");
    // 端末の書体に頼る字がないこと。書体に字がなければ、代わりの書体を変えると幅が変わる。
    const missing=await page.evaluate(()=>{
      const canvas=document.createElement("canvas").getContext("2d"),width=(font,char)=>{canvas.font="700 200px "+font;return canvas.measureText(char).width;};
      return Array.from("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,!?'’").filter(char=>width('"Mique English",monospace',char)!==width('"Mique English",serif',char));
    });
    assert.deepEqual(missing,[]);
    await page.evaluate(()=>{
      const sheet=document.createElement("div");sheet.id="review-letters";
      sheet.style.cssText="position:fixed;inset:0;z-index:2147483647;background:#fff;color:#132b50;display:flex;flex-direction:column;align-items:center;justify-content:center;font:700 5.2vw/1.6 'Mique English'";
      for(const line of ["ABCDEFGHIJKLM","NOPQRSTUVWXYZ","abcdefghijklm","nopqrstuvwxyz","toy  city  yet  Quit"]){const row=document.createElement("div");row.textContent=line;row.style.whiteSpace="pre";sheet.append(row);}
      document.body.append(sheet);
    });
    await snap("alphabet");
  }},

  // MQ-22: 英会話モード「えいごで おはなし」。声は鳴らさず、決めた音や子どもの番で止めて撮る。
  {id:"english-talk", async run({page,url,snap}) {
    await start(page,url);
    if(!await page.locator("#english-talk-screen").count()){await snap("not-available","unavailable");return;}
    await page.addInitScript(()=>{const wait=window.setTimeout;
      window.setTimeout=(fn,ms,...rest)=>{
        if(ms===1800||ms===3000)return 0; // 口は開いたまま撮る
        if(ms===2500||ms===4000){
          const label=document.querySelector("#english-talk-cue-label").textContent;
          if(window.reviewStop===label){window.reviewStopped=label;window.reviewNext=fn;return 0;}
          return wait(fn,5);
        }
        return wait(fn,[300,500,800,1000,2000,3500].includes(ms)||(ms>=700&&ms<800)?5:ms,...rest);
      };});
    const open=async rewards=>{
      await page.evaluate(rewards=>{
        const store=window.MQProfileStorage.createProfileStorage(localStorage),id=store.getActiveProfileId(),old=store.getProfileLearningSettings(id);
        store.setProfileLearningSettings(id,{...old,dailyTargetCounts:{...old.dailyTargetCounts,"english-talk-part1":2}});
        if(rewards)store.setRewardProgress(rewards);
      },rewards);
      await page.reload();
      await page.evaluate(()=>{
        window.MQEnglishVoice={prepare(){},keepOpen(){},stop(){},speak(text,on){on.onstart?.();
          if(window.reviewStop===on.clip){window.reviewStopped=on.clip;window.reviewNext=on.onend;}else setTimeout(()=>on.onend?.(),5);}};
      });
      await page.locator("#start-button").click();
      const button=page.locator("#mode-select-english-talk-part1");
      await button.scrollIntoViewIfNeeded();
      if(!rewards)await snap("mode-select");
      await button.click();
      await page.locator("#english-talk-screen.active").waitFor({timeout:30000});
    };
    // 決めた音、または子どもの番まで進めて止める。
    const until=async(target,name)=>{
      await page.evaluate(target=>{window.reviewStop=target;window.reviewStopped="";const next=window.reviewNext;window.reviewNext=null;next?.();},target);
      await page.waitForFunction(target=>window.reviewStopped===target,target,{timeout:30000});
      if(name)await snap(name);
    };
    // 子どもの番は、男の子の口が動いている（MQ-194）。
    const speaking=async()=>{await page.locator(".et-boy.is-talking").first().waitFor({timeout:5000});};
    const begin=async()=>{await page.evaluate(()=>{window.reviewStop="english/hello";});await page.locator("#english-talk-start").click();
      await page.waitForFunction(()=>window.reviewStopped==="english/hello");};
    const choose=async(card,name)=>{
      await until("talk/n-choose");await page.evaluate(()=>{window.reviewStop="";window.reviewNext();window.reviewNext=null;});
      await page.locator(".et-row.is-asking").waitFor();
      if(name)await snap(name);
      await page.locator(".et-answer").nth(card).click();
    };
    const finish=async()=>{await page.evaluate(()=>{window.reviewStop="";window.reviewNext?.();window.reviewNext=null;});await page.locator(".et-is-done").waitFor({timeout:30000});};
    await open(null);
    await snap("home");
    await begin();
    await snap("question");
    await until("まねしてみよう！","imitate");await speaking();
    await choose(2,"choose");
    await until("talk/im-good-boy","other-answers");
    await until("english/nice-to-meet-you","long-question");
    await until("talk/n-talk","talk-guide");
    await until("english/hello","talk-question");
    await until("talk/n-answer","talk-answer-voice");
    await until("きみの ばん！","talk-answer");await speaking();
    await until("まねしてみよう！","talk-imitate");await speaking();
    await until("talk/n-more","talk-card");
    await until("talk/im-good-boy","talk-other-answers");
    await until("まねしてみよう！","talk-other-imitate");await speaking();
    await finish();
    await snap("done-first-vehicles");
    await page.locator("#english-talk-action").click();
    await page.locator("#phonics-reward-intro-continue").waitFor({timeout:30000});
    // 獲得済みの絵。地面から離れて描かれたヘリコプターでも、影が足もとに付くこと。
    await open(Array.from({length:23},(_,i)=>i===18?{discovered:true,friendship:0,friendly:false,stage:2,energy:0}:{discovered:false}));
    await begin();
    await choose(0);
    await finish();
    await snap("done-helicopter");
  }},

  // MQ-117: the exit sits at the same bottom-right spot on every learning screen, except えいごのことば (MQ-77: × at top right).
  {id:"corner-controls", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    // Speech never ends headlessly; finish each utterance so the full button row appears.
    await page.addInitScript(()=>Object.defineProperty(window,"speechSynthesis",{value:{
      getVoices:()=>[],cancel(){},pause(){},resume(){},addEventListener(){},speak(u){setTimeout(()=>u.onend?.(),50);}
    }}));
    await start(page,url);
    await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).setRewardProgress(
      Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,energy:200,masterMedal:true,egg:true,hatched:true,fusionEnergy:120}))));
    const revised=await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--play-quit-width").trim()!=="");
    // Stage-canvas boxes, plus the number of text lines actually rendered.
    const boxes=(screen,ids)=>page.evaluate(({screen,ids})=>{
      const st=document.querySelector(screen+" > div").getBoundingClientRect(),k=st.width/1400,out={};
      for(const id of ids){
        const e=document.getElementById(id),r=e.getBoundingClientRect(),g=document.createRange();g.selectNodeContents(e);
        out[id]={l:(r.left-st.left)/k,t:(r.top-st.top)/k,r:(r.right-st.left)/k,b:(r.bottom-st.top)/k,
          lines:new Set([...g.getClientRects()].map(x=>Math.round(x.top))).size,text:g.getBoundingClientRect().width/k,wrap:getComputedStyle(e).whiteSpace};
      }
      return out;
    },{screen,ids});
    const check=(b,quit,row)=>{
      if(!revised)return;
      const q=b[quit];
      assert.ok(Math.abs(q.l-1248)<1&&Math.abs(q.r-1358)<1&&Math.abs(q.b-1033)<1,"exit position "+JSON.stringify(q));
      for(const id of row){assert.equal(b[id].lines,1,id+" wrapped");assert.equal(b[id].wrap,"nowrap",id);assert.ok(b[id].text<b[id].r-b[id].l-6,id+" text overflow");}
      for(let i=1;i<row.length;i++)assert.ok(b[row[i]].l-b[row[i-1]].r>=15,row[i-1]+" / "+row[i]+" "+JSON.stringify(b));
    };
    const open=async mode=>{
      await page.reload();
      await page.locator("#start-button").click();
      await page.locator("#mode-select-"+mode).click();
    };
    await open("normal");
    await page.locator("#play-screen.active").waitFor({timeout:30000});
    await page.waitForFunction(()=>!document.querySelector("#assist-button").disabled,null,{timeout:25000});
    check(await boxes("#play-screen",["assist-button","bgm-toggle-button","quit-button"]),"quit-button",["assist-button","bgm-toggle-button","quit-button"]);
    await snap("arithmetic");
    // Hold the clock so the widest countdown, あと 10 秒, stays on screen.
    await page.evaluate(()=>{const t=performance.now();performance.now=()=>t;});
    for(let i=0;i<2;i++)await page.locator('.number-key[data-number="9"]').click();
    await page.locator("#no-remainder-key").click();
    await page.locator("#wrong-answer-next").waitFor({timeout:10000});
    assert.equal(await page.locator("#wrong-answer-countdown").textContent(),"あと 10 秒");
    const row=["wrong-answer-countdown","assist-button","bgm-toggle-button","quit-button"];
    check(await boxes("#play-screen",row),"quit-button",row);
    await snap("wrong-answer-10");
    // 変更前の版には、まねする画面がない（MQ-77）。
    if(await page.locator("#word-lesson-screen").count()){
      await open("dolch-basic");
      await page.locator("#word-lesson-screen.active").waitFor({timeout:30000});
      // 英会話モードと同じ右上の×。右端は白い枠にそろう。新しい版だけを確かめる。
      if(await page.locator("#word-lesson-quit.lesson-close").count()){
        const {"word-lesson-quit":x}=await boxes("#word-lesson-screen",["word-lesson-quit"]);
        assert.ok(Math.abs(x.r-1358)<1&&Math.abs(x.t-14)<1&&Math.abs(x.r-x.l-65)<1,"close position "+JSON.stringify(x));
      }
      await page.locator("#word-lesson-quit").click();
      await page.locator("#lesson-quit-confirm").waitFor();
      await snap("english-quit-confirm");
      await page.locator("#lesson-quit-continue").click();
      assert.equal(await page.locator("#word-lesson-screen.active").count(),1);
      await page.locator("#word-lesson-quit").click();
      await page.locator("#lesson-quit-cancel").click();
      await page.locator("#mode-select-screen.active").waitFor();
    }
    // A stand-in player: the real one needs a YouTube session.
    await page.addInitScript(()=>{window.YT={PlayerState:{ENDED:0,PLAYING:1,PAUSED:2},Player:function(id,o){
      const p={state:-1,getPlayerState(){return this.state;},getCurrentTime:()=>0,seekTo(){},stopVideo(){},destroy(){},
        playVideo(){this.state=1;o.events.onStateChange({data:1});},pauseVideo(){this.state=2;o.events.onStateChange({data:2});}};
      setTimeout(()=>o.events.onReady({target:p}),0);return p;}};});
    await open("phonics-part-2");
    await page.locator("#phonics-intro-start:not([disabled])").click({timeout:30000});
    await page.locator("#phonics-youtube-screen.active").waitFor({timeout:15000});
    check(await boxes("#phonics-youtube-screen",["phonics-youtube-end","phonics-youtube-back"]),"phonics-youtube-back",["phonics-youtube-end","phonics-youtube-back"]);
    await snap("video");
    if(revised){
      for(const [button,name] of [["#phonics-youtube-end","video-finished-question"],["#phonics-youtube-back","video-quit-question"]]){
        await page.locator(button).click();
        await page.locator("#phonics-youtube-confirm").waitFor();
        assert.ok(await page.evaluate(()=>document.querySelector("#phonics-youtube-confirm").getBoundingClientRect().top>=document.querySelector(".phonics-youtube-player-frame").getBoundingClientRect().bottom),"covers the player");
        await snap(name);
        await page.locator("#phonics-youtube-confirm-stay").click();
      }
      await page.locator("#phonics-youtube-end").click();
      await page.locator("#phonics-youtube-confirm-leave").click();
      await page.locator("#collection-screen.active").waitFor({timeout:30000});
    }
  }},
  {id:"arithmetic-grading", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.locator("#start-button").click();
    await page.locator("#mode-select-multiplication").click();
    await page.locator("#play-screen.active").waitFor();
    await page.waitForFunction(()=>document.querySelector("#keypad")?.getAttribute("aria-busy")==="false" && document.querySelector(".multiplication-answer-slot.is-active"),null,{timeout:25000});
    const active=page.locator(".multiplication-answer-slot.is-active");
    const initial=await active.evaluate(e=>getComputedStyle(e).backgroundColor);
    assert.notEqual(initial,"rgba(0, 0, 0, 0)");
    await snap("input");
    const operands=await page.evaluate(()=>["multiplication-multiplicand","multiplication-multiplier"].map(id=>Number(document.getElementById(id).textContent.replace(/\s/g,""))));
    assert.ok(operands.every(Number.isFinite));
    const expected=String(operands[0]*operands[1]);
    const slots=page.locator(".multiplication-answer-slot");
    assert.equal(await slots.count(),expected.length);
    // Use the actual active input position, rather than assuming left-to-right entry.
    for(let i=0;i<expected.length;i++){
      const index=await active.evaluate(e=>Array.from(e.parentElement.children).indexOf(e));
      await page.locator('.number-key[data-number="'+expected[index]+'"]').click();
    }
    const card=page.locator("#question-answer-card");
    await page.waitForFunction(()=>document.querySelector("#question-answer-card").classList.contains("correct"),null,{timeout:10000});
    const revised=await page.evaluate(()=>Array.from(document.styleSheets).some(sheet=>{try{return Array.from(sheet.cssRules).some(rule=>rule.selectorText?.includes(".wrong:not(.wrong-mark-hidden)")&&rule.selectorText.includes(".multiplication-answer-slot"));}catch(error){if(error.name==="SecurityError")return false;throw error;}}));
    const styles=await slots.evaluateAll(elements=>elements.map(e=>({background:getComputedStyle(e).backgroundColor,border:getComputedStyle(e).borderTopWidth})));
    if(revised)assert.ok(styles.every(x=>x.background==="rgba(0, 0, 0, 0)"&&parseFloat(x.border)>0),JSON.stringify(styles));
    await snap("correct");
    // Isolated CSS state probe for shared slot families; not an end-to-end answer test.
    const probe=await page.evaluate(()=>{
      const c=document.querySelector("#question-answer-card"), p=document.querySelector("#multiplication-answer-row");
      const original=c.className; const results=[];
      for(const name of ["multiplication-answer-slot","multiplication-2x2-slot","long-division-slot","long-division-remainder-slot"]){
        const e=document.createElement("span");e.className=name+" is-active";p.append(e);
        const states={};
        for(const kind of ["","correct","wrong","wrong wrong-mark-hidden"]){
          c.className="question-answer-card multiplication-mode "+kind;
          states[kind||"input"]=getComputedStyle(e).backgroundColor;
        }
        results.push({name,states});e.remove();
      }
      c.className=original;return results;
    });
    for(const {name,states} of probe){
      assert.notEqual(states.input,"rgba(0, 0, 0, 0)",name);
      if(revised){
        assert.equal(states.correct,"rgba(0, 0, 0, 0)",name);
        assert.equal(states.wrong,"rgba(0, 0, 0, 0)",name);
        assert.equal(states["wrong wrong-mark-hidden"],states.input,name);
      }
    }
    console.log("MQ-87 shared slot CSS probe",JSON.stringify(probe));
  }},

  {id:"collection", async run({page,url,snap}) {
    await start(page,url);
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor();
    await page.locator("#collection-exit").waitFor({state:"visible"});
    await snap("collection");
  }},
  // MQ-58: the weekly guide opens over the first category list, stops the clock, and stays away for 7 days.
  {id:"collection-guide", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.evaluate(()=>"setCollectionGuideLastShownJst" in window.MQProfileStorage.createProfileStorage(localStorage))){await snap("before-guide","unavailable");return;}
    const guide=page.locator("dialog.collection-guide[open]");
    const open=async daysAgo=>{
      await page.evaluate(daysAgo=>{
        const store=window.MQProfileStorage.createProfileStorage(localStorage);
        store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:i<8,friendship:i<5?5:1,friendly:i<5,stage:i<4?3:1})));
        store.setTopCollectionLastUsedJst(null);
        store.setCollectionGuideLastShownJst(daysAgo===null?null:new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format(Date.now()-daysAgo*86400000));
      },daysAgo);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator("#start-screen.active").waitFor();
      await page.locator("#top-collection-button").click();
      await page.locator("#collection-screen.active").waitFor({timeout:45000});
      await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    };
    const tab=async c=>{await page.locator('.screen.active .category-button[data-category="'+c+'"]').click();await page.locator("#collection-category-items:not(.is-art-loading)").waitFor();};
    const saved=()=>page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getCollectionGuideLastShownJst());
    const today=await page.evaluate(()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format());

    await open(null);
    assert.equal(await guide.count(),0,"the garage top has different touches, so no guide there");
    await tab("vehicle");
    await guide.waitFor({timeout:10000});
    assert.equal(await saved(),today);
    const clipped=await guide.evaluate(d=>{
      const box=d.getBoundingClientRect(),out=[];
      if(box.left<0||box.top<0||box.right>innerWidth||box.bottom>innerHeight)out.push("dialog");
      for(const e of d.querySelectorAll("h2,h3,p,button")){
        const r=e.getBoundingClientRect(),p=(e.closest("section")||d).getBoundingClientRect();
        if(e.scrollWidth>e.clientWidth+1||r.left<p.left-1||r.right>p.right+1||r.bottom>p.bottom+1)out.push(e.textContent);
      }
      return out;
    });
    assert.deepEqual(clipped,[]);
    await snap("guide");
    // Longer than the 10-second step of the displayed clock.
    const clock=()=>page.locator("#collection-seconds").textContent();
    const before=await clock();
    await page.keyboard.press("Escape");
    await page.waitForTimeout(11000);
    assert.equal(await guide.count(),1);
    assert.equal(await clock(),before,"the viewing clock stops while the guide is open");
    await guide.getByRole("button",{name:"わかった！"}).click();
    await guide.waitFor({state:"detached"});
    await page.waitForFunction(before=>document.querySelector("#collection-seconds").textContent!==before,before,{timeout:15000});

    // What the guide says is what the list does.
    const items=()=>page.evaluate(()=>[...document.querySelectorAll("#collection-category-items .collection-scene-item")].map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.vehicle,x:r.left+r.width/2,y:r.top+r.height*.6};}));
    let at=await items();
    await page.mouse.move(at[0].x,at[0].y);await page.mouse.down();await page.waitForTimeout(550);
    await page.mouse.move(at[2].x,at[2].y,{steps:5});await page.mouse.up();await page.waitForTimeout(400);
    assert.deepEqual((await items()).slice(0,3).map(i=>i.id),[at[2].id,at[1].id,at[0].id]);
    await page.mouse.click(at[1].x,at[1].y);
    await page.locator(".mq-character-info").waitFor();
    await page.locator(".mq-info-close").click();
    await page.locator(".mq-character-info").waitFor({state:"detached"});
    await page.mouse.dblclick(at[1].x,at[1].y);
    await page.locator("#collection-detail-screen.active").waitFor();
    await tab("robot");await page.waitForTimeout(800);
    assert.equal(await guide.count(),0,"only once");

    await open(6);await tab("vehicle");await page.waitForTimeout(800);
    assert.equal(await guide.count(),0,"not within 7 days");
    await open(7);await tab("robot");
    await guide.waitFor({timeout:10000});
  }},
  // MQ-35/36: buddy and beast lists, one background per page, only as many pages as are filled.
  {id:"collection-companions", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.locator('.category-button[data-category="beast"]').count()){
      await snap("before-companions","unavailable");
      return;
    }
    const nav=".collection-screen-nav:not(.collection-categories-detail) ";
    const open=async(buddies,beasts)=>{
      await page.evaluate(([buddies,beasts])=>{
        const store=window.MQProfileStorage.createProfileStorage(localStorage);
        store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,
          ...(i<buddies?{egg:true,hatched:true,energy:200,fusionEnergy:i<beasts?300:10}:{energy:0})})));
        store.setTopCollectionLastUsedJst(null);
      },[buddies,beasts]);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator("#start-screen.active").waitFor();
      await page.locator("#top-collection-button").click();
      await page.locator("#collection-screen.active").waitFor({timeout:45000});
      await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    };
    const settled=async()=>{
      await page.locator("#collection-category-items:not(.is-art-loading)").waitFor();
      await page.waitForFunction(()=>!document.querySelector(".is-page-sliding"));
    };
    const read=()=>page.evaluate(()=>({
      pages:document.querySelectorAll("#collection-page-indicator button").length,
      background:document.querySelector("#collection-category-items").style.backgroundImage.match(/1[12]_\w+?_\d\d_[a-z]+/)[0],
      ids:[...document.querySelectorAll("#collection-category-items .collection-scene-item")].map(e=>Number(e.dataset.vehicle)),
      at:[...document.querySelectorAll("#collection-category-items .collection-scene-item")].map(e=>e.style.getPropertyValue("--item-x")+e.style.getPropertyValue("--item-y"))
    }));
    const category=async name=>{await page.locator(nav+'[data-category="'+name+'"]').click();await settled();};

    await open(0,0);
    assert.equal(await page.locator(nav+'[data-category="buddy"]').isVisible(),false);
    assert.equal(await page.locator(nav+'[data-category="beast"]').isVisible(),false);
    await open(8,1);
    await category("buddy");
    let now=await read();
    assert.deepEqual([now.pages,now.background,now.ids.length],[0,"11_buddy_01_meadow",8]);
    await snap("buddy-8");
    await category("beast");
    now=await read();
    assert.deepEqual([now.pages,now.background,now.ids.length],[0,"12_beast_01_canyon",1]);
    await snap("beast-1");
    await open(11,5);
    await category("beast");
    assert.equal((await read()).pages,2);
    await page.locator("#collection-series-next").click();await settled();
    now=await read();
    assert.deepEqual([now.background,now.ids.length],["12_beast_02_jungle",1]);

    await open(23,23);
    for(const [name,backgrounds] of [["buddy",["11_buddy_01_meadow","11_buddy_02_forest"]],["beast",["12_beast_01_canyon","12_beast_02_jungle","12_beast_03_ocean","12_beast_04_snow","12_beast_05_sky"]]]){
      await category(name);
      const pages=[],seen=[];
      for(const [index,background] of backgrounds.entries()){
        now=await read();
        assert.deepEqual([now.pages,now.background],[backgrounds.length,background]);
        pages.push(now);
        seen.push(...now.ids);
        await snap(name+"-page-"+(index+1));
        await page.locator("#collection-series-next").click();await settled();
      }
      // Slots never move between backgrounds. Only the flying beasts, the orca and the giraffe leave them, upward. The crocodile (22) is smaller.
      // The kangaroo (21) is moved right and back, so that its feet and not its tail stand on the middle.
      const posed=name==="beast"?[7,16,18,19,20]:[],slots=[];
      for(const {ids,at} of pages)ids.forEach((id,i)=>{if(!posed.includes(id)&&!(name==="beast"&&[21,22].includes(id)))assert.equal(at[i],slots[i]??=at[i],"slots never move between backgrounds");});
      for(const {ids,at} of pages)ids.forEach((id,i)=>{
        const kangaroo=name==="beast"&&id===21;
        if(!posed.includes(id)&&!kangaroo)return;
        const [[x,y],[baseX,baseY]]=[at[i],slots[i]].map(value=>value.match(/[\d.]+/g).map(Number));
        if(kangaroo){assert.ok(x>baseX+40&&x<baseX+90&&y<baseY&&y>baseY-40,"the kangaroo stands on the middle");return;}
        assert.equal(x,baseX);assert.ok(y<baseY-20,"vehicle "+id+" stands higher");
      });
      assert.equal(new Set(seen).size,20);
    }
    // Back on beast page 1: the centre of every beast opens that beast, front and rear alike.
    const ids=(await read()).ids;
    const centre=id=>page.evaluate(id=>{const r=document.querySelector('#collection-category-items .collection-scene-item[data-vehicle="'+id+'"]').getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height*.6};},id);
    for(const id of ids){
      const p=await centre(id);
      assert.equal(await page.evaluate(p=>Number(document.elementFromPoint(p.x,p.y).dataset.vehicle),p),id);
    }
    const from=await centre(ids[0]),to=await centre(ids[3]);
    await page.mouse.move(from.x,from.y);await page.mouse.down();await page.waitForTimeout(500);
    await page.mouse.move(to.x,to.y,{steps:5});await page.mouse.up();await settled();
    assert.deepEqual((await read()).ids,[ids[3],ids[1],ids[2],ids[0]]);
    const tap=await centre(ids[2]);
    await page.waitForTimeout(100);
    await page.mouse.click(tap.x,tap.y);
    await page.locator("dialog.mq-info-dialog[open], dialog[open]").first().waitFor({timeout:5000});
    await page.waitForTimeout(700);
    await snap("beast-sheet");
  }},
  // MQ-31: the octagon switch shows either the beast or the super robot with its buddy.
  {id:"collection-detail-mode", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.locator("#detail-mode-switch").count()){await snap("before-mode","unavailable");return;}
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:true,hatched:true,energy:200,fusionEnergy:i===2?120:300})));
      store.setTopCollectionLastUsedJst(null);
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    const shows=(art,companion,mode)=>page.waitForFunction(([art,companion,mode])=>{
      const image=document.getElementById("detail-super-art");
      return image.src.includes(art)&&image.complete&&document.getElementById("detail-evolution-layout").style.visibility!=="hidden"
        &&Boolean(document.querySelector("#collection-detail-screen .detail-egg"))===companion
        &&document.querySelector('[data-detail-mode][aria-pressed="true"]').dataset.detailMode===mode;
    },[art,companion,mode]);
    const choose=mode=>page.locator('[data-detail-mode="'+mode+'"]').click();
    const sheet=async(selector,title)=>{
      await page.waitForTimeout(400);
      await page.locator(selector).dispatchEvent("click");
      await page.locator(".mq-character-info").waitFor();
      assert.match(await page.locator(".mq-info-title").textContent(),title);
      await page.locator(".mq-info-close").click();
      await page.locator(".mq-character-info").waitFor({state:"detached"});
      assert.equal(await page.locator("#detail-picture").evaluate(node=>node.scrollLeft),0);
    };
    // MQ-37: exactly the fused vehicles wear the small beast medal, clear of the name band.
    assert.equal(await page.locator("#collection-grid .card-mode-medals > i").count(),19);
    assert.equal(await page.locator('#collection-grid [data-vehicle="2"] .card-mode-medals').count(),0);
    await snap("garage-medals");
    await page.locator('#collection-grid [data-vehicle="1"]').click();
    await shows("02_lion_beast_mode",false,"beast");
    await snap("fire-beast");
    await sheet("#detail-super-art",/ビースト/);
    await choose("super-robot");
    await shows("02_fire_engine_super_robot_equipped",true,"super-robot");
    await snap("fire-super-robot");
    await sheet("#detail-super-art",/スーパーロボット/);
    await sheet("#collection-detail-screen .detail-egg",/バディ/);
    // The last of several quick taps wins.
    await choose("beast");await choose("super-robot");await choose("beast");
    await shows("02_lion_beast_mode",false,"beast");
    // A vehicle that has not fused yet has nothing to switch.
    await choose("super-robot");await page.locator("#detail-next").click();
    await shows("03_ambulance_super_robot_equipped",true,"super-robot");
    assert.equal(await page.locator("#detail-mode-switch").isVisible(),false);
    await page.locator("#detail-prev").click();
    await shows("02_fire_engine_super_robot_equipped",true,"super-robot");
    assert.equal(await page.locator("#detail-mode-switch").isVisible(),true);
  }},
  // MQ-30: the earned forms move in evolution order; silhouettes and grey vehicles stay still.
  {id:"vehicle-detail-motion", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      const base={discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:true,hatched:true,energy:200,fusionEnergy:120};
      store.setRewardProgress(Array.from({length:23},(_,i)=>i===2?{discovered:true,friendship:5,friendly:true,stage:3,energy:10}
        :i===3?{discovered:true,friendship:5,friendly:true,stage:2,energy:10}
        :i===4?{discovered:true,friendship:2,friendly:false,stage:1,energy:0}
        :i===5?{...base,fusionEnergy:300}:i===6?{...base,hatched:false,energy:300}:base));
      store.setTopCollectionLastUsedJst(null);
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    const moving=async()=>{
      await page.locator("#collection-detail-screen .detail-evolution-layout.is-animated:not([data-form-switch])").waitFor();
      return page.evaluate(()=>[...new Set(document.getAnimations()
        // Older Chromium keeps listing an animation once paused by script, even after its style is gone.
        .filter(a=>a.animationName===getComputedStyle(a.effect.target,a.effect.pseudoElement).animationName)
        .map(a=>a.animationName).filter(name=>/^mq-(detail|egg|buddy|beast|super)-/.test(name||"")))].sort());
    };
    const vehicle="mq-detail-vehicle-sway",robot=["mq-detail-robot-dust","mq-detail-robot-jump"],top=["mq-super-summon-beam","mq-super-summon-charge"],beast=["mq-beast-flash","mq-beast-power","mq-beast-rays"],companion="mq-buddy-hop";
    // Hold the relay at one moment for a still, then let it run again.
    const at=async(time,name)=>{
      await page.evaluate(time=>document.getAnimations().filter(a=>/^mq-(detail|egg|buddy|beast|super)-/.test(a.animationName||"")).forEach(a=>{a.pause();a.currentTime=time;}),time);
      await snap(name);
      await page.evaluate(()=>document.getAnimations().filter(a=>/^mq-(detail|egg|buddy|beast|super)-/.test(a.animationName||"")).forEach(a=>a.play()));
    };
    const next=async src=>{
      await page.locator("#detail-next").click();
      await page.waitForFunction(src=>document.getElementById("detail-vehicle-art").src.includes(src)&&document.querySelector("#detail-evolution-layout.is-animated")?.style.visibility==="",src);
    };
    await page.locator('#collection-grid [data-vehicle="1"]').click();
    assert.deepEqual(await moving(),[companion,...robot,...top,vehicle].sort());
    await page.waitForTimeout(7000);
    await at(710,"vehicle");await at(2300,"robot-jump");await at(2690,"robot-dust");await at(3700,"super-robot");await at(6000,"buddy");
    await next("/03_");
    assert.deepEqual(await moving(),[...robot,vehicle].sort());
    await at(2690,"two-up-dust");
    await next("/04_");
    assert.deepEqual(await moving(),[vehicle]);
    await next("/05_");
    assert.deepEqual(await moving(),[]);
    await snap("grey-vehicle");
    await next("/06_");
    assert.deepEqual(await moving(),[...robot,...beast,vehicle].sort());
    await at(3550,"beast-rays");await at(4060,"beast");
    // Switching the form splits the beast into robot and buddy, then merges them again.
    await page.evaluate(()=>{const layout=document.getElementById("detail-evolution-layout");window.formSteps=[];new MutationObserver(()=>window.formSteps.push(layout.dataset.formSwitch||"done")).observe(layout,{attributes:true,attributeFilter:["data-form-switch"]});});
    const change=async mode=>{
      await page.evaluate(()=>{window.formSteps.length=0;});
      await page.locator('[data-detail-mode="'+mode+'"]').click();
      await page.waitForFunction(()=>window.formSteps.includes("done"));
      assert.deepEqual(await page.evaluate(()=>window.formSteps),[mode+"-out",mode+"-in","done"]);
    };
    await change("super-robot");
    assert.deepEqual(await moving(),[companion,...robot,...top,vehicle].sort());
    await change("beast");
    assert.deepEqual(await moving(),[...robot,...beast,vehicle].sort());
    await change("super-robot");
    // Leaving in the middle of a change must not carry the effect to the next vehicle.
    await page.locator('[data-detail-mode="beast"]').click();
    await next("/07_");
    assert.deepEqual(await moving(),["mq-egg-wobble",...robot,...top,vehicle].sort());
    assert.equal(await page.locator("#detail-evolution-layout").getAttribute("data-form-switch"),null);
    await at(5100,"egg");
    // The buddy and beast lists use the same motions.
    for(const [name,motions,time] of [["buddy",[companion],1600],["beast",beast,1350]]){
      await page.locator("#detail-back").click();
      await page.locator("#collection-screen.active").waitFor();
      await page.locator('.collection-screen-nav:not(.collection-categories-detail) [data-category="'+name+'"]').click();
      await page.locator("#collection-category-items:not(.is-art-loading) .collection-scene-item-"+name).first().waitFor();
      assert.deepEqual([...new Set(await page.evaluate(()=>document.getAnimations().filter(a=>a.effect.target.closest(".collection-scene-item")).map(a=>a.animationName)))].sort(),motions);
      await at(time,name+"-list");
      if(name==="buddy"){await page.locator('.collection-screen-nav:not(.collection-categories-detail) [data-category="summary"]').click();await page.locator('#collection-grid [data-vehicle="6"]').click();await page.locator("#collection-detail-screen.active").waitFor();}
    }
  }},
  // MQ-14: every equipped super robot, weapons included, stays inside the vehicle detail picture.
  {id:"super-robot-detail", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,energy:0,masterMedal:false})));
      store.setTopCollectionLastUsedJst(null);
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    await page.locator('#collection-grid [data-vehicle="0"]').click();
    for(let shown=0;shown<20;shown++){
      const box=await page.waitForFunction(seen=>{
        const image=document.getElementById("detail-super-art"),match=image.src.match(/\/(\d\d)_\w+_super_robot_equipped\.webp/);
        if(!match||seen===image.src||!image.complete||!image.naturalWidth||document.getElementById("detail-evolution-layout").style.visibility==="hidden")return null;
        const canvas=document.createElement("canvas");canvas.width=canvas.height=256;
        const context=canvas.getContext("2d");context.drawImage(image,0,0,256,256);
        const data=context.getImageData(0,0,256,256).data;let left=256,top=256,right=0,bottom=0;
        for(let i=3;i<data.length;i+=4)if(data[i]>16){const n=(i-3)/4,x=n%256,y=n>>8;left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);}
        // The square art is letterboxed at the bottom centre of its scaled box.
        // The light pillar of MQ-30 swells the robot for a moment; measure it at rest.
        for(const motion of image.getAnimations())motion.cancel();
        const r=image.getBoundingClientRect(),side=Math.min(r.width,r.height),x=r.left+(r.width-side)/2,y=r.bottom-side,p=document.getElementById("detail-picture").getBoundingClientRect(),u=p.width/1400;
        const edges=[(x+left/256*side-p.left)/u,(y+top/256*side-p.top)/u,(p.right-x-right/256*side)/u,(p.bottom-y-bottom/256*side)/u].map(Math.round);
        return {src:image.src,id:match[1],edges};
      },page.lastRobot||null).then(handle=>handle.jsonValue());
      page.lastRobot=box.src;
      assert.ok(box.edges.every(edge=>edge>=0),"robot "+box.id+" is cut off: "+box.edges);
      if(["01","05"].includes(box.id))await snap("robot-"+box.id);
      await page.locator("#detail-next").click();
    }
  }},
  // MQ-118: one red exit and one navy return arrow at fixed points on every collection screen.
  // MQ-142：前の姿から新しい姿に変わる、レベルアップ画面。
  {id:"level-up", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    const celebrate=async(from,points,girl)=>{
      await page.evaluate(([from,points,girl])=>{
        const store=window.MQProfileStorage.createProfileStorage(localStorage),id=store.getActiveProfileId();
        store.awardEnergyCapsulesThroughLevel(from);
        const key=store.keys.profiles,registry=JSON.parse(localStorage.getItem(key)),profile=registry.profiles.find(p=>p.profileId===id);
        Object.assign(profile,{levelAcknowledged:from,pointLedger:{schemaVersion:1,total:points,initialPoints:points,observedProgress:[],nextSequence:1,recentEvents:[]}});
        localStorage.setItem(key,JSON.stringify(registry));
        window.MQPlayerAvatar.rememberGenders(localStorage,{[id]:girl?"girl":"boy"});
      },[from,points,girl]);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator("#level-up-overlay").waitFor({timeout:45000});
    };
    const acknowledged=()=>page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getLevelAcknowledged());
    const close=page.locator("#level-up-close");
    // 押せるようになった後は、すべての要素が画面の中にあり、ボタンは何にもおおわれない。
    const settled=async(name)=>{
      await page.waitForFunction(()=>["level-up-old-avatar","level-up-new-avatar"].every(id=>{const e=document.getElementById(id);return !e.hidden&&e.complete&&e.naturalWidth;}));
      await page.waitForFunction(()=>document.getElementById("level-up-overlay").getAnimations({subtree:true}).every(a=>a.effect.getTiming().iterations===Infinity||a.playState==="finished"));
      const state=await page.evaluate(()=>{
        const outside=["level-up-heading","level-up-old-avatar","level-up-from","level-up-old-title","level-up-new-avatar","level-up-to","level-up-new-title","level-up-capsule-award","level-up-close"].filter(id=>{const e=document.getElementById(id);if(!e.offsetWidth)return false;const range=document.createRange();range.selectNodeContents(e);const r=/title$/.test(id)?range.getBoundingClientRect():e.getBoundingClientRect();return r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight;});
        const button=document.getElementById("level-up-close").getBoundingClientRect();
        return {outside,hit:document.elementFromPoint(button.left+button.width/2,button.top+button.height/2)?.id,focus:document.activeElement.id};
      });
      assert.deepEqual(state,{outside:[],hit:"level-up-close",focus:"level-up-close"},name);
      await snap(name);
    };
    const text=ids=>page.evaluate(ids=>ids.map(id=>document.getElementById(id).textContent),ids);

    await celebrate(14,20850,false);
    if(!await page.locator("#level-up-new-avatar").count()){
      await snap("before-level-up","unavailable");
      return;
    }
    await settled("level-15");
    assert.deepEqual(await text(["level-up-from","level-up-to","level-up-capsule-award"]),["Level 14","15","エネルギーカプセル\nゲット！"]);
    // 画面の形が変わっても、ほかのムービーと同じ4:3のまま真ん中に出す。横長の窓でも、伸びない。
    const window0=page.viewportSize();
    // 縦の窓は、今の形のまま確かめる。横から縦に変えると、アプリはiPadの誤った縦の知らせとみなして、横の形を保つため。
    for(const size of window0.width<window0.height?[window0]:[{width:1900,height:800},window0]){
      await page.setViewportSize(size);
      assert.deepEqual(await page.locator(".level-up-frame").evaluate(movieShape),{fills:true,centred:true,ratio:1.333});
    }
    // カプセルと「エネルギーカプセル ゲット！」は、エンブレムよりはっきり右に置く（MQ-184）。文字は、いちばん長い称号（右端1010）より右で、画面に収まる。
    const column=await page.evaluate(()=>{
      const k=1400/document.querySelector(".level-up-stage").getBoundingClientRect().width,left=document.querySelector(".level-up-stage").getBoundingClientRect().left,award=document.getElementById("level-up-capsule-award"),range=document.createRange();range.selectNodeContents(award);
      const lines=[...range.getClientRects()].filter(r=>r.width>2),middle=r=>(r.left+r.right)/2*k,emblem=middle(document.querySelector(".level-up-number").getBoundingClientRect());
      const crosses=id=>{const e=document.getElementById(id);let r=e.getBoundingClientRect();if(id!=="level-up-close"){range.selectNodeContents(e);r=range.getBoundingClientRect();}return lines.some(l=>l.left<r.right&&l.right>r.left&&l.top<r.bottom&&l.bottom>r.top);};
      return {shift:middle(award.getBoundingClientRect())-emblem>=120,off:lines.map(r=>Math.round(middle(r)-middle(award.getBoundingClientRect()))).filter(gap=>Math.abs(gap)>1),clear:lines.every(r=>(r.left-left)*k>=1020&&(r.right-left)*k<=1390),crosses:["level-up-new-title","level-up-close"].filter(crosses)};
    });
    assert.deepEqual(column,{shift:true,off:[],clear:true,crosses:[]});
    assert.match(await page.locator("#level-up-old-avatar").getAttribute("src"),/Minato-Lv14-front/);
    assert.match(await page.locator("#level-up-new-avatar").getAttribute("src"),/Minato-Lv15-front/);
    // 50の称号がすべて、前の姿の側と新しい姿の側に収まり、重ならない。使う字が、入れた書体に全部ある。
    const titles=await page.evaluate(async()=>{
      const stage=document.querySelector(".level-up-stage").getBoundingClientRect(),k=1400/stage.width,wrong=[],letters=new Set();
      const old=document.getElementById("level-up-old-title"),now=document.getElementById("level-up-new-title"),before=[old.innerHTML,now.innerHTML];
      const range=document.createRange(),width=e=>{range.selectNodeContents(e);const r=range.getBoundingClientRect();return [(r.left-stage.left)*k,(r.right-stage.left)*k];};
      for(let level=1;level<=50;level++){
        [old,now].forEach(e=>window.MQLevelUpCelebration.showTitle(e,window.MiqueLevelSystem.titleHtml(level)));
        [...now.textContent].forEach(letter=>letters.add(letter));
        const [a,b]=width(old),[c,d]=width(now);
        if(a<10||b>c||b>330||c<335||d>1010)wrong.push([level,a,b,c,d]);
      }
      [old,now].forEach((e,i)=>window.MQLevelUpCelebration.showTitle(e,before[i]));
      [...document.getElementById("level-up-capsule-award").textContent+document.getElementById("level-up-close").textContent+"0123456789"].forEach(letter=>letters.add(letter));
      const g=document.createElement("canvas").getContext("2d"),draw=(letter,font)=>{g.canvas.width=g.canvas.height=60;g.font=font;g.fillText(letter,10,45);return g.canvas.toDataURL();};
      const missing=[...letters].filter(letter=>letter.trim()&&draw(letter,'900 28px "Mique Level Up Text",serif')===draw(letter,"900 28px serif"));
      return {wrong,missing};
    });
    assert.deepEqual(titles,{wrong:[],missing:[]});
    assert.equal(await acknowledged(),14,"押すまでは、お祝いしたレベルを記録しない");
    await close.click();
    assert.equal(await page.locator("#level-up-overlay").isVisible(),false);
    assert.equal(await acknowledged(),15);

    await celebrate(45,85300,true);await settled("level-48");
    assert.deepEqual(await text(["level-up-from","level-up-to","level-up-capsule-award"]),["Level 45","48","エネルギーカプセル\n3こ ゲット！"]);
    assert.match(await page.locator("#level-up-new-avatar").getAttribute("src"),/Sumire-Lv48-front/);
    await close.click();
    // 動きを減らす設定では、最後の形をすぐに見せる。
    await page.emulateMedia({reducedMotion:"reduce"});
    await celebrate(1,120,false);await settled("level-2-reduced");
    assert.equal(await page.evaluate(()=>document.getElementById("level-up-overlay").getAnimations({subtree:true}).length),0);
    await close.click();
    assert.equal(await acknowledged(),2);
    await page.emulateMedia({reducedMotion:"no-preference"});
  }},
  // MQ-170：レベル5からのカプセルのパワーアップ。お知らせの2ページと、「アイテム」の説明、使った時の量。
  // MQ-62: のりものの入れ替え。お知らせが1回だけ出て、3ページとも収まり、育てた記録が変わらず、新しい車種の一覧と詳細が崩れないこと。
  {id:"vehicle-renewal", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.evaluate(()=>window.MQVehicleMaster.vehicles.length>20)){await snap("before-renewal","unavailable");return;}
    const saved=()=>page.evaluate(()=>{const p=window.MQProfileStorage.createProfileStorage(localStorage).getActiveProfile();return {told:Boolean(p.progress.vehicleNewsShownJst),progress:JSON.stringify(p.progress.rewardProgressPhase1)};});
    const reload=async()=>{await page.reload({waitUntil:"domcontentloaded"});await page.locator("#startup-loader").waitFor({state:"hidden",timeout:45000});};
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      // 新しい3車種（21〜23）は装備付き、お休みの3車種をふくむほかは、バディまで育っている
      store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,...(i<20?{masterMedal:true,egg:true,hatched:true,energy:200,fusionEnergy:300}:{masterMedal:false,energy:20})})));
      store.setTopCollectionLastUsedJst(null);
      store.setVehicleNewsShownJst(null);
    });
    await reload();
    const before=await saved();
    assert.equal(before.told,false);
    await page.locator("#start-button").click();
    const news=page.locator("dialog.capsule-news[open]");
    for(const name of ["new","colors","resting"]){
      await news.locator(".vehicle-news").waitFor({timeout:20000});
      await page.evaluate(()=>document.getAnimations().forEach(a=>{if(a.effect.target?.closest(".capsule-news"))a.finish();}));
      await page.waitForFunction(()=>[...document.querySelectorAll(".vehicle-news img")].every(i=>i.complete&&i.naturalWidth));
      assert.deepEqual(await page.evaluate(()=>{
        const card=document.querySelector("dialog.capsule-news"),box=card.getBoundingClientRect(),wrong=[];
        if(box.left<0||box.top<0||box.right>innerWidth||box.bottom>innerHeight||card.scrollHeight>card.clientHeight+1||card.scrollWidth>card.clientWidth+1)wrong.push("card");
        for(const e of card.querySelectorAll("h2,figure,figcaption,p,button")){const r=e.getBoundingClientRect();if(r.left<box.left||r.right>box.right||r.top<box.top||r.bottom>box.bottom)wrong.push(e.tagName+e.textContent);}
        return wrong;
      }),[],name+"：はみ出している");
      await snap("news-"+name);
      await news.locator("button").click();
    }
    await news.waitFor({state:"detached"});
    assert.deepEqual(await saved(),{told:true,progress:before.progress},"お知らせで、育てた記録が変わった");
    await reload();
    await page.locator("#start-button").click();
    await page.locator("#mode-select-screen.active").waitFor();
    await page.waitForTimeout(500);
    assert.equal(await news.count(),0,"お知らせが2回出た");
    await reload();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    await page.locator("#collection-grid:not(.is-art-loading)").waitFor({timeout:30000});
    const cards=await page.locator("#collection-grid .collection-card").evaluateAll(all=>all.map(e=>Number(e.dataset.vehicle)+1));
    assert.deepEqual(cards,[1,2,3,6,4,21,14,7,22,5,9,23,10,8,11,16,17,18,19,20],"ガレージの並び順");
    await snap("garage");
    const nav=".collection-screen-nav:not(.collection-categories-detail) ";
    await page.locator(nav+'[data-category="super-robot"]').click();
    await page.locator("#collection-category-items:not(.is-art-loading) .collection-scene-item").first().waitFor();
    // 左右を返す場所では、タクシーの文字が裏返らない絵を使う
    assert.ok(await page.locator('#collection-category-items [data-vehicle="21"] img').evaluateAll(all=>all.every(e=>e.src.includes("_flip_")===e.classList.contains("is-flipped"))),"タクシーの文字が裏返る");
    await snap("super-robots");
    await page.locator(nav+'[data-category="summary"]').click();
    for(const [id,name] of [[20,"police-motorcycle"],[21,"taxi"],[22,"excavator"]]){
      await page.locator("#collection-grid .collection-card[data-vehicle='"+id+"']").click();
      await page.locator("#collection-detail-screen.active").waitFor();
      await page.waitForTimeout(600);
      await snap("detail-"+name);
      if(id<22){await page.locator('.collection-categories-detail [data-category="summary"]').click();await page.locator("#collection-grid .collection-card").first().waitFor();}
    }
  }},
  {id:"energy-capsule", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.evaluate(()=>Boolean(window.MQEnergyCapsule))){await snap("before-capsule","unavailable");return;}
    // level のプレイヤーで開き直す。acknowledged … お祝いが済んでいるレベル。told … お知らせを見たことがある
    const open=async(level,{acknowledged=level,told=false}={})=>{
      await page.evaluate(([level,acknowledged,told])=>{
        const store=window.MQProfileStorage.createProfileStorage(localStorage),key=store.keys.profiles;
        store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:false,hatched:false,energy:10+i})).map((p,i)=>({0:{...p,stage:2,masterMedal:false,energy:3},1:{...p,stage:4,masterMedal:false,energy:70},3:{...p,stage:5,masterMedal:false,energy:60},4:{...p,friendly:false,friendship:2,stage:2,masterMedal:false,energy:0},5:{...p,egg:true,hatched:true,energy:200,fusionEnergy:285}}[i]||p)));
        store.setTopCollectionLastUsedJst(null);
        const registry=JSON.parse(localStorage.getItem(key)),profile=registry.profiles.find(p=>p.profileId===store.getActiveProfileId()),total=window.MiqueLevelSystem.requiredPoints(level);
        Object.assign(profile,{levelAcknowledged:acknowledged,energyCapsuleAwardedLevel:acknowledged,energyCapsuleCount:10,pointLedger:{schemaVersion:1,total,initialPoints:total,observedProgress:[],nextSequence:1,recentEvents:[]}});
        profile.progress.capsulePowerUpShownJst=told?"2026-12-31":null;
        localStorage.setItem(key,JSON.stringify(registry));
      },[level,acknowledged,told]);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator("#startup-loader").waitFor({state:"hidden",timeout:45000});
    };
    const saved=()=>page.evaluate(()=>{const p=window.MQProfileStorage.createProfileStorage(localStorage).getActiveProfile();return {told:Boolean(p.progress.capsulePowerUpShownJst),count:p.energyCapsuleCount,energy:p.progress.rewardProgressPhase1[2].energy};});
    const news=page.locator("dialog.capsule-news[open]");
    // レベル5の時だけ実際の時間で見る。ほかの子の時は、同じ動きを終わりまで進める。
    const still=async level=>{if(level>5)await page.evaluate(()=>document.getAnimations().forEach(a=>{if(a.effect.target?.closest(".capsule-news"))a.finish();}));await page.waitForFunction(()=>document.getAnimations().every(a=>!a.effect.target?.closest(".capsule-news")||a.playState==="finished"));};
    // はみ出し、重なり、おおわれたボタンがないこと。
    const fits=(root,parts)=>page.evaluate(([root,parts])=>{
      const card=document.querySelector(root),box=card.getBoundingClientRect(),wrong=[];
      if(box.left<0||box.top<0||box.right>innerWidth||box.bottom>innerHeight||card.scrollHeight>card.clientHeight+1||card.scrollWidth>card.clientWidth+1)wrong.push("card");
      let last=-Infinity;
      for(const e of card.querySelectorAll(parts)){
        if(!e.offsetWidth)continue;
        const range=document.createRange();range.selectNodeContents(e);const r=range.getBoundingClientRect();
        if(r.left<box.left||r.right>box.right||r.top<last-2)wrong.push(e.textContent);
        last=r.bottom;
      }
      for(const b of card.querySelectorAll("button")){const r=b.getBoundingClientRect();if(!b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))||r.bottom>box.bottom)wrong.push("button");}
      return wrong;
    },[root,parts]);
    const readNews=async(level,amount,bars)=>{
      await news.waitFor();
      // 枠は、窓の形によらず4:3の画面の91%。順番に出て、ボタンは最後。
      const frame=await news.evaluate(e=>({share:Math.round(e.getBoundingClientRect().width/Math.min(innerWidth,innerHeight*4/3)*100),button:getComputedStyle(e.querySelector("button")).visibility}));
      assert.deepEqual(frame,{share:91,button:"hidden"});
      await still(level);
      assert.deepEqual(await news.locator("strong").allTextContents(),["+20","+"+amount]);
      assert.deepEqual(await fits(".capsule-news","h2,.capsule-news-panel>p,button"),[]);
      await snap("news-level-"+level+"-page-1");
      await news.getByRole("button",{name:"つぎへ"}).click();await still(level);
      assert.deepEqual(await news.locator("small").allTextContents(),bars);
      // 「いまの きみ」は、今のレベルの棒のすぐ上だけに付く。
      assert.deepEqual(await news.locator(".capsule-news-chart div").evaluateAll(all=>all.filter(e=>e.querySelector("span")).map(e=>e.textContent)),["いまの きみ+"+amount+"レベル "+level]);
      assert.ok(await news.locator(".capsule-news-panel").evaluate(e=>e.querySelector("span").getBoundingClientRect().top>=e.getBoundingClientRect().top+4),"いまの きみ が切れる");
      assert.deepEqual(await fits(".capsule-news","h2,.capsule-news-panel>p,button"),[]);
      await snap("news-level-"+level+"-page-2");
      const before=await saved();
      assert.equal(before.told,false,"最後まで見るまでは、見たことにしない");
      await news.getByRole("button",{name:"わかった！"}).click();
      // お知らせの前からレベル6以上の子には、カプセルを1こだけプレゼントする。
      if(level>5){
        await news.getByRole("button",{name:"やった！"}).waitFor();await still(level);
        assert.deepEqual(await fits(".capsule-news","h2,.capsule-news-panel>p,button"),[]);
        await snap("news-level-"+level+"-gift");
        assert.deepEqual([(await saved()).told,(await saved()).count],[true,before.count+1]);
        await news.getByRole("button",{name:"やった！"}).click();
      }else assert.equal((await saved()).count,before.count);
      await news.waitFor({state:"detached"});
      assert.equal((await saved()).told,true);
    };
    // すでにレベル5をこえている子には、「はじめる」を押した後に出す。トップ画面では出さない。
    const begin=async()=>{await page.waitForTimeout(300);assert.equal(await news.count(),0,"トップ画面では出さない");await page.locator("#start-button").click();await page.locator("#mode-select-screen.active").waitFor();};
    const garage=async()=>{
      await page.locator("#top-collection-button").click();
      await page.locator("#collection-screen.active").waitFor({timeout:45000});
      await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
      await page.locator("#collection-grid:not(.is-art-loading)").waitFor({timeout:30000});
      await page.locator("#collection-item-button").click();
      await page.locator(".collection-item-capsule").evaluate(image=>image.decode());
    };
    // レベル5になった時は、レベルアップの画面のすぐ後に出る。
    await open(5,{acknowledged:4});
    await page.locator("#level-up-close").waitFor();
    assert.equal(await news.count(),0);
    await page.waitForFunction(()=>document.getElementById("level-up-overlay").getAnimations({subtree:true}).every(a=>a.effect.getTiming().iterations===Infinity||a.playState==="finished"));
    await page.locator("#level-up-close").click();
    await readNews(5,25,["レベル 5","レベル 6","レベル 7","レベル 10"]);
    // 自分のレベルの数字で出る。見た後は出ない。
    await open(50);await begin();
    await readNews(50,250,["レベル 47","レベル 48","レベル 49","レベル 50"]);
    await open(14);await begin();
    await readNews(14,70,["レベル 14","レベル 15","レベル 16","レベル 20"]);
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#startup-loader").waitFor({state:"hidden",timeout:45000});await page.waitForTimeout(300);
    await begin();await page.waitForTimeout(300);
    assert.equal(await news.count(),0,"同じ子には1回だけ");
    await page.locator("#mode-select-back").click();await page.locator("#start-screen.active").waitFor();
    await garage();
    // 個数は、カプセルの絵のすぐ右に大きく出す。
    assert.equal(await page.locator(".collection-item-stock strong").innerText(),"11こ");
    assert.ok(await page.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),art=r(".collection-item-stock img"),count=r(".collection-item-stock strong");return count.left>=art.right&&count.top>=art.top&&count.bottom<=art.bottom;}));
    assert.deepEqual(await fits("#collection-item-panel","h3,.collection-item-stock strong,p,button"),[]);
    await snap("item-level-14");
    await page.locator("#collection-item-use").click();
    assert.deepEqual(await fits("#collection-item-target-panel","h2,p"),[]);
    assert.equal(await page.locator("#collection-item-target-panel h2").evaluate(e=>Math.round(e.offsetHeight/parseFloat(getComputedStyle(e).fontSize))),1,"見出しは1行");
    await snap("item-level-14-choose");
    await page.locator("#collection-item-select-start").click();
    // 乗り物を選ぶ画面。「あと○」は仲よしの乗り物に出し、70で届くものだけ紫。下の箱に、たまる量を書く。
    const badge=index=>page.locator(`#collection-grid .collection-card[data-vehicle="${index}"] .card-bonus-remaining`);
    assert.deepEqual(await Promise.all([0,1,3,5].map(async i=>[await badge(i).textContent(),await badge(i).evaluate(e=>e.classList.contains("is-reachable"))])),[["あと27",true],["あと30",true],["あと140",false],["あと15",true]]);
    assert.equal(await badge(4).count(),0,"まだ仲よしでない乗り物には使えない");
    assert.equal(await badge(3).evaluate(e=>getComputedStyle(e).fontSize),"17px","タイムボーナス・クエスト達成ボーナスの選択と同じ大きさ");
    assert.equal(await page.locator("#collection-capsule-tray").innerText(),"エネルギーを 70 チャージ！");
    assert.ok(await page.evaluate(()=>{const box=e=>e.getBoundingClientRect(),tray=box(document.querySelector("#collection-capsule-tray")),clock=box([...document.querySelectorAll("#collection-screen .collection-time-panel")].find(e=>e.offsetWidth));
      return tray.bottom<=innerHeight&&tray.left>=0&&tray.right<=clock.left&&[...document.querySelectorAll("#collection-grid .collection-card")].every(card=>box(card).bottom<=tray.top);}),"箱がカードや時計に重なる");
    await snap("item-level-14-vehicles");
    const before=await saved();
    const effect=page.locator(".capsule-charge");
    await page.locator('#collection-grid .collection-card[data-vehicle="2"]').click();
    await effect.waitFor();
    const started=Date.now();
    assert.equal(await page.locator("#collection-grid .card-bonus-remaining").count(),0);
    // ほかのムービーと同じ4:3の画面で、カードと同じ乗り物が出て、数字がカプセルの量まで増える。
    assert.deepEqual(await effect.evaluate(movieShape),{fills:true,centred:true,ratio:1.333});
    assert.deepEqual(await effect.locator(".is-hero img").evaluateAll(all=>all.map(e=>e.src)),await page.locator('#collection-grid .collection-card[data-vehicle="2"] .card-vehicle').evaluateAll(all=>all.map(e=>e.src)));
    await page.waitForFunction(()=>document.querySelector(".capsule-charge b")?.textContent==="+70");
    assert.ok(await effect.evaluate(e=>[...e.querySelectorAll("p,.is-gauge")].every(part=>{const r=part.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight;})),"文字とゲージが画面からはみ出す");
    const after=await saved();
    assert.deepEqual([after.energy-before.energy,after.count-before.count],[70,-1]);
    await effect.waitFor({state:"detached"});
    assert.ok(Date.now()-started>4000,"動きは約5秒");
    // 終わったら、すぐにコレクションの画面。ためたカードが光り、知らせの箱は出さない。
    assert.ok(await page.locator('#collection-grid .collection-card[data-vehicle="2"]').evaluate(e=>e.classList.contains("is-capsule-charged")));
    assert.equal(await page.locator("#collection-item-toast").isVisible(),false);
    await snap("item-level-14-charged");
    // 進化する乗り物は、カプセルが入って光った後に、いつもの獲得の画面へ進む。
    await page.locator("#collection-item-button").click();await page.locator("#collection-item-use").click();await page.locator("#collection-item-select-start").click();
    await page.locator('#collection-grid .collection-card[data-vehicle="0"]').click();
    await effect.waitFor();
    // チャージの画面は、進化のムービーが上にかぶさるまで残る。途中でガレージを見せない。
    await page.evaluate(()=>{window.garageSeen=0;const look=()=>{if(document.querySelector("#acquisition-movie"))return;if(!document.querySelector(".capsule-charge"))window.garageSeen+=1;requestAnimationFrame(look);};look();});
    await page.locator("#acquisition-movie").waitFor({timeout:20000});
    assert.equal(await page.evaluate(()=>window.garageSeen),0,"チャージとムービーの間にガレージが見える");
    assert.equal(await effect.count(),0);
    await page.locator("#reward-screen.active").waitFor({timeout:15000});
    assert.equal((await saved()).count,9);
    // レベル4までは今までと同じ20。お知らせは出ない。
    await open(4);await begin();await page.waitForTimeout(300);
    assert.equal(await news.count(),0);
    await page.locator("#mode-select-back").click();await page.locator("#start-screen.active").waitFor();
    await garage();
    assert.deepEqual(await fits("#collection-item-panel","h3,.collection-item-stock strong,p,button"),[]);
    await snap("item-level-4");
    await open(50,{told:true});await garage();
    assert.deepEqual(await fits("#collection-item-panel","h3,.collection-item-stock strong,p,button"),[]);
    await snap("item-level-50");
  }},
  // MQ-142：コレクション上部のプレートとアバター、押すと開くプレイヤー詳細。
  {id:"collection-player", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.locator("#collection-player-plate").count()){
      await snap("before-player","unavailable");
      return;
    }
    const seed=(points,girl,name)=>page.evaluate(([points,girl,name])=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:true,hatched:i%2===0,energy:i%2===0?200:50,fusionEnergy:10})));
      store.setIncubator({unlocked:3,announced:3,targets:[0,1,2]});
      store.setTopCollectionLastUsedJst(null);
      const key=store.keys.profiles,registry=JSON.parse(localStorage.getItem(key)),profile=registry.profiles.find(p=>p.profileId===store.getActiveProfileId());
      Object.assign(profile,{displayName:name,levelAcknowledged:window.MiqueLevelSystem.levelAt(points),
        pointLedger:{schemaVersion:1,total:points,initialPoints:points,observedProgress:[],nextSequence:1,recentEvents:[]}});
      localStorage.setItem(key,JSON.stringify(registry));
      window.MQPlayerAvatar.rememberGenders(localStorage,{[profile.profileId]:girl?"girl":"boy"});
    },[points,girl,name]);
    const open=async()=>{
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator("#start-screen.active").waitFor();
      await page.locator("#top-collection-button").click();
      await page.locator("#collection-screen.active").waitFor({timeout:45000});
      await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
      await page.locator("#collection-player-avatar:not([hidden])").waitFor({timeout:15000});
    };
    const plate=page.locator("#collection-player-plate"),sheet=page.locator("#player-detail");
    const text=ids=>page.evaluate(ids=>ids.map(id=>document.getElementById(id).textContent),ids);
    // プレート、アバターと見出し、右上のボタンが重ならず、組が中央にあることを、1400×1050の座標で確かめる。
    const checkHeader=async()=>{
      const at=await page.evaluate(()=>{
        const stage=document.getElementById("collection-stage").getBoundingClientRect(),k=1400/stage.width;
        const box=element=>{const r=element.getBoundingClientRect();return {left:(r.left-stage.left)*k,right:(r.right-stage.left)*k,top:(r.top-stage.top)*k};};
        const avatar=box(document.getElementById("collection-player-avatar")),sides=window.MQCollectionPlayer.visibleSides(document.getElementById("collection-player-avatar"));
        const title=document.getElementById("collection-header-title"),slot=box(document.querySelector(".collection-player-rank")),rank=box(document.getElementById("collection-player-rank"));
        return {plate:box(document.getElementById("collection-player-plate")).right,left:avatar.left+(avatar.right-avatar.left)*sides.left,right:box(title).right,ruby:box(title.querySelector("rt")).top,
          button:Math.min(...["fusion-lab-button","incubator-room-button","collection-item-button","collection-exit"].map(id=>document.getElementById(id)).filter(e=>e.offsetWidth).map(e=>box(e).left)),rankInside:rank.left>=slot.left-1&&rank.right<=slot.right+1};
      });
      assert.ok(at.left-at.plate>=10&&at.button-at.right>=10&&Math.abs((at.left+at.right)/2-700)<=1&&at.ruby>=0&&at.rankInside,JSON.stringify(at));
    };
    const avatarsReady=()=>page.waitForFunction(()=>["player-detail-front","player-detail-back"].every(id=>{const image=document.getElementById(id);return !image.hidden&&image.complete&&image.naturalWidth;}));

    await seed(20850,false,"じょうたろう");await open();
    await checkHeader();await snap("header-lv15");
    await plate.click();await avatarsReady();
    assert.deepEqual(await text(["player-detail-level","player-detail-name","player-detail-points","player-detail-remaining","player-detail-next-level","player-detail-goal"]),["Level 15","じょうたろう","20,850","450","Level 16！","21,300"]);
    // 目標の数字は、ゲージの右端の下に置く。
    const goal=await page.evaluate(()=>{const range=document.createRange();range.selectNodeContents(document.getElementById("player-detail-goal"));const text=range.getBoundingClientRect(),gauge=document.getElementById("player-detail-gauge").getBoundingClientRect();return {right:(gauge.right-text.right)/gauge.width,below:text.top>=gauge.bottom-1,left:(text.left-gauge.left)/gauge.width};});
    assert.ok(goal.below&&goal.right>=0&&goal.right<.03&&goal.left>.6,JSON.stringify(goal));
    const fill=await page.locator("#player-detail-gauge").evaluate(e=>parseFloat(getComputedStyle(e,"::before").width)/(e.clientWidth-4));
    assert.ok(Math.abs(fill-.775)<.01,String(fill));
// 残り時間は触っても反応しない表示なので、重なりの順番で確かめる。
    assert.ok(await page.evaluate(()=>{const z=s=>Number(getComputedStyle(document.querySelector(s)).zIndex),clock=document.querySelector(".collection-stage > .collection-time-panel:not(.collection-capsule-time)");return clock.offsetWidth>0&&z(".collection-stage > .collection-time-panel:not(.collection-capsule-time)")>z("#player-detail");}),"残り時間が隠れている");
    await snap("detail-lv15");
    // 背後のカードと×は押せない。もどるを押しても、背後の画面は変わらない。
    const covered=await page.evaluate(()=>[...document.querySelectorAll("#collection-grid .collection-card,#collection-exit")].every(e=>{const r=e.getBoundingClientRect();return !e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));}));
    assert.equal(covered,true);
    await page.locator("#player-detail-back-button").click();
    await sheet.waitFor({state:"hidden"});
    assert.equal(await page.locator("#collection-exit-confirm").isVisible(),false);
    assert.ok(await page.locator("#collection-grid").isVisible());
    // 上部のアバターを押しても開く。足元の下の余白は、カードの邪魔をしない。
    await page.locator("#collection-player-avatar").click();
    await sheet.waitFor();
    await page.locator("#player-detail-back-button").click();
    await sheet.waitFor({state:"hidden"});
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll("#collection-grid .collection-card")].slice(0,5).every(e=>{const r=e.getBoundingClientRect();return [.1,.3,.5,.7,.9].every(x=>e.contains(document.elementFromPoint(r.left+r.width*x,r.top+3)));})),"アバターがカードにかぶっている");
    // 一覧とカプセルの乗り物選びでは、専用の見出しだけにする。
    await page.locator('.collection-screen-nav:not(.collection-categories-detail) [data-category="vehicle"]').click();
    assert.equal(await plate.isVisible(),false);
    await page.locator("#collection-back").click();
    await page.locator("#collection-item-button").click();
    await page.locator("#collection-item-use").click();
    await page.locator("#collection-item-select-start").click();
    assert.equal(await page.locator("#collection-header-title").textContent(),"どののりものにチャージする？");
    assert.equal(await plate.isVisible(),false);
    await page.locator("#collection-back").click();
    await page.locator("#collection-item-back").click();
    // 時間切れでは、詳細を閉じて、いつもの終わり方をする。
    // 進めるのは閲覧の60秒だけ。5分をこえると、操作がない時にトップへ戻る処理も動いてしまう。
    await plate.click();
    await page.evaluate(()=>{const now=Date.now.bind(Date);Date.now=()=>now()+61000;});
    await sheet.waitFor({state:"hidden"});
    await page.locator("#mode-select-screen.active").waitFor({timeout:15000});

    await seed(85300,false,"じょうたろう");await open();
    await checkHeader();await snap("header-lv48");
    await seed(89300,true,"ながいなまえのたしかめようのとてもながいおなまえ");await open();
    await checkHeader();await snap("header-long-name");
    await plate.click();await avatarsReady();
    assert.equal(await page.locator("#player-detail-next").isVisible(),false);
    assert.match(await page.locator("#player-detail-front").getAttribute("src"),/Sumire-Lv50-front/);
    await snap("detail-lv50");
  }},
  {id:"collection-nav-hit", async run({page,url,snap}) {
    // MQ-185：左右ボタンのタッチ範囲（横90・縦300）と、長押し中にページを送る端の帯（横160・上下全域）。
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:true,hatched:true,fused:true,beast:true,energy:300,fusionEnergy:300})));
      store.setTopCollectionLastUsedJst(null);
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    const stage=await page.locator("#collection-stage").boundingBox(),k=stage.width/1400;
    const at=(x,y)=>[stage.x+x*k,stage.y+y*k];
    const settled=()=>page.locator("#collection-category-scene:not(.is-page-sliding) #collection-category-items:not(.is-art-loading)").waitFor();
    const current=()=>page.locator("#collection-page-indicator .selected").getAttribute("data-collection-page").then(Number);
    const hit=(x,y)=>page.evaluate(([x,y])=>{const e=document.elementFromPoint(x,y);return e?.closest(".collection-nav-chevron")?.id||(e?.closest(".collection-super-hit,.collection-scene-item")?"item":"none");},at(x,y));
    for(const c of ["robot","super-robot","equipment","buddy","beast"]){
      await page.locator('.screen.active .category-button[data-category="'+c+'"]').click();
      await settled();
      for(const y of [380,525,670]){
        assert.equal(await hit(85,y),"collection-series-prev",c);assert.equal(await hit(1315,y),"collection-series-next",c);
        for(const x of [95,1305])assert.doesNotMatch(await hit(x,y),/series/,c);
      }
      for(const y of [370,680])for(const x of [45,1355])assert.doesNotMatch(await hit(x,y),/series/,c);
      await snap(c);
    }
    await page.locator('.screen.active .category-button[data-category="super-robot"]').click();
    await settled();
    for(const [x,y] of [[1130,450],[1290,450],[130,600]])assert.equal(await hit(x,y),"item","robot beside the button");
    await page.mouse.click(...at(1385,665));await page.waitForTimeout(500);await settled();
    assert.equal(await current(),1);
    await page.mouse.click(...at(15,385));await page.waitForTimeout(500);await settled();
    assert.equal(await current(),0);
    const before=await page.locator("#collection-category-items .collection-scene-item").evaluateAll(items=>items.map(e=>e.dataset.vehicle));
    // 長押しで動かす：帯のすぐ内側ではページが変わらず、帯の中ではボタンの上下の外でも変わる。
    await page.mouse.move(...at(870,560));await page.mouse.down();await page.waitForTimeout(550);
    await page.mouse.move(...at(1235,560));await page.waitForTimeout(900);
    assert.equal(await current(),0,"outside the edge band");
    await page.mouse.move(...at(1245,850));
    await page.locator(".collection-category-scene.is-drag-edge-right").waitFor();
    await snap("drag-edge");
    await page.locator('#collection-page-indicator .selected[data-collection-page="1"]').waitFor({timeout:4000});
    await page.mouse.move(...at(165,850));await page.waitForTimeout(2200);
    assert.equal(await current(),1,"outside the left edge band");
    await page.mouse.move(...at(155,100));
    await page.locator('#collection-page-indicator .selected[data-collection-page="0"]').waitFor({timeout:4000});await settled();
    // 右奥のロボットの真ん中に重ねて離すと、ページを送らずに入れ替わる。
    const order=()=>page.locator("#collection-category-items .collection-scene-item").evaluateAll(items=>items.map(e=>e.dataset.vehicle));
    await page.mouse.move(...at(1180,400));await page.waitForTimeout(100);await page.mouse.up();
    await page.waitForTimeout(300);await settled();
    const [,front,,rear]=before;
    assert.deepEqual(await order(),[before[0],rear,before[2],front]);
  }},
  {id:"collection-controls", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.locator("#collection-back").count()){
      await snap("before-controls","unavailable");
      return;
    }
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:true,hatched:i%2===0,energy:i%2===0?200:50,fusionEnergy:10})));
      store.setIncubator({unlocked:3,announced:3,targets:[0,1,2]});
      const key="warizan-robot:profiles-v1",registry=JSON.parse(localStorage.getItem(key));
      registry.profiles.find(p=>p.profileId===store.getActiveProfileId()).energyCapsuleCount=10;
      localStorage.setItem(key,JSON.stringify(registry));
      store.setTopCollectionLastUsedJst(null);
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    await page.locator("#collection-grid:not(.is-art-loading)").waitFor({timeout:30000});
    const confirm=page.locator("#collection-exit-confirm");
    // Read the top-most controls in canvas units, then prove x opens the confirmation and cancel keeps the screen.
    const check=async(name,exit,back)=>{
      const read=()=>page.evaluate(([exit,back])=>{
        const stage=document.querySelector(".screen.active .collection-stage, .screen.active .collection-detail-stage").getBoundingClientRect(),k=1400/stage.width;
        const box=s=>{
          const e=document.querySelector(s),r=e?.getBoundingClientRect();
          if(!r?.width)return null;
          return {right:Math.round((stage.right-r.right)*k),top:Math.round((r.top-stage.top)*k),w:Math.round(r.width*k),h:Math.round(r.height*k),
            hit:e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),bg:getComputedStyle(e).backgroundImage};
        };
        return {exit:box(exit),back:back?box(back):null};
      },[exit,back]);
      const now=await read();
      const at=(b,right)=>assert.deepEqual([b?.right,b?.top,b?.w,b?.h,b?.hit],[right,28,65,65,true],name+JSON.stringify(now));
      at(now.exit,28);assert.match(now.exit.bg,/206, 74, 59/,name);
      if(back){at(now.back,105);assert.match(now.back.bg,/33, 78, 128/,name);}
      await snap(name);
      await page.locator(exit).click();
      await confirm.waitFor();
      assert.ok(await page.locator("#collection-exit-no").evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));}),name+": confirmation is covered");
      if(name.startsWith("sheet"))await snap(name+"-exit-confirm");
      await page.locator("#collection-exit-no").click();
      await confirm.waitFor({state:"hidden"});
      assert.deepEqual(await read(),now,name+": cancel must keep the screen");
    };
    const top=async()=>{await page.locator("#collection-grid").waitFor();assert.equal(await page.locator("#collection-back").isVisible(),false);};
    const tab=c=>page.locator('.screen.active .category-button[data-category="'+c+'"]').click();
    await top();
    // The item icon and the return arrow share one slot; every top-right control is the same square.
    await check("garage-top","#collection-exit","#collection-item-button");
    const slots=await page.evaluate(()=>["#collection-exit","#collection-item-button","#incubator-room-button"].map(s=>{const r=document.querySelector(s).getBoundingClientRect(),k=1400/document.querySelector("#collection-stage").getBoundingClientRect().width;return [r.left,r.top,r.width,r.height].map(v=>v*k);}));
    for(const [i,[left,topEdge,w,h]] of slots.entries())for(const [value,expected] of [[left,slots[0][0]-77*i],[topEdge,slots[0][1]],[w,65],[h,65]])assert.ok(Math.abs(value-expected)<.1,JSON.stringify(slots));
    for(const c of ["vehicle","robot","super-robot","equipment","medal"]){
      await tab(c);
      await page.locator(".collection-scene-item").first().waitFor();
      await check("list-"+c,"#collection-exit","#collection-back");
    }
    await page.locator("#collection-back").click();
    await top();
    // A detail opened from page 2 of a list returns to that same page.
    await tab("super-robot");
    await page.locator("#collection-series-next").click();
    await page.waitForTimeout(900);
    const onPage=()=>page.locator("#collection-page-indicator").innerHTML();
    const page2=await onPage();
    await page.locator(".collection-super-hit:not(.is-front)").first().click();
    await page.locator(".mq-character-info").waitFor();
    await check("sheet-from-list",".mq-info-exit",".mq-info-close");
    await page.locator(".mq-info-art").dblclick();
    await page.locator("#collection-detail-screen.active").waitFor();
    await check("detail","#detail-exit","#detail-back");
    await page.locator(".detail-slot-super").click();
    await page.locator(".mq-character-info").waitFor();
    await check("sheet-from-detail",".mq-info-exit",".mq-info-close");
    await page.locator(".mq-info-close").click();
    await page.locator(".mq-character-info").waitFor({state:"detached"});
    await page.locator("#detail-back").click();
    await page.locator("#collection-screen.active .collection-stage.is-category-view").waitFor();
    assert.equal(await onPage(),page2,"back must restore the source page");
    await page.locator("#collection-back").click();
    await top();
    // A detail opened from the garage top returns to the garage top.
    await page.locator('#collection-grid .collection-card[data-vehicle="4"]').click();
    await page.locator("#collection-detail-screen.active").waitFor();
    await page.locator("#detail-back").click();
    await top();
    await page.locator("#incubator-room-button").click();
    await page.locator("#incubator-room").waitFor();
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    await check("incubator-room","#incubator-room-exit","#incubator-room-back");
    await page.locator(".incubator-chamber").first().click();
    await page.locator(".incubator-picker").waitFor();
    await check("incubator-picker","#incubator-room-exit",".incubator-picker-close");
    await page.locator(".incubator-picker-close").click();
    await page.locator(".incubator-picker").waitFor({state:"detached"});
    await page.locator("#incubator-room-back").click();
    await top();
    const capsules=()=>page.evaluate(()=>{const s=window.MQProfileStorage.createProfileStorage(localStorage);return JSON.parse(localStorage.getItem("warizan-robot:profiles-v1")).profiles.find(p=>p.profileId===s.getActiveProfileId()).energyCapsuleCount;});
    await page.locator("#collection-item-button").click();
    await check("items","#collection-item-exit","#collection-item-back");
    await page.locator("#collection-item-use").click();
    await check("items-question","#collection-item-exit");
    await page.locator("#collection-item-select-start").click();
    await check("items-choose-vehicle","#collection-exit","#collection-back");
    await page.locator("#collection-back").click();
    await page.locator("#collection-item-panel").waitFor();
    assert.equal(await capsules(),10,"going back must not use a capsule");
    await page.locator("#collection-item-back").click();
    await top();
    // Leaving from inside an information sheet ends the collection and keeps the shared dialog.
    await tab("medal");
    await page.locator(".collection-scene-item").first().click();
    await page.locator(".mq-character-info").waitFor();
    await page.locator(".mq-info-exit").click();
    await page.locator("#collection-exit-yes").click();
    await page.locator("#mode-select-screen.active").waitFor();
    assert.equal(await page.locator(".mq-character-info").count(),0);
    assert.equal(await page.locator("#collection-stage > #collection-exit-confirm").count(),1);
  }},
  {id:"qa-character-info", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    const live=()=>page.evaluate(()=>{const s=window.MQProfileStorage.createProfileStorage(localStorage);return JSON.stringify([s.getIncubator(),s.getRewardProgress()]);});
    // Known live progress, to prove that switching QA off brings it back.
    await page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).setRewardProgress(Array.from({length:23},(_,i)=>({discovered:i<3,friendship:i<3?5:0,friendly:i<3,stage:i<3?2:1,energy:i<3?7:0,masterMedal:false}))));
    await page.reload();
    await page.locator("#start-screen.active").waitFor();
    const before=await live();
    const admin=async()=>{
      await page.locator("#admin-settings-button").click();
      for(const digit of "3710") await page.locator('[data-admin-pin-digit="'+digit+'"]').click();
    };
    await admin();
    await page.locator("#admin-qa-toggle").click();
    await page.locator('[data-qa-scenario="character-info"]').click();
    const button=page.locator("#incubator-room-button");
    await button.waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    await page.locator("#collection-grid:not(.is-art-loading)").waitFor();
    await snap("garage");
    await button.click();
    await page.locator("#incubator-room:not([hidden])").waitFor();
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    assert.equal(await page.locator(".incubator-slot.is-locked").count(),0);
    // An egg in the first machine, a buddy in the second.
    for(const slot of [0,1]) {
      await page.locator(".incubator-chamber").nth(slot).click();
      const cards=page.locator(".incubator-picker-card");
      await cards.first().waitFor();
      if(slot===0) await snap("picker");
      await cards.nth(slot===0?0:await cards.count()-1).click();
      await page.locator(".incubator-picker").waitFor({state:"detached"});
      await page.waitForFunction(n=>document.querySelectorAll(".incubator-target").length===n,slot+1);
    }
    await snap("room");
    await page.locator("#incubator-room-back").click();
    await button.waitFor();
    assert.equal(await page.locator("#collection-grid .card-mode-medals").count(),5);
    await page.reload();
    await page.locator("#start-screen.active").waitFor();
    await admin();
    await Promise.all([page.waitForEvent("load"),page.locator("#admin-qa-toggle").click()]);
    await page.locator("#start-screen.active").waitFor();
    assert.equal(await live(),before);
  }},
  {id:"vehicle-request", async run({page,url,snap}) {
    await start(page,url);
    await page.locator("#admin-settings-button").click();
    for(const digit of "3710") await page.locator('[data-admin-pin-digit="'+digit+'"]').click();
    await page.locator("#admin-qa-toggle").click();
    await page.locator('[data-qa-scenario="vehicle-request"]').click();
    const dialog=page.locator("#mq-vehicle-request");
    await dialog.waitFor({timeout:45000});
    await snap("initial");
    await dialog.locator(".mq-request-start button").click();
    for(const i of [0,2,4])await dialog.locator(".mq-vote-card button").nth(i).click();
    // MQ-210：名前は1行で、ふりがなとカードの中に収まり、漢字の間は広がらない。
    const broken=await page.evaluate(()=>[...document.querySelectorAll(".mq-vote-card")].filter(card=>{
      const box=card.getBoundingClientRect(),name=card.querySelector(".mq-card-name"),rt=card.querySelector("rt"),range=document.createRange();
      range.selectNodeContents(name);
      const lines=[...range.getClientRects(),...rt.getClientRects()],oneLine=range.getClientRects().length===1,size=parseFloat(getComputedStyle(name).fontSize);
      // 両端の文字の四角は余白を含むため、2文字目の左端から最後の文字の左端までで、字の間を測る。
      const left=i=>{range.setStart(name.firstChild,i);range.setEnd(name.firstChild,i+1);return range.getBoundingClientRect().left;},count=name.textContent.length;
      return !oneLine||count>2&&left(count-1)-left(1)>(count-2)*size*1.05
        ||lines.some(r=>r.left<box.left||r.right>box.right||r.bottom>box.bottom);
    }).map(card=>card.querySelector(".mq-card-name").textContent));
    if(broken.length)throw Error("vehicle names: "+broken.join(", "));
    await snap("selected");
    await dialog.locator(".mq-vote-skip").click();
    const confirm=page.locator(".mq-request-quit-confirm");
    if(await page.evaluate(async()=>(await (await fetch("./scripts/vehicle-request.js")).text()).includes("mq-request-quit-confirm"))){
      await confirm.waitFor();
      await snap("quit-confirm");
      await confirm.locator(".quit-confirm-continue").click();
      await snap("continued");
    }
  }},
  {id:"garage-entry", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:3,energy:0,masterMedal:false})));
      store.setIncubator({unlocked:1,announced:1,targets:[null,null,null]});
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.waitForTimeout(1500);
    // Record when the movie turns fully white, when the garage starts to show, and when it is clear.
    await page.evaluate(()=>{
      const t=window.garageEntryTimes={};
      const sample=()=>{
        const layer=document.getElementById("garage-entry-movie");
        if(layer){
          const video=layer.querySelector("video"), opacity=Number(getComputedStyle(layer).opacity), now=performance.now();
          if(opacity===1)t.shown??=now;
          if(video.currentTime>=1.73)t.white??=now;
          if(t.shown&&opacity<1){t.fade??=now;t.fadeMovieTime??=video.currentTime;}
          t.ended=t.ended||video.ended;
        }else if(t.shown){t.clear=performance.now();return;}
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });
    await page.locator("#top-collection-button").click();
    await page.waitForFunction(()=>window.garageEntryTimes.clear,null,{timeout:45000});
    const t=await page.evaluate(()=>window.garageEntryTimes);
    console.log("garage-entry",JSON.stringify({movieToFade:Math.round(t.fade-t.shown),fade:Math.round(t.clear-t.fade),total:Math.round(t.clear-t.shown),fadeMovieTime:t.fadeMovieTime,ended:t.ended}));
    assert.ok(t.fade&&t.ended,"the movie must play to its end and fade");
    assert.equal(await page.locator("#collection-screen.active").count(),1);
    await snap("garage");
  }},
  // MQ-200: the same movie in another colour on the way into the incubator room.
  {id:"incubator-entry", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,energy:50,masterMedal:true,egg:true,hatched:false})));
      store.setIncubator({unlocked:3,announced:3,targets:[0,1,2]});
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    for(const visit of ["first","second"]){
      const before=Number(await page.locator("#collection-seconds").textContent());
      await page.locator("#incubator-room-button").click();
      await page.waitForFunction(()=>document.querySelector("#garage-entry-movie video")?.currentTime>=.9,null,{timeout:10000});
      assert.match(await page.locator("#garage-entry-movie video").evaluate(video=>getComputedStyle(video).filter),/hue-rotate/);
      await snap(visit+"-doors");
      await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:10000});
      assert.equal(await page.locator("#incubator-room").isVisible(),true);
      assert.ok(before-Number(await page.locator("#collection-seconds").textContent())<=10,"the movie takes no time");
      await snap(visit+"-room");
      await page.locator("#incubator-room-back").click();
      await page.locator("#incubator-room").waitFor({state:"hidden"});
    }
  }},
  {id:"garage-detail-fusion", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    // Synthetic browser context only; seed real storage APIs, never a live profile.
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},(_,i)=>({
        discovered:i!==2,friendship:i===2?0:5,friendly:i!==2,
        stage:i===0?4:i===1?5:i===2?1:3,energy:0,masterMedal:false
      })));
      store.setIncubator({unlocked:1,announced:1,targets:[null,null,null]});
      const key="warizan-robot:profiles-v1", registry=JSON.parse(localStorage.getItem(key));
      const profile=registry.profiles.find(p=>p.profileId===store.getActiveProfileId());
      profile.energyCapsuleCount=10;
      localStorage.setItem(key,JSON.stringify(registry));
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#incubator-room-button").waitFor();
    await page.locator("#collection-grid:not(.is-art-loading)").waitFor({timeout:30000});
    // The active screen is prepared behind the full-screen entry movie.
    // Wait for the overlay to be removed, then require visible, unobstructed controls.
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    await page.waitForFunction(()=>["incubator-room-button","collection-item-button","collection-exit"].every(id=>{
      const e=document.getElementById(id),r=e.getBoundingClientRect();
      return r.width>0&&r.height>0&&e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }),null,{timeout:15000});
    const badge=page.locator("#collection-item-count");
    assert.equal(await badge.textContent(),"10");
    const updated=await badge.evaluate(e=>getComputedStyle(e).position==="absolute");
    const revised=await badge.evaluate(e=>e.hasAttribute("data-empty"));
    if(revised){assert.equal(await badge.getAttribute("data-empty"),"false");assert.equal(await badge.evaluate(e=>getComputedStyle(e).color),"rgb(23, 39, 64)");}
    await snap("garage");
    if(updated){
      const geometry=await page.evaluate(()=>{
        const r=id=>document.getElementById(id).getBoundingClientRect();
        const a=r("incubator-room-button"),b=r("collection-item-button"),c=r("collection-item-count"),d=r("collection-exit");
        return {gap:b.left-a.right,badgeClearance:d.left-c.right,overlap:c.left<b.right&&c.right>b.left&&c.top<b.bottom&&c.bottom>b.top};
      });
      assert.ok(geometry.gap>0&&geometry.badgeClearance>0&&geometry.overlap,JSON.stringify(geometry));
    }
    // Exercise actual count updates through isolated storage, then reopen the garage.
    for(const count of [0,1,99]){
      await page.evaluate(count=>{
        const store=window.MQProfileStorage.createProfileStorage(localStorage);
        const key="warizan-robot:profiles-v1",registry=JSON.parse(localStorage.getItem(key));
        const profile=registry.profiles.find(p=>p.profileId===store.getActiveProfileId());
        profile.energyCapsuleCount=count;
        localStorage.setItem(key,JSON.stringify(registry));
        store.setTopCollectionLastUsedJst(null);
      },count);
      await page.reload({waitUntil:"domcontentloaded"});
      await page.locator("#start-screen.active").waitFor();
      await page.locator("#top-collection-button").click();
      await page.locator("#collection-screen.active").waitFor({timeout:45000});
      await page.locator("#collection-grid:not(.is-art-loading)").waitFor({timeout:30000});
      await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
      assert.equal(await badge.textContent(),String(count));
      if(revised){
        assert.equal(await badge.getAttribute("data-empty"),String(count===0));
        const style=await badge.evaluate(e=>({color:getComputedStyle(e).color,bg:getComputedStyle(e).backgroundColor}));
        assert.equal(style.color,count===0?"rgb(255, 255, 255)":"rgb(23, 39, 64)");
        if(count===0)assert.equal(style.bg,"rgb(107, 114, 128)");
      }
      await snap("garage-count-"+count);
    }
    const stageRect=await page.locator("#collection-stage").boundingBox();
    // Reload before invoking the existing QA movie button; no reward mutation.
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#admin-settings-button").click();
    for(const digit of "3710") await page.locator('[data-admin-pin-digit="'+digit+'"]').click();
    await page.locator("#admin-qa-toggle").click();
    await page.getByRole("button",{name:/QA：選んだ車種のビースト合体を再生/}).click();
    const dialog=page.locator("#beast-fusion");
    await dialog.waitFor({timeout:30000});
    const canvas=dialog.locator("canvas");
    await page.waitForFunction(()=>{const d=document.querySelector("#beast-fusion");return d&&(d.querySelector("p")?.hidden===true||d.querySelector("p button"));},null,{timeout:20000});
    const resume=dialog.getByRole("button",{name:"タップして再生"});
    if(await resume.isVisible())await resume.click();
    await dialog.locator("p").waitFor({state:"hidden",timeout:15000});
    const started=Date.now();
    if(revised){
      const rect=await canvas.boundingBox();
      assert.ok(Math.abs(rect.width-stageRect.width)<2&&Math.abs(rect.height-stageRect.height)<2,JSON.stringify({rect,stageRect}));
      assert.ok(Math.abs(rect.x-stageRect.x)<2&&Math.abs(rect.y-stageRect.y)<2,JSON.stringify({rect,stageRect}));
      await page.waitForTimeout(1000);
      const bands=await canvas.evaluate(c=>{const ctx=c.getContext("2d");const sample=(y)=>Array.from(ctx.getImageData(700,y,1,1).data);return [sample(20),sample(1030)]});
      assert.ok(bands.every(p=>p[3]===255&&p.slice(0,3).some((v,i)=>v!==[3,6,21][i])),JSON.stringify(bands));
      await snap("fusion-start");
      await page.waitForTimeout(Math.max(0,5000-(Date.now()-started)));
      await snap("fusion-middle");
    }
    await page.waitForTimeout(Math.max(0,10000-(Date.now()-started)));
    if(await dialog.isVisible()){
      const size=await canvas.evaluate(c=>({w:c.width,h:c.height,fit:getComputedStyle(c).objectFit}));
      if(updated){assert.deepEqual(size,{w:1400,h:1050,fit:"contain"});assert.equal(await dialog.getByRole("button",{name:"閉じる"}).count(),0);}
      await snap("fusion");
    } else throw Error("Fusion closed before capture");
    await dialog.waitFor({state:"detached",timeout:30000});
    assert.ok(Date.now()-started>=12000&&Date.now()-started<=20000,"fusion did not complete near 14 seconds");
    await snap("fusion-ended");
  }}
  ,{id:"small-incubator",async run({page,url,snap}){
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},(_,i)=>({discovered:true,friendship:5,friendly:true,stage:5,masterMedal:true,egg:true,hatched:i%2===0,energy:i%2===0?200:50,fusionEnergy:10})));
      const progress=store.getRewardProgress();
      progress[2].fusionEnergy=22;
      const m=window.MQIncubator;
      const result=m.distribute(m.remember({unlocked:3,announced:3,targets:[0,1,2]},progress),progress,10);
      store.setRewardProgress(result.progress);
      store.setIncubator(result.state);
      store.setTopCollectionLastUsedJst(null);
    });
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator("#start-screen.active").waitFor();
    await page.locator("#top-collection-button").click();
    await page.locator("#collection-screen.active").waitFor({timeout:45000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:25000});
    await page.locator("#incubator-room-button").click();
    await page.locator("#incubator-room").waitFor({timeout:20000});
    await page.locator("#garage-entry-movie").waitFor({state:"detached",timeout:20000});
    await page.locator(".incubator-energy-digital").nth(2).waitFor();
    assert.equal(await page.locator(".incubator-energy-digital").nth(2).textContent(),"22▼25300");
    await snap("room");
    await page.locator(".incubator-chamber").first().click();
    await page.locator(".incubator-picker").waitFor();
    await snap("picker");
    // MQ-74: "つかいかた" explains this incubator with its own number and keeps the picker open.
    if(await page.locator(".incubator-guide-button").count()){
      const guide=page.locator("dialog.incubator-tutorial[open]");
      for(const [slot,rate] of [[0,10],[1,20],[2,30]]){
        if(slot)await page.locator(".incubator-chamber").nth(slot).click();
        await page.locator(".incubator-guide-button").click();
        await guide.waitFor();
        assert.match(await guide.locator("h2").innerText(),/セットしよう！/);
        if(!slot)await snap("guide-set");
        await guide.locator("button").click();
        assert.equal(await guide.locator("h2").textContent(),rate+"%のエネルギーが たまるよ！");
        assert.match(await guide.locator("p").innerText(),new RegExp("^"+rate+"％[\\s\\S]*100ゲット[\\s\\S]*「"+rate+"エネルギー」"));
        await snap("guide-"+rate);
        await guide.locator("button").click();
        await guide.waitFor({state:"detached"});
        assert.equal(await page.locator(".incubator-picker").count(),1);
        await page.locator(".incubator-picker-close").click();
      }
      await page.locator(".incubator-chamber").first().click();
    }
    if(await page.locator("#incubator-room-exit").count()){
      const geom=await page.evaluate(()=>{const r=id=>document.querySelector(id).getBoundingClientRect();const a=r("#incubator-room-back"),b=r(".incubator-picker-close"),c=r("#incubator-room-exit");return {dx:Math.abs(a.left-b.left),dy:Math.abs(a.top-b.top),dw:Math.abs(a.width-b.width),dh:Math.abs(a.height-b.height),exitTop:document.querySelector("#incubator-room-exit").contains(document.elementFromPoint(c.left+c.width/2,c.top+c.height/2))};});
      assert.ok(geom.dx<2&&geom.dy<2&&geom.dw<2&&geom.dh<2&&geom.exitTop,JSON.stringify(geom));
      await page.locator(".incubator-picker-close").click();
      await page.locator(".incubator-picker").waitFor({state:"detached"});
      await page.locator(".incubator-chamber").first().click();
      await page.locator("#incubator-room-exit").click();
      await page.locator("#collection-exit-confirm").waitFor();
      await snap("exit-confirm");
      const timer=page.locator("#collection-stage > .collection-time-panel:not(.collection-capsule-time)");
      await timer.waitFor();
      assert.ok(await timer.evaluate(el=>{
        const dialog=document.querySelector("#collection-exit-confirm");
        return el.parentElement===dialog.parentElement && +getComputedStyle(el).zIndex > +getComputedStyle(dialog).zIndex;
      }), "残り時間が終了確認の背面にある");
      await page.locator("#collection-exit-no").click();
      await page.locator(".incubator-picker-close").click();
      await page.locator("#incubator-room-back").click();
      await page.locator('#collection-grid .collection-card[data-vehicle="4"]').click();
      await page.locator(".detail-slot-super").click();
      await page.locator(".mq-character-info .mq-info-canvas #detail-seconds").waitFor({timeout:6000});
      await snap("sheet-timer");
      await page.locator(".mq-info-close").click();
      await page.locator(".detail-header #detail-seconds").waitFor();
      await page.evaluate(()=>{void window.BuddyHatch.play(3,"宅配車","./assets/collection/10_egg/egg_green.webp",()=>null);});
      const movie=page.locator("dialog[open] canvas");
      await movie.waitFor();
      assert.equal(await movie.evaluate(c=>getComputedStyle(c.parentElement).backgroundColor),"rgb(0, 0, 0)");
      await page.waitForTimeout(9800);
      await snap("hatch");
    }
  }}
  ,{id:"beast-energy", async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    await page.evaluate(()=>{
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setRewardProgress(Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,energy:200,masterMedal:true,egg:true,hatched:true,fusionEnergy:300,beastEnergy:13})));
    });
    await page.reload();
    await page.locator("#start-screen.active").waitFor();
    const revised=await page.evaluate(async()=>(await (await fetch("./app.js")).text()).includes("beastEnergy"));
    await page.locator("#top-collection-button").click();
    await page.locator('#collection-grid .collection-card[data-vehicle="3"]').click();
    await page.locator("#collection-detail-screen.active #detail-progress-ui .energy-value").waitFor();
    if(revised)assert.deepEqual(await page.locator("#detail-progress-ui .energy-value span").allTextContents().then(v=>v.filter(Boolean)),["13","1000"]);
    await page.waitForTimeout(1500);
    await snap("detail");
    await page.reload();
    await page.locator("#start-button").click();
    await page.locator("#mode-select-normal").click();
    await page.locator("#play-screen.active").waitFor();
    await page.locator("#energy-progress .energy-value").waitFor();
    await page.waitForTimeout(1500);
    await snap("play");
  }}
  ,{id:"fusion-lab", video:true, async run({page,url,snap}) {
    const assert=require("node:assert/strict");
    await start(page,url);
    if(!await page.evaluate(()=>Boolean(window.MQFusionLab))){await snap("not-available");return;} // 変更前の版
    // 合成した端末データだけを使う。レベル10以上・クエスト完了ずみの子ども。
    const seed=lab=>page.evaluate(lab=>{ // インキュベーターも解放ずみにして、右上のマークの並びを見る。
      const store=window.MQProfileStorage.createProfileStorage(localStorage);
      const day=offset=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Tokyo"}).format(new Date(Date.now()+offset*86400000));
      const progress=Array.from({length:23},()=>({discovered:true,friendship:5,friendly:true,stage:5,energy:120,masterMedal:true}));
      store.commitRewardProgressWithPoints(progress);
      store.setDailyMission({date:day(0),completedCounts:Object.fromEntries([...document.querySelectorAll(".mode-select-choice[data-mode]")].map(e=>[e.dataset.mode,10])),questRewardLevel:10});
      if(lab)store.setIncubator({unlocked:1,announced:1,targets:[null,null,null]});
      if(lab)store.setFusionLab({invited:true,lights:lab.lights,lastLightDate:lab.lights?day(lab.day):null});
      else store.setFusionLab(null);
      const key="warizan-robot:profiles-v1",registry=JSON.parse(localStorage.getItem(key));
      const own=registry.profiles.find(p=>p.profileId===store.getActiveProfileId());
      own.progress.questBonusClaimDate=null;own.progress.topCollectionLastUsedJst=null;own.levelAcknowledged=window.MiqueLevelSystem.levelAt(own.pointLedger.total);own.energyCapsuleAwardedLevel=own.levelAcknowledged;
      localStorage.setItem(key,JSON.stringify(registry));
    },lab);
    const lab=()=>page.evaluate(()=>window.MQProfileStorage.createProfileStorage(localStorage).getFusionLab());
    const scene=page.locator("#fusion-lab-scene"),say=scene.locator("#say");
    const press=async target=>{await target.waitFor({timeout:20000});const b=await target.boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height/2);};
    const tapCard=async()=>{
      await scene.locator("#hint").waitFor();
      await snap(await scene.locator("#bk").isVisible()?"card-again":"card");
      const b=await scene.locator("#c").boundingBox();
      const again=await scene.locator("#ex").isVisible();
      for(let i=0;i<(again?28:63);i++)await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
      await page.waitForTimeout(again?1300:3000);await snap(again?"warp-again":"warp");
      await say.waitFor({timeout:20000});await page.waitForTimeout(1200);
    };
    // 博士の言葉のあとに戻るときは、いつも吹き出しの中にOKがあり、文字と重ならない。
    const okInside=async()=>{
      await scene.locator("#ok").waitFor({timeout:5000});
      const [ok,box,text]=await Promise.all([scene.locator("#ok"),say,say.locator("span").first()].map(e=>e.boundingBox()));
      assert.ok(ok.y+ok.height/2>text.y+text.height/2&&ok.x>=text.x+text.width&&ok.x+ok.width<=box.x+box.width&&ok.y>=box.y&&ok.y+ok.height<=box.y+box.height,JSON.stringify({ok,box,text}));
    };
    const top=async()=>{await page.reload();await page.locator("#start-screen.active").waitFor();await page.locator("#startup-loader").waitFor({state:"hidden",timeout:20000});};
    const garage=()=>page.waitForFunction(()=>!document.querySelector("#garage-entry-movie")&&!document.querySelector("#fusion-lab-scene")&&document.querySelector("#collection-screen.active"),null,{timeout:45000});

    // 1. レベル10以上の子どもがコレクションを開くと、招待状が届く。
    await seed(null);await top();
    await press(page.locator("#top-collection-button"));
    await scene.locator("#env").waitFor({timeout:45000});await page.waitForTimeout(2400);await snap("invitation");
    assert.equal((await lab())?.invited,undefined,"not invited until the professor has explained");
    await press(scene.locator("#env"));await tapCard();await snap("professor");
    for(let step=1;step<6;step++){
      await press(say);
      if(step===2)await page.waitForFunction(()=>!document.querySelector("#fusion-lab-scene").shadowRoot.querySelector("#say.end"),null,{timeout:20000});
      await page.waitForTimeout(step===4?2600:900);
      if([1,3,4,5].includes(step))await snap("talk-"+step);
    }
    await press(say);await okInside();await page.waitForTimeout(400);await snap("lab-0");
    assert.deepEqual(await lab(),{invited:true,lights:0,lastLightDate:null});
    await press(scene.locator("#ok"));await garage();
    await page.locator("#fusion-lab-button").waitFor();await page.waitForTimeout(500);await snap("garage-button");

    // 2. クエスト達成のボーナスを受け取ると、光が1つふえてからガレージへ進む。
    await seed({lights:3,day:-1});await top();
    await press(page.locator("#start-button"));await press(page.locator("#quest-bonus-continue"));
    await page.locator("#collection-screen.is-quest-reward-select").waitFor();
    await press(page.locator('#collection-grid .collection-card[data-vehicle="0"]'));
    await press(page.locator("#phonics-grow-accept"));
    await scene.locator("#sub").waitFor({timeout:45000});await page.waitForTimeout(2300);await snap("light-flying");
    await scene.locator("#go").waitFor({timeout:45000});await page.waitForTimeout(500);await snap("light-4");
    assert.equal((await lab()).lights,4);
    assert.match(await scene.locator("#st1").innerText(),/1日/);
    await press(scene.locator("#go"));await garage();

    // 3. 右上のマークから入ると、短い連打とワープを通る。ガレージの時計は進み続け、×と戻るも出続ける。
    await page.locator("#fusion-lab-button").waitFor();
    const before=Number(await page.locator("#collection-seconds").textContent());
    await press(page.locator("#fusion-lab-button"));await tapCard();await okInside();await snap("lab-4");
    assert.match(await say.innerText(),/あしたは/);
    // 時計は研究所の上に見えていて、言葉の箱と重ならない。
    const clock=await page.locator("#collection-stage > .collection-time-panel:not(.collection-capsule-time)").boundingBox(),box=await say.boundingBox();
    assert.ok(clock.y>=box.y+box.height,JSON.stringify({clock,box}));
    assert.equal(await page.evaluate(()=>{const e=document.querySelector("#collection-seconds").parentElement,r=e.getBoundingClientRect();e.style.pointerEvents="auto";const hit=e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));e.style.pointerEvents="";return hit;}),true);
    assert.equal(await page.locator("#collection-screen .collection-categories").first().isVisible(),false);
    // 表示は10秒きざみなので、研究所にいるまま次の数字になるのを待つ。
    await page.waitForFunction(before=>Number(document.querySelector("#collection-seconds").textContent)<before,before,{timeout:12000});
    await press(scene.locator("#bk"));await garage();
    assert.equal(await page.locator("#collection-screen .collection-categories").first().isVisible(),true);
    // 研究所から直接やめられる。「まだみる」なら研究所に残る。
    await press(page.locator("#fusion-lab-button"));await tapCard();
    await press(scene.locator("#ex"));await page.locator("#collection-exit-no").waitFor();await snap("exit-question");
    await press(page.locator("#collection-exit-no"));assert.equal(await say.isVisible(),true);
    await press(scene.locator("#ex"));await press(page.locator("#collection-exit-yes"));
    await scene.waitFor({state:"detached",timeout:20000});

    // 4. 1日休むと、光は消えている。
    await seed({lights:4,day:-2});await top();
    await press(page.locator("#top-collection-button"));await garage();
    await press(page.locator("#fusion-lab-button"));await tapCard();await snap("lab-lost");
    assert.match(await say.innerText(),/とうめいに/);
    await press(say);await okInside();await snap("lab-lost-rule");
    assert.match(await say.innerText(),/つづけて/);
    assert.deepEqual(await lab(),{invited:true,lights:0,lastLightDate:null});
    // 5. 研究所にいる間に時間が来たら、そのまま終わりの案内が出る。
    // 時間切れを待つ確認は1つの大きさだけ。ほかの大きさは画面の配置を見る。
    const waits=page.viewportSize().width===1024;
    if(waits){
      await page.locator("#time-up").waitFor({timeout:70000});await snap("time-up");
      await page.locator("#mode-select-screen.active").waitFor({timeout:20000});
      assert.equal(await scene.count(),0);
    }

    // 6. 5日目は、残りの3色がまとめて光って完成する。完成した日の言葉は3行に収まる。
    await seed({lights:4,day:-1});await top();
    await press(page.locator("#start-button"));await press(page.locator("#quest-bonus-continue"));
    await page.locator("#collection-screen.is-quest-reward-select").waitFor();
    await press(page.locator('#collection-grid .collection-card[data-vehicle="0"]'));
    await press(page.locator("#phonics-grow-accept"));
    await scene.locator("#sub").waitFor({timeout:45000});await page.waitForTimeout(1500);await snap("last-lights-flying");
    await scene.locator("#go").waitFor({timeout:45000});await page.waitForTimeout(500);await snap("light-7");
    assert.equal((await lab()).lights,7);
    await press(scene.locator("#go"));await garage();
    if(!await page.evaluate(async()=>(await fetch("./scripts/fusion-play.js",{method:"HEAD"})).ok)){await snap("fusion-not-available");return;} // 変更前の版
    // 7. 完成したクリスタルで合体する。その間、ガレージの時計は止まる。クリスタルを使うのは、必殺技を見終わった後。
    const play=page.locator("#fusion-play"),ok=play.locator("#ok"),go=play.locator("#go");
    const enter=async()=>{
      await press(page.locator("#fusion-lab-button"));await scene.locator("#hint").waitFor();
      const b=await scene.locator("#c").boundingBox();
      for(let i=0;i<28;i++)await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
      await ok.waitFor({timeout:30000});
    };
    const choose=async id=>{const card=play.locator('.cd[data-i="'+id+'"]');await card.evaluate(e=>e.scrollIntoView({block:"center"}));await page.waitForTimeout(300);await press(card);};
    await enter();await snap("fusion-crystal");
    assert.equal(await page.locator("#collection-stage > .collection-time-panel:not(.collection-capsule-time)").isVisible(),false);
    await press(scene.locator("#bk").first());await garage(); // 途中でやめても、クリスタルは残る。
    assert.equal((await lab()).lights,7);
    await enter();const left=await page.locator("#collection-seconds").textContent();
    await press(ok);await page.waitForTimeout(900);await ok.waitFor();await snap("fusion-rule");await press(ok);
    await page.waitForTimeout(500);await snap("fusion-main");await choose("10");await page.waitForTimeout(1900);await snap("fusion-sub");await choose("20");
    await go.waitFor();await page.waitForTimeout(300);await snap("fusion-sure");await press(go);
    for(const [ms,name] of [[1300,"light"],[3200,"feet"],[2200,"body"],[2200,"arms"]]){await page.waitForTimeout(ms);await snap("fusion-"+name);}
    await go.waitFor({timeout:30000});await snap("fusion-entrance");assert.equal((await lab()).lights,7);await press(go);
    await play.locator("#go2").waitFor({timeout:30000});await snap("fusion-move");await press(go);
    await ok.waitFor();await page.waitForTimeout(300);await snap("fusion-born");
    const made=await lab();assert.equal(made.lights,0);assert.deepEqual(made.fusions.map(({main,sub})=>[main,sub]),[["10","20"]]);
    await press(ok);await page.waitForTimeout(3200);await ok.waitFor();await snap("fusion-clear");
    // 最初の合体の直後だけ、博士が合体メモライザーを説明する。戻ると、博士の終わりの言葉へ進む。
    await press(ok);await page.waitForTimeout(1500);await ok.waitFor();await snap("memorizer-gift");
    await press(ok);await page.waitForTimeout(900);await ok.waitFor();await press(ok);await play.locator("#bk").waitFor();await page.waitForTimeout(300);await snap("memorizer-first");
    await press(play.locator("#bk"));await page.waitForTimeout(900);await ok.waitFor();await snap("fusion-bye");await press(ok);await garage();
    assert.equal(await page.locator("#collection-seconds").textContent(),left,"the garage clock waited");

    // 8. 次からは、研究所に浮かぶ合体メモライザーから、もう一度よびだせる。その間もガレージの時計は進む。
    const labOk=scene.locator("#ok").first(),seconds=async()=>Number(await page.locator("#collection-seconds").textContent());
    await page.evaluate(()=>{const store=window.MQProfileStorage.createProfileStorage(localStorage);
      store.setFusionLab({...store.getFusionLab(),fusions:["16","02","06","08","19","20"].map((sub,i)=>({main:"10",sub,date:"2027-01-0"+(i+1)}))});});
    const visit=async()=>{await press(page.locator("#fusion-lab-button"));await scene.locator("#hint").waitFor();const b=await scene.locator("#c").boundingBox();
      for(let i=0;i<28;i++)await page.mouse.click(b.x+b.width/2,b.y+b.height/2);await labOk.waitFor({timeout:30000});await play.locator("#ti").waitFor();};
    await visit();await page.waitForTimeout(400);await snap("memorizer-lab");
    if(waits){await press(labOk);await garage();await visit();} // 小さく浮かんでいる間も、博士のOKで帰れる。
    await press(play.locator("#ti"));await play.locator("#bk").waitFor();await page.waitForTimeout(300);await snap("memorizer-open");
    await press(play.locator("#tn"));await page.waitForTimeout(400);assert.match(await play.locator("#tr section").nth(1).innerText(),/フォーミュラドーザー/);await snap("memorizer-loop");
    await press(play.locator("#tx"));await page.waitForTimeout(700);await snap("memorizer-call");
    await go.waitFor({timeout:30000});await press(go);await play.locator("#go2").waitFor({timeout:30000});
    assert.ok(await seconds()<Number(left));
    await press(go);await page.waitForTimeout(1400);await snap("memorizer-back");
    if(!waits)return;
    // 合体の途中で0になっても、最後まで流れてから終わる。
    await page.waitForFunction(()=>Number(document.querySelector("#collection-seconds").textContent)<=5,null,{timeout:70000});
    await press(play.locator("#tx"));await page.waitForFunction(()=>document.querySelector("#collection-seconds").textContent==="0",null,{timeout:10000});
    await page.waitForTimeout(1500);assert.equal(await page.locator("#time-up").isVisible(),false);
    await page.locator("#time-up").waitFor({timeout:30000});await page.locator("#mode-select-screen.active").waitFor({timeout:20000});assert.equal(await scene.count(),0);
  }}
];
