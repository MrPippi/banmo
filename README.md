# 版模 banmo

工地有板模，網站有版模。

免費繁體中文網頁模板，給台灣的小店家、工作室和網頁新手使用。模板是純 HTML + CSS，下載、解壓縮、改文字就能用。

目前開發中，尚未提供模板下載。

## 開發

需要 Node.js 24。

| 指令 | 用途 |
|---|---|
| `npm install` | 安裝套件 |
| `npm run dev` | 啟動開發伺服器 |
| `npm run check` | 檢查所有模板，不產生檔案 |
| `npm test` | 執行單元測試 |
| `npm run test:routes` | 建置並測試路由 |
| `npm run preview` | 以 Cloudflare 的路由規則在本機預覽 |

架構說明見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 授權

程式碼採 [MIT 授權](LICENSE)。圖片與字型不在 MIT 範圍內，來源和授權會記錄在各模板的 `template.json`。
