# 港討 HKHS — 重建版（只有你能控制）

你原本的論壇（`hkhs.vercel.app`）被鎖住、發不了文。這個資料夾是**用你論壇的完整備份重建的版本**，
發文直接寫進「**你自己新開的 Supabase**」，不再需要 Vercel、不再需要 Cloudflare、
也不碰任何你登不進去的舊帳號。對方對這個新站**零權限**。

- 畫面、版面、版規、按讚、留言、搜尋：跟原本一樣
- 舊的 **1888 篇貼文 + 135 則留言**：全部可以一鍵匯入
- 發文流程：改成直接寫入 Supabase（規則由資料庫 RLS 把關）

---

## 你只要做 3 件事（約 10 分鐘）

### 1️⃣ 開一個新的免費 Supabase 專案
1. 到 <https://supabase.com> → 用 Google 登入（**用一個只有你知道的帳號**）
2. **New project** → 名字隨便取（例如 `hkhs`），資料庫密碼自己設好記起來，
   區域選 **Northeast Asia (Tokyo)** 或 **Southeast Asia (Singapore)** 比較快
3. 等 1～2 分鐘，專案建好

### 2️⃣ 匯入資料
1. 左側選單 → **SQL Editor** → New query
2. 把 `db/schema.sql` 的內容整個貼上 → 按 **Run**（建立資料表、權限、按讚/檢舉函式）
3. 再開一個 New query，把 `db/seed.sql` 整個貼上 → 按 **Run**（匯入 1888 篇舊資料）
   - 檔案有點大，跑完可能要幾秒，看到 `Success` 就對了

### 3️⃣ 填連線設定
1. 左側 → **Settings → API**，複製兩個東西：
   - **Project URL**（長得像 `https://abcdefg.supabase.co`）
   - **Project API keys** 裡的 **`anon` `public`** 那一把（這把是設計成公開的，放前端沒問題）
2. 打開這個資料夾裡的 `config.js`，把兩個值貼進去：
   ```js
   window.KGSH_CONFIG = {
     turnstileSiteKey: "",
     url: "https://你的專案.supabase.co",
     anonKey: "貼上 anon public key",
   };
   ```
3. 存檔、commit、push（或直接把這次改動合併到 `main`）

> 把 `config.js` 填好之前，網站會進入「展示模式」（只顯示假資料、不會壞）。填好就是真的上線。

---

## 怎麼讓大家連得進來（GitHub Pages，免費、你自己控制）

這個 repo 本來就有開 GitHub Pages。把這個 `hkhs/` 資料夾推到 `main` 之後，網址就是：

```
https://steven77777778.github.io/steven/hkhs/
```

把這個網址發給同學就能用了。（如果 Pages 沒開：repo → Settings → Pages → Source 選 `main` 分支）

> 想用自己的網域（例如 `港討.com` 或某個 `.vercel.app`）也可以，之後再把 `config.js` 裡那條
> `canonical` 的網址換掉即可；功能不受影響。

---

## 這版跟原本有什麼不同？

| 項目 | 原本 | 重建版 |
|---|---|---|
| 發文寫入 | 經過 Vercel 的 `/api/submit-post` | **直接寫入你的 Supabase**（RLS 把關） |
| 人機驗證 | Cloudflare Turnstile | 預設**關閉**（`config.js` 的 site key 留空即停用；想加再補） |
| 需要的帳號 | Vercel + Supabase + Cloudflare | **只要 1 個 Supabase** |
| 誰能關掉它 | 握有上面任一帳號的人 | **只有你** |

### 安全提醒
- 新的 Supabase**一定要用只有你掌握的帳號**開，密碼設強一點、開兩步驗證。
- 不要把這個新專案的權限分享給任何人（尤其是把你舊站關掉的那個人）。
- `db/backup-1888posts.json` 是完整備份，建議也另外存一份到你自己的雲端硬碟。

### 進階（之後想做再做）
- **版主功能**（刪文、隱藏、置頂、審查後台）原本需要登入。這版保留了程式碼，
  但預設沒有開放寫入權限。等站穩了，可以在 Supabase 建一個管理者帳號並補上對應的 RLS 政策。
- **洗版防護**：目前只有基本的長度限制與每分鐘冷卻。若又遇到洗版，可以再加回人機驗證或限流。
