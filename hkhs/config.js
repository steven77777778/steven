/* ============================================================
   港討 HKHS — 連線設定（重建版）

   這一版發文直接寫進「你自己的」Supabase，不再需要 Vercel 或 Cloudflare。

   ★ 你要做的只有：開一個新的免費 Supabase 專案，把下面兩個值填進去。
     1. 到 https://supabase.com 用 Google 登入 → New project（區域選 Tokyo/Singapore 較快）
     2. 專案開好後 → 左側 Settings → API：
          - Project URL（https://xxxx.supabase.co）        → 貼到 url
          - Project API keys 的「anon public」那把         → 貼到 anonKey
        （anon key 本來就是設計成公開放前端的，放這裡沒問題）
     3. 左側 SQL Editor → 貼上並執行 db/schema.sql，再執行 db/seed.sql（匯入 1888 篇舊資料）

   turnstileSiteKey 留空字串＝停用人機驗證，網站照常運作（之後想加再補）。
   url / anonKey 留空時，網站會進入「展示模式」（只顯示假資料、不會壞）。
   ============================================================ */
window.KGSH_CONFIG = {
  turnstileSiteKey: "",
  url: "",       // ← 貼上新的 Supabase Project URL
  anonKey: "",   // ← 貼上新的 anon public key
};
