# 澀谷中心街（Unreal Engine 5.8）

給在這台電腦上工作的 Claude。使用者說繁體中文，沒有寫程式的經驗：你動手做，用簡短的中文說明，一次只請對方做一件事。

## 目標

一個可以走動的第一人稱澀谷，畫質越接近真實照片越好。第一階段只做**中心街從大門往內約 100 公尺**，做到滿意再擴大。
電腦：RTX 2060 **6 GB**、i5-14400、**16 GB** DDR4-2666。硬碟空間還不知道，先查。

## 這台電腦的限制

Epic 建議 32 GB 記憶體、8 GB 顯示記憶體，這台兩項都不到。素材包本身不大（貼圖在顯示卡上約 0.6 GB），吃重的是編輯器、著色器編譯和光影。

- 動手前先看工作管理員。可用記憶體低於 3 GB 就先存檔，請使用者關掉瀏覽器等程式。
- 平常用 `s.quality('play')`，全域光照和反射是 Medium，也就是 5.8 的 Lumen Lite。只有拍照時才用 `s.quality('photo')`，拍完切回來。
- 不要開硬體光線追蹤、Path Tracer 或 MegaLights。不要下載 City Sample。
- Fab 素材選 2K 貼圖，一次匯入一個，看過記憶體再加下一個。
- MetaHuman 先放一個並量測，再決定能放幾個；遠處的路人用簡化模型。
- 編輯器因記憶體不足關閉時，重開後再執行 `s.run()`，會從停下的地方繼續。

前一版是 three.js 網頁遊戲。使用者覺得還不夠真實，所以改用 UE5。這個素材包是從網頁版轉出來的**起點**，不是成品。

## 素材包內容

| 路徑 | 內容 |
|---|---|
| `SourceAssets/City` | 建築、招牌、地面。中心街附近每 24 m 一塊，遠處 72 m 一塊 |
| `SourceAssets/Props` | 路燈、護欄、自動販賣機、樹、人孔蓋、立牌等 |
| `SourceAssets/Shops` | 104 種店內空間（`SM_room_*`）和 307 種商品、家具（`SM_item_*`） |
| `SourceAssets/Textures` | 貼圖。法線已是 DirectX 格式；ORM = 遮蔽、粗糙度、金屬 |
| `SourceAssets/*.json` | `placements` 街道物件位置、`rooms` 店面與商品位置、`materials` 材質、`meshes` 每個模型的尺寸與材質槽 |
| `Content/Python/shibuya_import.py` | 匯入、建材質、建關卡 |
| `Content/Python/shibuya_layout.py` | 計算每樣東西的位置（不需要 Unreal） |
| `Content/Python/shibuya_shaders.py` | 材質 Custom 節點的 HLSL |
| `Config/Shibuya-DefaultEngine.ini` | 要併入專案的繪圖設定 |

檔案座標是公尺、Y 向上、右手系；Unreal 是 `(x, z, y) × 100`。腳本會先匯入 1×2×3 m 的測試方塊，自己量出軸向，不要手動旋轉模型。
UV0 是表面貼圖，UV1 指向調色盤 `T_Palette_BCE`（顏色＋發光）和 `T_Palette_ORM`。玻璃是獨立的 `*__glass` 模型，因為 Nanite 不支援半透明。

## 第一次執行

1. 確認外掛已開啟：Python Editor Script Plugin、Unreal MCP、All Toolsets。
2. 關閉編輯器，把 `Config/Shibuya-DefaultEngine.ini` 併入 `Config/DefaultEngine.ini`，再打開。第一次編譯著色器會比較久。
3. 在編輯器裡執行 Python：`import shibuya_import as s; s.run()`。範圍可調，例如先用小範圍試：`s.run(metres=30, radius=20, shop_radius=10, city_radius=60)`。
4. 讀 `Saved/shibuya_import.log`。中斷後再執行一次 `s.run()`，會從停下的地方繼續。
5. `s.shot('gate')` 拍照（在 `Saved/Screenshots`）。要等幾秒圖片才會出現，出現後再拍 `street`、`shop`，最後 `s.quality('play')`。**自己打開圖片看**，再向使用者報告。
6. 沒問題後，把預設地圖設成 `/Game/Shibuya/Maps/CenterGai`，請使用者按 Play 走走看。

**這個腳本還沒有在真的 Unreal 裡跑過。** 它是依 5.6 的 Python API 寫的，已在編輯器外檢查過屬性名稱、參數型別、擺放位置和 HLSL 語法。最可能要修的地方：

- 5.8 改名或移除的屬性：記錄檔會寫出是哪一個。
- `dress()`：匯入後的材質槽名稱若和檔案不同，會改用順序對應並留下警告。
- `Graph.wire()`：節點接腳名稱不同時會停下來，並說是哪一條線。
- `GLOW`、`LUX`、`sky()`、曝光範圍：亮度是照真實數值估的，沒有看過實際畫面，要用眼睛調。
- 帶 `ShibuyaKit` 標籤的物件會在 `build_level()` 重跑時被換掉。手動加的東西不要用這個標籤。

## 工作方式

- 每次改動後拍照、看圖、和真實澀谷的照片比較，再決定下一步。沒看過畫面就不要說「很逼真」。
- 幀數用 `stat unit`、`stat gpu` 在 1080p 實測，並寫下當時的設定。沒有量過就說沒有量過。
- 動大範圍前先存檔。資源只放在 `/Game/Shibuya`。
- 下載或購買素材前先問使用者，並說明價格、授權和大小。

## 第一階段的完成標準

- 從大門走到約 100 m 處，不會穿牆、掉落或卡住；門口可以走進店裡。
- 沒有缺材質、浮空、閃爍的表面；招牌文字方向正確。
- 白天和夜晚（`s.time_of_day('night')`）曝光都自然。
- 1080p、DLSS 或 TSR 開啟時，先求穩定 30 FPS，再試 60；達不到就說明瓶頸在哪裡。

## 接下來依序做

1. **光線與曝光**：影響最大。調太陽角度、天空、反射、店內燈光。
2. **建築立面**：這是目前最像遊戲的部分。先做大門兩側和視線高度以下，換成有窗框、管線、髒污、接縫的模型；材質優先用 Fab 上的 Megascans。
3. **地面**：加入接縫、修補、污漬、積水的變化，避免重複圖案。
4. **人物**：網頁版的人沒有轉過來。用 MetaHuman 做日本人長相的路人與店員。店員位置在 `rooms.json` 的 `staff`。
5. **自動門、聲音、車輛**：門是 `Door_*` 物件，目前固定打開。真實日本車款多半要購買，先問使用者。

網頁版原始碼在 GitHub `steven77777778/steven`，分支 `claude/exciting-cannon-rhihx2`，資料夾 `shibuya-immersive/`。窗戶、夜間燈光和天氣的做法在 `src/engine/shaders.ts`；轉檔程式在 `tools/ue/`。
