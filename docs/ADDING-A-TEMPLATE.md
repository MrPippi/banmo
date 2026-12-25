# 新增模板

新增一款模板只需要在 `templates/` 加一個資料夾，不必改網站的程式。

## 步驟

1. 建立 `templates/<代號>/`。代號只用小寫英文、數字和連字號，會直接成為網址。
2. 寫 `site/index.html` 和 `site/css/style.css`。可以參考 `templates/corner-diner/`。
3. 寫 `template.json`。
4. 執行 `npm run images -- <代號> --color "#8fa59c"`，自動產生占位圖和縮圖 `cover.webp`。
5. 執行 `npm run check`，再執行 `npm run test:templates -- -g "<代號> "`，直到全部通過。
6. 執行 `npm run dev` 看成果。

占位圖上的字會避開被裁切和被蓋住的地方。版面改很多時，執行 `npm run images -- <代號> --redraw` 重新擺放，顏色不變。占位圖存檔時帶有記號，換上的照片沒有，所以照片不會被重畫。

已經存在的圖片不會被 `npm run images` 覆蓋。換上正式照片後再執行一次，就會重新截取縮圖。改了 `alt` 文字，也用 `--redraw` 更新占位圖上的字。

## template.json

```json
{
  "name": "街角小館",
  "summary": "給小餐館、麵店和咖啡店的一頁式網站，菜單與營業時間一眼就看到。",
  "category": "餐飲小吃",
  "industry": "餐廳／小店家",
  "sections": ["店名與主圖", "關於我們", "招牌料理"],
  "publishedAt": "2026-12-25",
  "assets": [
    { "files": ["images/hero.jpg"], "type": "image", "author": "版模", "source": "self", "license": "CC0-1.0" }
  ]
}
```

- `summary` 最多 60 字。
- `category` 是首頁的分類，盡量沿用現有的：餐飲小吃、烘焙與農產、美容保養、診所與健康、教室與運動、住宿與旅遊、居家服務、選物與手作、工作室與專業。
- `site/` 裡每個圖片和字型檔都要在 `assets` 登記一次。
- 完整欄位說明見 [ARCHITECTURE.md](ARCHITECTURE.md) 第 4 節。

## HTML

使用者多半是第一次改網頁，HTML 要簡單到能照著註解改：

- 每個該換的地方，上面都有一行 `<!-- 【修改】… -->`，說明要換什麼、建議字數或圖片尺寸。
- 同一項資料出現多次時，寫成 `【修改】電話（共 3 處，這是第 2 處）`。同一行有兩處時寫 `這是第 2、3 處`。次數由測試核對。
- 用 `<!-- ========== 區塊名稱 ========== -->` 分隔區塊，整段刪掉也不會破版。
- 項目清單（菜單、課程、價目）一行或一小段 `<li>` 就是一項，複製就能增加。
- class 用看得懂的短英文，每個元素最多兩個，不用行內 `style`。
- 只用一個 `<h1>`，標題層級不跳號。圖片要有 `alt`、`width`、`height`。
- `<main>` 裡、聯絡區塊的前面放手機聯絡列 `<nav class="quick" aria-label="快速聯絡">`，兩個連結：打電話或 LINE，加上地圖或 LINE。用 `position: sticky` 貼在畫面底部，只在手機斷點以下顯示，捲到聯絡區塊就會讓開。寫法看 `corner-diner`，外觀用該款的顏色和形狀。

## CSS

- 最上面是 `:root`，標示「【修改】」，每個顏色旁邊用中文寫它用在哪裡。
- 斷點以外的版面設定放在後面，用中文註解分段。
- 只用系統字型，不下載字型檔：
  - 黑體：`"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", "Noto Sans CJK TC", system-ui, sans-serif`
  - 明體（只適合大標題）：`"Songti TC", "Noto Serif TC", "Noto Serif CJK TC", "PMingLiU", serif`
- 不用等寬字型。數字要對齊時用 `font-variant-numeric: tabular-nums`。
- 按鈕和連結要有 `:hover`、`:active`、`:focus-visible` 的樣子，變化時間寫在 `--move`。
- 動畫寫在最後一段，整段包在 `@media (prefers-reduced-motion: no-preference)`，刪掉後版面不變：
  - 每款一個招牌動作，從該行業真實的動作出發，例如燈籠依序亮起、琴鍵依序按下。
  - 只動 `transform`、`opacity`、`clip-path`、`filter`。
  - 播放途中頁面不能變寬。會轉動或放大到畫面外時，在外層加 `overflow-x: clip`。
  - 自動播放的動畫在 5 秒內停下，不能無限循環。沒有 JavaScript 就沒有暫停按鈕，一直動會干擾閱讀。
  - 跟著捲動的動畫用 `@supports (animation-timeline: view())` 包起來，不支援的瀏覽器直接顯示內容。
- 不能用 JavaScript、表單、`<iframe>`、外部資源。

## 圖片

- 用了直排文字（`writing-mode`）的區塊要寫明寬度，例如 `grid-template-columns: minmax(0, 1fr)`。不然 iPhone 從橫的轉成直的，畫面會維持原本的寬度。做完用 `npx playwright test --config playwright.templates.config.ts --project webkit -g "<代號> "` 檢查。
- 圖片用 `<img>` 放在 `site/images/`，檔名依用途取，例如 `hero.jpg`。使用者用同檔名覆蓋就能換圖，所以一律用 JPG。
- 尺寸從這幾種選：1600×900、1200×800、800×600、800×800、800×1000。
- CSS 設 `object-fit: cover`，換上不同比例的照片也不會變形。
- 圖示和圖案用 CSS 或寫在 HTML 裡的 `<svg>` 畫。
- 分頁圖示放在 `images/icon.svg`，`viewBox="0 0 64 64"`，用該行業的代表物件，形狀要粗，縮到 16px 仍看得出來。`<head>` 加 `<link rel="icon" href="images/icon.svg" type="image/svg+xml">`，並在 `assets` 登記。

## 範例內容

- 店名、地址、人物都是虛構的。路名用店名編一個，不用「中正路」這種真的存在的路。電話用 `02-0000-0000` 這種一看就知道是假的號碼（02、04 區碼後面 8 碼，其他區碼 7 碼，例如 `07-000-0000`），信箱用 `example.com`。
- 內容要完整，像真的在營業：完整的價目、時間和注意事項，不用「這裡放文字」。
- 電話區碼和地址的縣市相符，全頁同一支。不寫會過期的日期，改寫「每月第二個週日」。
- 不用真實的學校、醫院、品牌名稱。
- 不寫評價、得獎、媒體報導、客戶數量這類無法證實的內容。
- 醫療、美容、食品和按摩不寫療效、不保證效果，也不寫「第一」「最好」。

## 設計

- 每款模板從那個行業真實存在的東西出發，例如招牌、價目表、門診表、視力表，再把它變成版面。
- 和現有模板的版面、配色要明顯不同。
- 第一個畫面在手機和桌面都要看得到店名、賣什麼，以及一個電話、LINE 或地圖連結。
- 標題最多兩行，內文至少 16px，文字和底色對比至少 4.5:1。
- 手機上每個連結至少 44×44px；整頁高度（390px 寬）不超過 6000px，重複的資訊併成一列。
- 不用漸層、陰影、毛玻璃、紫色系配色、標題上方的小標籤、01／02／03 編號、細分隔線、圖示加三欄卡片。
