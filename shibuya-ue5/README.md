# 澀谷中心街 UE5 素材包

Unreal Engine 5.8 的匯入腳本、專案設定和交接說明（`CLAUDE.md`）。

模型和貼圖（`SourceAssets/`，約 290 MB）不放在 repo 裡，可以從網頁版專案重新產生：

```
cd shibuya-immersive
npm install
node tools/ue/lights.mjs lights.json
python tools/ue/export.py . lights.json ../shibuya-ue5/SourceAssets     # 需要 numpy、Pillow
```

檢查工具也在 `shibuya-immersive/tools/ue/`：

| 程式 | 用途 |
|---|---|
| `check.py` | 在 Blender 打開匯出的檔案並算圖 |
| `test_kit.py` | 用替身模組執行匯入腳本，核對 API 名稱、參數型別和擺放位置 |
| `test_shaders.py` | 編譯並執行材質節點的 HLSL |

匯入腳本還沒有在真的 Unreal 裡執行過。
