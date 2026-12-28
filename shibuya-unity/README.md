# Shibuya for Unity 6.7

澀谷的 Unity（HDRP）版本。安裝請看 [安裝教學.md](安裝教學.md)，製作說明在 [CLAUDE.md](CLAUDE.md)。

模型、貼圖和擺放清單（約 290 MB）不在這個資料夾，由 `shibuya-immersive/tools/unity/export.py` 產生，完整版在 `shibuya-unity-kit.zip`。

不需要 Unity 的檢查（在 `shibuya-immersive/tools/unity/`）：

- `check_kit.py`：三角形朝向、貼圖方向、每個物件的位置
- `test_shader.py`：用微軟的編譯器編譯所有著色器變體
- `look.py`：用 Blender 從轉好的檔案算圖
- `scripts/`：用 Unity 公開的原始碼檢查所有 C# 腳本（`dotnet run -- <UnityCsReference> <Graphics> <Assets/Shibuya> [player]`）
