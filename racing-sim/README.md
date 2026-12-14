# EIFEL GP SIM — 寫實開輪方程式賽車模擬器

以 **Three.js r187（ES Modules）+ Vite** 製作的瀏覽器賽車模擬器。
賽道以德國紐柏林 GP 賽道（約 5.1 km）為原型，車輛為約 1000 hp、798 kg 的後驅開輪方程式賽車。
物理以固定 120 Hz 步長運算（與畫面更新分離），轉向不足 / 轉向過度完全由輪胎、重量轉移與空氣力學自然產生。

> 本專案不包含任何真實 F1、車隊或贊助商商標；車輛塗裝、車號、輪胎字樣皆為虛構的通用設計。

---

## 1. 檔案結構

```
racing-sim/
├─ index.html                 進入點（載入畫面、HUD 容器）
├─ package.json               依賴：three 0.187.0、vite
├─ vite.config.js             appType 'mpa'（缺少的素材回傳 404，不會被誤判為 HTML）
├─ README.md
├─ tools/
│  └─ physics-test.mjs        無頭物理測試（加速、極速、煞車、定圓、自動駕駛飛行圈）
├─ public/assets/             ← 素材放這裡（見第 3 節），網址為 /assets/...
│  ├─ car/  trees/  props/  hdri/
│  └─ textures/asphalt/ grass/ gravel/ kerb/ metal/
└─ src/
   ├─ main.js                 啟動流程、固定步長主迴圈、按鍵事件
   ├─ config.js               ★ 所有物理與畫質參數集中於此
   ├─ styles.css              HUD / 載入畫面樣式
   ├─ core/
   │  ├─ AssetManager.js      載入 .glb / PBR 貼圖 / HDRI；驗證檔頭；缺檔時改用程序化備用並列出清單
   │  ├─ ProceduralTextures.js 程序化噪聲 PBR 貼圖（albedo/normal/roughness/AO/displacement）
   │  ├─ Noise.js             Perlin / Worley / 亂數
   │  ├─ MathUtil.js          數學工具、圈速格式
   │  ├─ GeometryUtil.js      放樣、掃掠、合併等幾何工具
   │  └─ Input.js             鍵盤 + Gamepad API（類比輸入、死區、曲線）
   ├─ track/
   │  ├─ TrackData.js         中心線原型資料（MIT 授權來源，見第 9 節）
   │  ├─ Track.js             樣條、高程（約 60 m 高差）、外傾、路緣、緩衝區、地面查詢
   │  ├─ TrackMeshes.js       細分路面、路緣石、碎石、草地、地形網格
   │  ├─ SurfaceMaterials.js  地面 PBR 材質 + 胎痕、修補、裂紋、接縫、標線著色器
   │  ├─ Barriers.js          雙層 W 型 Armco 護欄、立柱、輪胎牆
   │  ├─ Signage.js           300 / 200 / 100 m 煞車標示牌（自動偵測長直道後的重煞彎）
   │  ├─ Grandstands.js       看台
   │  ├─ ProceduralTrees.js   缺樹木模型時的程序化雲杉 / 山毛櫸
   │  └─ Vegetation.js        InstancedMesh + 分格 LOD + 遠景公告板（impostor）
   ├─ vehicle/
   │  ├─ Tire.js              簡化 Pacejka（組合滑移、負載敏感度）
   │  ├─ Powertrain.js        引擎扭力曲線、8 速序列式變速箱、離合器、斷油限轉
   │  ├─ Vehicle.js           剛體 + 四輪懸吊、重量轉移、空力、LSD、TC/ABS、碰撞
   │  ├─ ProceduralCar.js     缺 car.glb 時的截面放樣開輪車（含駕駛、方向盤、Halo）
   │  └─ CarVisual.js         模型對齊、車輪轉向/旋轉/懸吊行程、方向盤與儀表
   ├─ render/
   │  ├─ RenderContext.js     渲染器、HDRI / 程序化天空、太陽、CSM 陰影、材質註冊
   │  ├─ Atmosphere.js        高度霧 + 空氣透視 + Mie 散射（取代 three 的 fog chunk）
   │  ├─ PostFX.js            GTAO、速度動態模糊、Bloom、ACES、調色、暗角、SMAA
   │  ├─ Shaders.js           動態模糊 / 調色著色器
   │  └─ DetailCuller.js      細節物件距離剔除（減少主畫面與陰影繪製量）
   ├─ camera/CameraRig.js     追車（彈簧）、T-cam、座艙；動態 FOV；Perlin 震動
   ├─ game/LapTimer.js        計圈、分段、即時差距、賽道界線判定、最佳圈存檔
   ├─ ui/HUD.js               速度、檔位、換檔燈、圈速、小地圖、遙測、說明
   └─ audio/EngineAudio.js    Web Audio 合成引擎聲、胎噪、風切、路緣震動
```

