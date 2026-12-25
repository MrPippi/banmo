# 版模 banmo

工地有板模，網站有版模。

免費繁體中文網頁模板，給台灣的小店家、工作室和網頁新手使用。模板是純 HTML + CSS，下載、解壓縮、改文字就能用。

目前開發中，共有 50 款模板，圖片都還是占位圖。想新增模板，請看 [docs/ADDING-A-TEMPLATE.md](docs/ADDING-A-TEMPLATE.md)。

## 開發

需要 Node.js 24。

| 指令 | 用途 |
|---|---|
| `npm install` | 安裝套件 |
| `npm run dev` | 啟動開發伺服器 |
| `npm run check` | 檢查所有模板，不產生檔案 |
| `npm test` | 執行單元測試 |
| `npm run test:templates` | 以 Edge、Firefox 測試每款模板；加上 `-- -g "<代號> "` 只測一款 |
| `npm run images -- <代號>` | 產生缺少的占位圖，重新截取縮圖 |
| `npm run test:routes` | 建置並測試路由 |
| `npm run e2e` | 建置並以 Edge、Firefox、WebKit 執行端對端測試 |
| `npm run preview` | 以 Cloudflare 的路由規則在本機預覽 |

第一次執行端對端測試前，先用 `npx playwright install firefox webkit` 下載瀏覽器。Edge 使用電腦上已安裝的版本。

架構說明見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 授權

程式碼採 [MIT 授權](LICENSE)。圖片與字型不在 MIT 範圍內，來源和授權會記錄在各模板的 `template.json`。

`src/assets/` 的標語和 Logo，以及用它們拼成的 `public/og.png`，由 [Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC) Black 轉成外框，字型採 [SIL Open Font License 1.1](https://openfontlicense.org/)。
