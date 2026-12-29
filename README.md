# コトノハ Kotonoha

從五十音到 N1 的日語學習網站。生活日語與 JLPT 並重，附分級閱讀、近代文學與每日更新的日本時事。

## 每天自動更新
`.github/workflows/news.yml` 每天台灣時間約 04:37 執行，把結果存進 `data/`，GitHub Pages 隨即更新。
要立刻更新：Actions → 每日時事與閱讀素材 → Run workflow。

| 來源 | 存什麼 | 授權 |
|---|---|---|
| NHK | 只有標題與連結 | 內文有著作權，請到 NHK 閱讀 |
| 首相官邸、デジタル庁 | 全文節錄 | 公共データ利用規約（第1.0版） |
| Global Voices 日本語 | 全文節錄 | CC BY 3.0 |
| ウィキペディア日本語版 | 熱門條目導言 | CC BY-SA 4.0 |
| 青空文庫 | 近代短篇 | 著作權已過期 |
| JMdict | 字表外的英文釋義 | CC BY-SA（EDRDG） |

## 分級時事
每週六凌晨由 `.github/workflows/weekly.yml` 自動改寫，每級最多兩篇。使用開源模型 Gemma 4 26B，在 GitHub 的伺服器上執行，不需金鑰，也不用任何付費額度。
要立刻執行：Actions → 每週分級時事 → Run workflow（約 1–2 小時）。
`content/levels/日期.json` 是依新聞改寫的 N5–N1 文章，附生詞、慣用語、文法、口語說法和理解題。寫法見 `content/levels/寫作規則.md`。
`scripts/build_levels.py` 會檢查難度，超出等級的文章不會上線。網站只顯示與目前級別相同的內容。

## 自己加內容
- 分級讀物：編輯 `content/readings.txt`，格式寫在檔案開頭，標音會自動產生。
- 文學作品：編輯 `content/aozora.json`，填青空文庫的 XHTML 網址。
- 標準語與口語：編輯 `content/register.txt`，每行一組。
- 補中文釋義：編輯 `content/glossary.json`。

學習進度存在瀏覽器，換裝置請用頁尾的匯出／匯入。