---

## 2. 安裝與執行

需求：Node.js 18 以上、支援 WebGL 2 的瀏覽器（建議 Chrome / Edge / Firefox 最新版、獨立顯示卡）。

```bash
cd racing-sim
npm install
npm run dev          # 開發伺服器 http://localhost:5173
npm run build        # 打包到 dist/
npm run preview      # 預覽打包結果 http://localhost:4173
npm run test:physics # 物理數值測試（不需瀏覽器）
```

載入完成後按任意鍵或點擊畫面開始。
**沒有任何素材也能執行**：缺少的檔案會改用程序化備用，並在瀏覽器 console 與載入畫面列出缺少清單。

---

## 3. 素材放置規格

所有素材放在 `public/assets/`（瀏覽器網址為 `/assets/...`）。

| 路徑 | 說明 | 缺檔時的備用方案 |
|---|---|---|
| `car/car.glb` | 開輪賽車模型 | 截面放樣的程序化開輪車 |
| `trees/*.glb` | 樹木模型（可多個） | 程序化雲杉 ×2、山毛櫸 |
| `props/armco.glb` | 單段護欄（選用） | W 型截面沿賽道掃掠 |
| `props/grandstand.glb` | 看台（選用，正面朝 +Z） | 程序化看台 |
| `props/tyre.glb` | 輪胎牆用輪胎（選用） | 旋轉截面輪胎 |
| `textures/<組>/albedo.jpg` | 基本色（sRGB） | 程序化噪聲貼圖 |
| `textures/<組>/normal.jpg` | 法線（預設 OpenGL / +Y） | 由程序化高度推導 |
| `textures/<組>/roughness.jpg` | 粗糙度 | 程序化 |
| `textures/<組>/ao.jpg` | 環境遮蔽 | 程序化凹處遮蔽 |
| `textures/<組>/displacement.jpg` | 高度 / 位移 | 程序化 |
| `hdri/sky.hdr` | 等距長方 HDR 天空（Radiance .hdr） | 程序化大氣天空（Preetham + 雲層） |

- 貼圖組 `<組>`：`asphalt`、`grass`、`gravel`、`kerb`、`metal`。
- 副檔名依序嘗試 `jpg`、`png`、`webp`。每張貼圖單獨判斷，缺哪張就只補哪張。
- 若法線貼圖是 DirectX 格式（-Y），請把 `config.js` 的 `assets.normalMapConvention` 改成 `'DX'`。
- 各組貼圖在世界中的平鋪尺寸與位移強度見 `config.js` 的 `assets.tileSize`、`assets.displacementScale`。
- 瀏覽器無法列出資料夾內容，所以樹木模型的檔名會依序嘗試：
  1. `trees/manifest.json`（例如 `["spruce.glb", "beech.glb"]`）；
  2. `tree_01.glb` 至 `tree_06.glb`。

### 模型慣例

- **車輛**：glTF 慣例為 +Y 向上、+Z 向前。
  - 車頭朝 −Z 時，程式會由輪胎位置自動偵測並轉向；也可以把 `config.js` 的 `assets.carYawDeg` 設為 `180`。
  - 輪胎節點名稱含 `FL / FR / RL / RR`，或 `front_left` 之類的字樣時，會自動綁定轉向、旋轉與懸吊行程，並依軸距（3.6 m）自動縮放。
  - 找不到輪胎節點時，改以 `assets.carTargetLength` 縮放。
  - 名稱含 `steering` / `wheel_steer`、`halo`、`helmet` 的節點會被辨識。模型沒有方向盤或 Halo 時，自動補上程序化版本（座艙視角需要）。
- **樹木**：原點在樹幹底部，單位公尺。程式會自動產生遠景公告板（impostor）。
- 支援 Draco、Meshopt、KTX2 壓縮的 glb。Draco 與 KTX2 解碼器預設從 CDN 載入，可在 `config.js` 改成本地路徑。

### 進階：`assets/manifest.json`（選用）

想使用不同檔名時可以建立此檔，例如：

```json
{
  "car": "car/my_open_wheeler.glb",
  "trees": ["trees/pine_a.glb", "trees/pine_b.glb", "trees/oak.glb"],
  "props": { "armco": "props/guardrail.glb", "tyre": "props/tire.glb" },
  "hdri": "hdri/kloofendal_overcast_2k.hdr",
  "textures": {
    "asphalt": { "albedo": "textures/asphalt/Asphalt025C_2K_Color.jpg", "normal": "textures/asphalt/Asphalt025C_2K_NormalGL.jpg" }
  }
}
```

---

## 4. 素材下載建議

建議使用 CC0 或允許商用的素材，並自行確認授權。

