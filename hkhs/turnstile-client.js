/* ============================================================
   防機器人驗證的前端部分（Cloudflare Turnstile）

   流程：按下發文的加號 → 跳出毛玻璃驗證窗 → 通過後自動收起，
   拿到的通行證先存著，真正送出時直接用。

   這樣安排是因為驗證偶爾需要使用者點一下，擺在「送出」那一刻會讓人
   以為發文失敗；擺在打開發文視窗的時候，心理上就是一道門。

   留言沒有發文視窗，所以送出時才現場驗證（通常是隱形的）。

   config.js 的 turnstileSiteKey 留空時整組停用，getToken() 回傳 null，
   伺服器那邊也會跳過驗證，網站照常運作。
   ============================================================ */
(function () {
  const key = (window.KGSH_CONFIG || {}).turnstileSiteKey;

  // Turnstile 的通行證 300 秒後失效。留 60 秒餘裕，太舊就重新拿一張，
  // 免得有人慢慢打一篇長文、送出時才被伺服器打回來。
  const TOKEN_TTL_MS = 240e3;
  const WAIT_MS = 20e3;        // 夠使用者點一下那個方塊
  // 驗證窗至少顯示這麼久。widget 改成一律顯示之後要留夠時間讓人看到
  // Cloudflare 的方塊跑完變成綠色打勾，太短會變成一閃而過
  const MIN_SHOW_MS = 1400;

  let widgetId = null;
  let pending = null;
  let ready = null;            // { token, at } 已經備好、還沒用掉的通行證

  function settle(token) {
    if (!pending) return;
    const { resolve } = pending;
    pending = null;
    resolve(token);
  }

  // ---------- 毛玻璃驗證窗 ----------
  let glass = null;
  let cachedIp = null;   // 同一次造訪問一次就好，不用每次開視窗都打

  // 顯示使用者自己的連線位址。送出發文／留言時伺服器會記錄（lib/ip-log.js）。
  // 讓發文的人看見自己並非完全不可追溯；查不到就整行不顯示，
  // 不要留一個「載入中…」在那裡。
  function showIp(root) {
    const put = (ip) => {
      if (!ip || !root.isConnected) return;
      const box = root.querySelector(".ts-glass-ip");
      if (!box) return;
      root.querySelector(".ts-glass-ip-val").textContent = ip;
      box.hidden = false;
    };
    if (cachedIp) return put(cachedIp);
    fetch("/api/submit-post", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && d.ip) { cachedIp = d.ip; put(d.ip); } })
      .catch(() => {});
  }

  // 先把殘留的清掉再開新的。原本是「已經有就不開」，但只要有一次收起的
  // 流程沒跑完（例如 widget 出錯、或外部把元素移掉），glass 就會永遠卡著，
  // 之後再也不會跳出驗證窗。寧可每次重建。
  function showGlass(host) {
    document.querySelectorAll(".ts-glass").forEach((e) => e.remove());
    glass = document.createElement("div");
    glass.className = "ts-glass";
    glass.innerHTML =
      '<div class="ts-glass-card">' +
      '<div class="ts-glass-title">驗證一下你是真人</div>' +
      '<div class="ts-glass-ip" hidden><span class="ts-glass-ip-label">你的 IP（本站會記錄）</span>' +
      '<span class="ts-glass-ip-val"></span></div>' +
      '<div class="ts-glass-slot"></div>' +
      '<button type="button" class="ts-glass-skip">略過</button>' +
      "</div>";
    showIp(glass);
    // 點背景或「略過」都放棄驗證。驗證服務萬一壞掉，不能把人鎖在這裡。
    glass.addEventListener("click", (e) => {
      if (e.target === glass || e.target.classList.contains("ts-glass-skip")) settle(null);
    });
    document.body.appendChild(glass);
    glass.querySelector(".ts-glass-slot").appendChild(host);
    host.style.cssText = "";   // 進了驗證窗就不需要自己定位了
  }

  function hideGlass(host) {
    // widget 要先搬回 body 再收視窗，不然容器被連帶移除、下一次就 render 不出來
    if (host) {
      document.body.appendChild(host);
      host.style.cssText = "position:fixed;left:-9999px;top:-9999px";
    }
    const g = glass;
    glass = null;
    if (!g || !g.isConnected) return;
    g.classList.add("ts-glass-out");
    setTimeout(() => g.remove(), 200);
  }

  // ---------- widget ----------
  let hostEl = null;

  function ensure() {
    if (!key || !window.turnstile) return false;
    if (widgetId !== null) return true;
    try {
      hostEl = document.createElement("div");
      hostEl.style.cssText = "position:fixed;left:-9999px;top:-9999px";
      document.body.appendChild(hostEl);
      widgetId = window.turnstile.render(hostEl, {
        sitekey: key,
        execution: "execute",
        // 一律顯示。原本設 interaction-only，不需要互動時整個隱形，
        // 使用者看不出有在驗證——看得見對嚇阻想亂發的人也比較有用。
        appearance: "always",
        size: "flexible",
        theme: "dark",
        callback: settle,
        "error-callback": () => settle(null),
        "timeout-callback": () => settle(null),
        "expired-callback": () => settle(null),
      });
    } catch (e) {
      console.warn("港討：防機器人驗證載入失敗，略過", e);
      widgetId = null;
      return false;
    }
    return widgetId !== null;
  }

  // 真正去跑一次驗證。withGlass = true 時顯示毛玻璃窗。
  function run(withGlass) {
    if (!ensure()) return Promise.resolve(null);
    const started = Date.now();
    if (withGlass) showGlass(hostEl);

    return new Promise((resolve) => {
      settle(null);
      pending = { resolve };
      const timer = setTimeout(() => settle(null), WAIT_MS);
      try {
        window.turnstile.reset(widgetId);
        window.turnstile.execute(widgetId);
      } catch (e) {
        settle(null);
      }
      // 包一層，確保不論結果如何都會收掉驗證窗
      const done = pending;
      if (done) {
        const original = done.resolve;
        done.resolve = (token) => {
          clearTimeout(timer);
          const wait = withGlass ? Math.max(0, MIN_SHOW_MS - (Date.now() - started)) : 0;
          setTimeout(() => {
            if (withGlass) hideGlass(hostEl);
            original(token);
          }, wait);
        };
      }
    });
  }

  window.KGSH_TURNSTILE = {
    // 打開發文視窗時呼叫：先把通行證備好
    prepare() {
      if (!key) return Promise.resolve(null);
      return run(true).then((token) => {
        ready = token ? { token, at: Date.now() } : null;
        return token;
      });
    },

    // 送出時呼叫：有備好的就用，沒有或太舊就現場再跑一次（不顯示驗證窗）
    getToken() {
      if (!key) return Promise.resolve(null);
      if (ready && Date.now() - ready.at < TOKEN_TTL_MS) {
        const t = ready.token;
        ready = null;              // 通行證是一次性的，用掉就丟
        return Promise.resolve(t);
      }
      ready = null;
      return run(false);
    },
  };
})();
