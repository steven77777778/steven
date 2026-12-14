# Eifelring GP — F1 模擬器

以瀏覽器執行的 F1 賽車模擬器（Three.js / WebGL）。賽道為原創佈局，靈感來自紐柏林 GP 賽道。

## 執行
需要以本機 HTTP 伺服器開啟（ES module）：

```
cd f1-sim
python3 -m http.server 8000
# 開啟 http://localhost:8000
```

## 操作
- W / ↑：油門　S / ↓：煞車　A D / ← →：轉向
- E / Shift：升檔　Q / Ctrl：降檔（預設自動換檔）
- C 或 1–5：切換視角（T-Cam、座艙、追尾、遠距追尾、轉播）
- F / 空白鍵：DRS　R：重置車輛　T：時間流動　H：隱藏 HUD　Esc / P：選單
- 支援手把與觸控

## 特色
- 高度落差、紅白路緣石、100/200/300 煞車標示牌、W 型護欄、輪胎牆、捕捉網、森林
- 四輪車輛動力學：Pacejka 輪胎、下壓力與阻力、荷重轉移、摩擦橢圓、轉向不足/過度、TC/ABS
- PBR 材質、動態太陽與天空、CSM 即時陰影、IBL 環境光
- 後處理：Bloom、速度模糊、色差、ACES 色調映射、調色、SMAA
- 高速動態 FOV、輕微鏡頭震動
