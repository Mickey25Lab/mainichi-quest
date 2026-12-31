// Preview を初めて開いた時に、名前の入力を出さず、プレイヤー「テスト」で始める（MQ-206）。
// .github/scripts/preview-page.mjs が、Preview の時だけ index.html の最後に入れる。本番には入らない。
// 名前の画面が出ている時だけ、その画面の「作る」と同じ処理を通す。すでにいるプレイヤーには触れない。
(() => {
  const familyScreen = new URLSearchParams(location.search).has("family"); // おうちのアカウントの確認は、登録の画面から始める。
  if (document.getElementById("profile-setup-overlay").hidden || familyScreen) return;
  document.getElementById("profile-setup-name").value = "テスト";
  document.getElementById("profile-setup-form").dispatchEvent(new Event("submit", { bubbles:true, cancelable:true }));
})();
