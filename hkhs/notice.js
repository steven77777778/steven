// 改版公告的提示框：到 2026/12/10（台灣時間當天結束）為止，每個人跳一次。
// 要發下一則公告時，改 ID、期限和文字即可。
(function () {
  const ID = "2026-11-ui-2";
  const END = Date.parse("2026-12-11T00:00:00+08:00");
  const KEY = "kgsh-notice";
  if (Date.now() >= END) return;
  try { if (localStorage.getItem(KEY) === ID) return; } catch {}

  const box = document.createElement("div");
  box.className = "notice-mask";
  box.innerHTML =
    '<div class="notice-card" role="dialog" aria-modal="true" aria-labelledby="notice-title">' +
    '<h2 id="notice-title">港討換新介面了 🌴</h2>' +
    "<ul>" +
    "<li>目前預設是GTA6限定主題「日落霓虹」，到 12/20 為止</li>" +
    "<li>覺得太花，按右上角的太陽圖示可切換淺色或深色</li>" +
    "<li>匿名身分改成圓形字標，發文和留言方式照舊</li>" +
    "<li>手機如有卡頓、發熱或顯示異常，歡迎發文回報</li>" +
    "</ul>" +
    '<p class="notice-sign">不說了不說了版主要去玩GTA6了</p>' +
    '<p>版規不變：得討論事情，不得指涉個人。<a href="rules.html">版規</a></p>' +
    '<button type="button" class="pill-btn notice-ok">知道了</button>' +
    "</div>";

  function close() {
    try { localStorage.setItem(KEY, ID); } catch {}
    document.removeEventListener("keydown", onKey);
    box.remove();
  }
  function onKey(e) { if (e.key === "Escape") close(); }

  // 點「知道了」或卡片外面都算看過
  box.addEventListener("click", (e) => {
    if (e.target === box || e.target.classList.contains("notice-ok")) close();
  });
  document.addEventListener("keydown", onKey);
  document.body.appendChild(box);
  box.querySelector(".notice-ok").focus({ preventScroll: true });
})();