| 素材 | 建議來源 | 搜尋關鍵字 / 說明 |
|---|---|---|
| HDRI 天空 | [Poly Haven](https://polyhaven.com/hdris)（CC0） | 晴天、有清楚太陽的戶外 HDRI，例如 *kloofendal*、*sunflowers*。下載 2K 或 4K 的 `.hdr`，改名為 `sky.hdr`。程式會自動偵測 HDRI 中的太陽方向並對齊方向光與陰影。 |
| 柏油 | [ambientCG](https://ambientcg.com)（CC0） / Poly Haven | Asphalt（如 Asphalt025C）、*asphalt_02*。下載 2K JPG，把 Color / NormalGL / Roughness / AmbientOcclusion / Displacement 改名為 albedo / normal / roughness / ao / displacement。 |
| 草地 | ambientCG / Poly Haven | Grass（如 Grass004）、*aerial_grass_rock* |
| 碎石 | ambientCG / Poly Haven | Gravel（如 Gravel022）、*gravel_floor* |
| 路緣石 | ambientCG | Paint / Concrete 類（紅白條紋由著色器繪製，只取表面細節） |
| 金屬（護欄） | ambientCG | Metal（如 Metal032）或 Galvanized |
| 車輛 | [Sketchfab](https://sketchfab.com)（篩選 CC0 / CC-BY、可下載） | "open wheel race car"、"formula car"。請避開帶有真實車隊或贊助商標誌的模型。 |
| 樹木 | Poly Haven Models、Sketchfab CC0、Quaternius（CC0） | "spruce"、"pine"、"beech"。建議每棵三角形少於 1 萬，太高會影響效能。 |
| 護欄 / 輪胎 / 看台 | Sketchfab CC0 / CC-BY | "guardrail"、"armco"、"tire stack"、"grandstand" |

---

## 5. 操作

### 鍵盤

| 按鍵 | 功能 |
|---|---|
| W / ↑ | 油門（鍵盤為漸進類比） |
| S / ↓ | 煞車 |
| A D / ← → | 轉向（依車速自動限制鍵盤轉向量） |
| E 或 Shift | 升檔 |
| Q | 降檔（低速可降到 N / R） |
| C | 切換視角：追車 → T-cam → 座艙 |
| R | 重置回賽道 |
| T / Y / U | 自動換檔 / 循跡控制 / ABS 開關 |
| [ ] | 調整時間（僅程序化天空時；使用 HDRI 時太陽方向由 HDRI 決定） |
| G | 循環切換畫質（ultra → high → medium → low） |
| I | 遙測面板（輪荷、滑移率、滑移角、行程、空力、繪製量） |
| M | 靜音 |
| P / Esc | 暫停 |
| H | 顯示 / 隱藏說明 |

### 手把（Gamepad API 標準配置）

| 按鍵 | 功能 |
|---|---|
| 左搖桿 | 轉向（類比） |
| RT / LT | 油門 / 煞車（類比） |
| A、RB / X、LB | 升檔 / 降檔 |
| Y | 切換視角 |
| B | 遙測 |
| View / Menu | 重置 / 暫停 |

搖桿死區、轉向反應曲線（steerGamma）與靈敏度見 `config.js` 的 `input.gamepad`。

---

## 6. 網址參數

| 參數 | 範例 | 說明 |
|---|---|---|
| `quality` | `?quality=medium` | 起始畫質：`ultra` / `high` / `medium` / `low` |
| `camera` | `?camera=cockpit` | 起始視角：`chase` / `tcam` / `cockpit` |
| `autoshift` | `?autoshift=1` | 自動換檔 |
| `time` | `?time=18.5` | 程序化天空的時間（小時） |
| `mute` | `?mute=1` | 關閉聲音 |
| `autostart` | `?autostart` | 載入後直接開始（不等按鍵） |

---

## 7. 設定（`src/config.js`）

所有參數都集中在這個檔案，各區塊都有中文註解。

- **`quality.presets`**：各級畫質的設定。
  - 像素比例、陰影貼圖解析度與 CSM 串接數；
  - GTAO 取樣、動態模糊取樣、Bloom、SMAA；
  - 樹木數量與 LOD 距離、細節顯示距離。
- **`render` / `lighting` / `atmosphere` / `post`**：曝光與 ACES 色調映射、太陽強度、HDRI 旋轉、時間與緯度、霧密度與空氣透視、Bloom、調色、暗角。
- **`track`**：路寬、路緣、緩衝區、高程與外傾、路面起伏、分段。
- **`vehicle`**：
  - 質量、慣量、重心、軸距；
  - 懸吊（彈簧、阻尼、防傾桿）；
  - 空力（CdA、ClA、前後 40/60 分配、離地高度敏感度）；
  - 輪胎（峰值摩擦、峰值滑移、Pacejka 形狀、負載敏感度）；
  - 引擎扭力曲線、齒比、差速器、煞車、轉向。
- **`assists` / `input` / `camera` / `hud` / `audio`**：輔助系統、輸入、FOV 70°→85°（300 km/h）、震動、音量。

---

## 8. 技術摘要

### 物理（固定 120 Hz，每步 4 個子步）

- **剛體**：6 自由度車身。每輪以射線測量懸吊長度，含彈簧、漸進式阻尼、緩衝塊與防傾桿。縱向與橫向重量轉移由懸吊力自然產生。
- **輪胎**：
  - 簡化 Pacejka 魔術公式（B 依峰值滑移自動求解）；
  - 每輪計算滑移率與滑移角，以橢圓組合滑移；
  - 負載敏感度讓重量轉移改變轉向特性。
- **空力**：下壓力與阻力 ∝ v²，前後 40/60，作用在前後軸。前端離地過高時下壓力降低。
- **傳動系**：
  - 扭力曲線（峰值約 1000 hp）、8 速序列式、換檔斷扭、限轉斷油；
  - 起步離合器滑動；
  - 限滑差速器（預載、動力/滑行鎖定、黏性）；
  - 隱式車輪角速度積分（剛性輪胎穩定）。
- **輔助**：TC（目標滑移率積分器）、ABS（每輪）、自動換檔，皆可關閉。
- **碰撞**：車體輪廓點對護欄的衝量、車底與地面刮擦、翻車或卡住時自動重置。

`npm run test:physics` 的參考結果（皆為本專案模型的數值，非真實車隊資料）：

| 項目 | 結果 |
|---|---|
| 0–100 / 0–200 / 0–300 km/h | 2.49 s / 4.63 s / 9.40 s |
| 極速 | 約 332 km/h（下壓力約 25 kN） |
| 煞車 200→0 / 300→0 | 57.6 m / 99.9 m，最大約 4.6 G |
| 定圓橫向 G | 100 km/h 約 2.0 G；220 km/h 約 3.3 G |
| 保守自動駕駛飛行圈 | 約 1:49（0 次重置） |
| 物理耗時 | 每模擬秒約 7 ms |

### 渲染

- **光照**：物理正確光照，ACES Filmic 色調映射，sRGB 輸出。
- **環境光與太陽**：
  - 有 HDRI 時，以 PMREM 產生環境光，並分析 HDRI 最亮區域取得太陽方向與顏色，讓方向光與 HDRI 一致；環境光使用削峰版本，避免太陽被照兩次。
  - 沒有 HDRI 時，使用程序化大氣天空，依時間與緯度計算太陽位置。
- **陰影**：Cascaded Shadow Maps（ultra/high 為 4 串接、4096²），PCF 柔和陰影。
- **後處理**：GTAO 環境遮蔽、速度動態模糊（以深度重投影，車身遮罩不模糊）、Bloom（軟膝門檻，只取超過門檻的能量）、色彩分級、暗角、底片顆粒、SMAA。
- **大氣**：高度指數霧加波長相關消光（空氣透視，遠景偏藍）。霧色取自環境天空，太陽方向加上 Mie 散射。
- **植被**：InstancedMesh、分格 LOD，遠景使用公告板 impostor。
- **細節剔除**：立柱、輪胎牆、看台座椅超過 `detailDistance` 就不繪製（同時減少陰影繪製量）。

### 效能建議（目標 1440p / 60 FPS）

- 預設為 `high`。中階顯示卡請用 `?quality=medium`；內顯或筆電請用 `low`。
- 若 GPU 是瓶頸，可降低 `render.maxDevicePixelRatio` 或預設的 `pixelRatio`。陰影解析度與串接數也是主要成本。
- 外部樹木模型的三角形數量會直接乘上樹木數量（`treeCount`），請選用低多邊形模型。

---

## 9. 授權與致謝

- 程式碼：本專案原創。
- 賽道中心線幾何：[bacinger/f1-circuits](https://github.com/bacinger/f1-circuits)，MIT License，© Tomislav Bacinger。只取幾何形狀；高程、外傾、路緣與緩衝區為本專案依實地特徵設計的近似值。
- [three.js](https://threejs.org)：MIT License。
- 使用者自行下載的素材依各自授權（Poly Haven / ambientCG 為 CC0；Sketchfab 依各模型標示）。
- 名稱「EIFEL GP SIM」、車號與塗裝皆為虛構，與任何真實車隊、賽事或品牌無關。

---

## 10. 已知限制

- 沒有 AI 對手與多人連線。
- 鍵盤轉向為數位輸入，模擬器已做漸進與車速限制；精細操控建議使用手把或方向盤（Gamepad API）。
- 程序化備用素材只為「缺檔仍可執行」而設計。要達到最佳畫面，請依第 3、4 節放入真實 PBR 貼圖、HDRI 與 glb 模型。
