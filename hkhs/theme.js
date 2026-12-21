// 主題（各頁共用）。獨立成檔案是為了讓 CSP 可以完全禁止內嵌腳本，
// 就算哪裡漏了跳脫被塞進 <script>，瀏覽器也不會執行。
//
// 主題活動：到 2026/12/20（台灣時間當天結束）為止，預設是日落霓虹。
// 活動期間按鈕選的主題另外存，所以活動結束後，每個人自動回到原本的
// 淺色／深色設定。日落霓虹之後仍可用按鈕切到，只是不再是預設。
(function () {
  const EVENT_END = Date.parse("2026-12-21T00:00:00+08:00");
  const inEvent = Date.now() < EVENT_END;
  const KEY = inEvent ? "kgsh-theme-event" : "kgsh-theme";
  const ORDER = { light: ["dark", "深色"], dark: ["vice", "日落霓虹"], vice: ["light", "淺色"] };
  const root = document.documentElement;
  // 後台頁面沒有載入 vice.css，在那裡不套日落霓虹
  const hasVice = !!document.querySelector('link[href*="vice.css"]');
  const system = () => (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");

  function apply(name) {
    if (name === "light") delete root.dataset.theme;
    else root.dataset.theme = name;
  }

  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch {}
  let theme = ORDER[saved] ? saved : inEvent ? "vice" : system();
  if (theme === "vice" && !hasVice) theme = system();
  apply(theme);

  window.KGSH_THEME = {
    // 切到下一個主題，回傳它的名稱
    next() {
      const [name, label] = ORDER[root.dataset.theme || "light"] || ORDER.light;
      apply(name);
      try { localStorage.setItem(KEY, name); } catch {}
      return label;
    },
  };
})();
