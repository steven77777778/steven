# Shibuya for Unity 6.7

澀谷的 Unity（HDRP）版本：可以走進去的商店、人群、日本車款、山手線電車、日夜與雨天、環境聲音。安裝請看 [安裝教學.md](安裝教學.md)，製作說明在 [CLAUDE.md](CLAUDE.md)。

模型、貼圖和擺放清單不在這個資料夾：城市由 `shibuya-immersive/tools/unity/export.py` 產生（`shibuya-unity-kit.zip`），人和車由 `people.sh` 下載後在電腦上轉換。

不需要 Unity 的檢查（在 `shibuya-immersive/tools/unity/`）：

- `check_kit.py`：三角形朝向、貼圖方向、每個物件的位置
- `test_shader.py`：用微軟的編譯器編譯著色器變體
- `look.py`：用 Blender 從轉好的檔案算圖
- `scripts/`：用 Unity 公開的原始碼檢查所有 C# 腳本（`dotnet run -- <UnityCsReference> <Graphics> <Assets/Shibuya> [player]`）

## 素材

| 內容 | 來源 | 授權 |
| --- | --- | --- |
| 人物身體、骨架、動作 | Microsoft Rocketbox Avatar Library | MIT（© Microsoft Corporation） |
| 天空 `kloofendal_48d_partly_cloudy_puresky`、`overcast_soil_puresky`，街道與室內材質、部分家具與植物 | [Poly Haven](https://polyhaven.com) | CC0 |
| 部分商品與鞋子的掃描模型 | Google Scanned Objects（© Google Research） | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，已減面並重新打包貼圖 |
| 聲音 | `shibuya-immersive/tools/unity/sound.py` 自行計算產生 | 本專案 |

汽車與電車依公開尺寸自行建模，非原廠資料；車名與品牌屬各公司所有，本專案與其無關。店名、招牌與包裝皆為虛構。
