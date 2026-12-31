# 版模架構

> 狀態：已定案（2026-12-24）。
> 套件版本與 Cloudflare 資訊於 2026-12-24 查證。

「版模」是免費繁體中文網頁模板網站，給台灣的小店家、工作室和網頁新手使用。使用者預覽模板、下載 ZIP，解壓縮後改文字就能用。

品牌概念：「工地有板模，網站有版模。」網站外殼採工地風格，模板依各行業設計。

## 目標與範圍

**必須做到**

- 網站外殼是靜態網站，部署到 Cloudflare。
- 模板是純 HTML + CSS，不需建置，解壓縮後直接打開 `index.html` 就能看。
- 頁面有首頁、模板詳情頁、404。
- 新增模板只需加入模板資料夾與資料，不改頁面程式。
- 預覽與 ZIP 來自同一份原始檔。
- 程式碼採 MIT 授權，圖片與字型記錄來源和授權。

**第一版不做**：會員、後台、資料庫、線上編輯器、金流、投稿。架構中不為這些功能預留任何東西。

第一版有 50 款一頁式模板，涵蓋 9 個分類。第一款是餐廳模板「街角小館」，代號 `corner-diner`，本文件以它為例。

## 決策摘要

| 項目 | 決定 | 原因 |
|---|---|---|
| 框架 | Astro 7 靜態輸出 | 元件化樣式、內建欄位驗證 |
| 部署 | Cloudflare Workers Static Assets | 官方建議新的靜態網站使用 |
| 打包 | 一支 Node 腳本，壓縮預覽資料夾 | 預覽與 ZIP 必然同源 |
| 預覽 | iframe | 樣式完全隔離，RWD 斷點正常觸發 |
| 字型 | 第一版只用系統字型 | 不會缺字、離線可用、下載量 0 KB |
| 模板圖片 | 先放占位圖，之後換成自製 Blender 素材 | 授權單純，不依賴圖庫 |
| 程式碼 | 公開 repo `MrPippi/banmo` | 詳情頁的 GitHub 連結需要公開 |
| 網域 | 先用 `workers.dev`，上線階段再綁正式網域 | 不阻擋開發 |

## 1. 技術選型

| 套件 | 查證時版本 | 用途 |
|---|---|---|
| `astro` | 7.5.3 | 產生網站外殼，需要 Node ≥ 22.23.4 |
| `fflate` | 0.8.4 | 壓縮 ZIP |
| `parse5` | 8.1.1 | 檢查模板 HTML |
| `wrangler` | 4.177.0 | 本機預覽與部署 |
| `@playwright/test` | 1.66.1 | 端對端測試 |

單元測試使用 Node 內建的 `node --test`。欄位驗證使用 Astro 內建的 Zod（`astro/zod`），不另外安裝。

**考慮過的方案**

| 方案 | 優點 | 缺點 |
|---|---|---|
| Astro（採用） | 內建欄位驗證、元件化樣式、開發伺服器 | 套件多；2026 年出了 6.0 與 7.0 兩個大版本 |
| Eleventy 3.2.0 | 套件較少、大版本較穩定 | 欄位驗證與樣式隔離要自己處理 |
| 純 Node 腳本 | 沒有框架依賴 | 版面、開發伺服器等全部自己維護 |

模板與打包腳本不依賴 Astro 的頁面功能，日後要換框架，只需重做網站外殼。

**Cloudflare（Workers Paid 方案）**

| 項目 | 限制 |
|---|---|
| 靜態檔請求 | 免費且不限量 |
| 靜態檔數量 | 每個版本 100,000 個 |
| 單檔大小 | 25 MiB |
| 建置時間 | 每月 6,000 分鐘，超過每分鐘 0.005 美元 |
| 同時建置 | 6 個 |

- 不需要 Worker 程式，也不需要 Astro 的 Cloudflare adapter。
- `wrangler.jsonc` 只設定靜態檔目錄 `./dist`、`not_found_handling: "404-page"`，以及分支預覽要求的空白 `previews` 區塊。
- 分支預覽（`wrangler preview`）仍是公開測試版。實測預覽網址會回傳 404 狀態，但不顯示自訂 404 頁；正式站正常。
- Workers Builds 預設 npm 是 10.9.2，因此在 `package.json` 的 `packageManager` 欄位鎖定 npm 版本，並以 `.nvmrc` 指定 Node 24。

設計用量遠低於免費方案上限，付費方案不影響架構。

## 2. 資料夾結構

```
banmo/
├─ src/                          # 網站外殼
│  ├─ content.config.ts          # 讀取 templates/*/template.json
│  ├─ site.config.ts             # 站名、網域、GitHub 網址
│  ├─ assets/                    # 標語與 Logo 的 SVG
│  ├─ layouts/
│  ├─ components/
│  ├─ lib/                       # 網址、排序、預覽縮放
│  ├─ styles/
│  └─ pages/
│     ├─ index.astro
│     ├─ templates/[slug].astro
│     └─ 404.astro
├─ public/                       # 外殼靜態檔：_headers、favicon、分享圖、robots.txt
│  ├─ preview/                   # 腳本產生，不進 Git
│  ├─ downloads/                 # 腳本產生，不進 Git
│  └─ covers/                    # 腳本產生，不進 Git
├─ templates/                    # 模板原始檔，每款一個資料夾
│  └─ corner-diner/
│     ├─ template.json           # 網站用的資料，不進 ZIP
│     ├─ cover.webp              # 列表縮圖，不進 ZIP
│     └─ site/                   # 使用者拿到的檔案
│        ├─ index.html
│        ├─ css/style.css
│        └─ images/
├─ blender/                      # Blender 工作檔，不進 Git
│  └─ corner-diner/
├─ scripts/                      # 檢查與打包
│  ├─ build-templates.mjs
│  ├─ template-images.mjs        # 產生占位圖與縮圖
│  ├─ lib/                       # 欄位規則、檔案檢查、壓縮
│  └─ zip-extras/README.txt      # 每個 ZIP 共用的使用說明
├─ tests/
│  ├─ unit/                      # 檢查與打包腳本
│  ├─ e2e/                       # 網站外殼
│  ├─ templates/                 # 每款模板的版面、無障礙與範例資料
│  └─ routes.test.mjs
├─ docs/
│  ├─ ARCHITECTURE.md
│  └─ ADDING-A-TEMPLATE.md
├─ LICENSE                       # MIT，只涵蓋程式碼
├─ package.json
├─ astro.config.mjs
├─ wrangler.jsonc
├─ .nvmrc
├─ .gitattributes                # 統一換行為 LF，讓本機與雲端產生相同的 ZIP
└─ .gitignore
```

`blender/` 不進 Git，因為 `.blend` 檔案大、無法比對差異。這表示它沒有版本備份，需要自行備份。

## 3. 模板規格

### 必備檔案

| 檔案 | 要求 |
|---|---|
| `template.json` | 符合第 4 節的格式 |
| `cover.webp` | 1200×750，200 KB 以內 |
| `site/index.html` | 含 `<meta charset="utf-8">` 與 `lang="zh-Hant-TW"` |
| `site/css/style.css` | 顏色等設定集中在最上方的 CSS 變數 |
| `site/images/icon.svg` | 分頁圖示；由 `npm run test:templates` 檢查 |

### 命名規則

- 資料夾名稱就是網址代號（slug），只用小寫英文、數字和連字號。
- `site/` 內的檔名也只用小寫英文、數字、連字號和副檔名的點。中文檔名可能在解壓縮時變成亂碼。
- Cloudflare 會區分檔名大小寫，Windows 不會。大小寫不符在本機看不出來，由建置檢查攔截。
- 圖片依用途命名，例如 `hero.jpg`。使用者用同檔名覆蓋就能換圖。

### 離線限制

- 只用相對路徑，不用 `/` 開頭的路徑。
- 不放 `<script>`、行內事件（例如 `onclick`）、表單、`<iframe>`（包含地圖嵌入）、`<meta http-equiv="refresh">`、外部 CSS、外部字型或外部圖片。
- SVG 只能是靜態圖形：不放 `<script>`、事件屬性、`<foreignObject>`、DOCTYPE，編碼用 UTF-8。
- 只能放 `.html`、`.css`、`.txt`、圖片和 `.woff2` 字型檔。
- 可以放外部連結，例如 Google 地圖、LINE 和 `tel:`。

### 修改標示

統一使用「【修改】」。使用者搜尋這三個字，就能逐一找到要改的地方。

```html
<!-- 【修改】店名（共 3 處，這是第 1 處） -->
<h1>街角小館</h1>

<!-- 【修改】主圖：用同檔名覆蓋 images/hero.jpg，建議 1600×900 -->
<img src="images/hero.jpg" alt="店內座位" width="1600" height="900">
```

- 同一項資料出現多次時，註明總數與順序。
- CSS 變數同樣以「【修改】」標示。

### 手機操作與動畫

- 手機上有一條貼在畫面底部的聯絡列（電話、LINE 或地圖），捲到聯絡區塊就讓開。電腦不顯示。
- 手機上每個連結至少 44×44px，整頁高度不超過 6000px。
- 動畫只用 CSS，自動播放的部分 5 秒內停下；系統設定「減少動態效果」時全部關閉。
- 以上由 `npm run test:templates` 檢查，寫法見 [ADDING-A-TEMPLATE.md](ADDING-A-TEMPLATE.md)。

### 圖片位置與 Blender 素材

所有模板先放占位圖，之後以 Blender 算圖替換。占位圖與正式素材使用相同檔名、格式和比例，替換時不必改 HTML 或 CSS。

圖片尺寸從 1600×900、1200×800、800×600、800×800、800×1000 選用。以餐廳模板為例：

| 檔案 | 尺寸 | 比例 | 單檔上限 | 用途 |
|---|---|---|---|---|
| `images/hero.jpg` | 1600×900 | 16:9 | 400 KB | 主圖 |
| `images/about.jpg` | 1200×800 | 3:2 | 250 KB | 店內或店面 |
| `images/dish-1.jpg` 至 `dish-4.jpg` | 800×600 | 4:3 | 150 KB | 招牌料理 |

- 使用 JPG，因為使用者手機照片多半也是 JPG，可以直接同名覆蓋。
- 占位圖是自製的純色圖，標出用途與尺寸，由 `npm run images -- <slug>` 依 `<img>` 的 `alt`、`width`、`height` 產生，文字會避開被裁切和被蓋住的地方。已經存在的圖片不會被覆蓋；加 `--redraw` 時只重畫帶有占位圖記號（EXIF）的檔案。
- `<img>` 都要寫 `width` 與 `height`，CSS 使用 `object-fit: cover`，換上不同比例的照片也不會變形。
- Blender 場景若用到第三方模型、貼圖或 HDRI，只使用 CC0 素材，算圖成品才能登記為自製。
- 主圖在電腦上接近完整顯示；在手機上是直式裁切，只看得到中間約三成寬度，主體要放在正中央。
- 換上正式素材後，再執行一次 `npm run images -- <slug>`，以 1200×750 的視窗大小重新截取 `cover.webp`。
- 正式上線前，占位圖必須全部換掉。

## 4. 模板資料格式

`template.json` 的欄位：

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `name` | string | 是 | 顯示名稱 |
| `summary` | string，60 字內 | 是 | 列表說明與 meta description |
| `category` | string | 是 | 首頁的分類。使用自由文字，款數多的分類排前面 |
| `industry` | string | 是 | 適用行業。使用自由文字，新增行業不必改程式 |
| `sections` | string[]，至少 1 項 | 是 | 模板包含的區塊 |
| `publishedAt` | `YYYY-MM-DD` | 是 | 列表排序，新的在前 |
| `updatedAt` | `YYYY-MM-DD` | 否 | 更新日期 |
| `assets` | object[] | 是 | 圖片與字型來源；沒有素材時填 `[]` |

`assets` 每一項的欄位：

| 欄位 | 型別 | 必填 | 說明 |
|---|---|---|---|
| `files` | string[]，至少 1 項 | 是 | 相對於 `site/` 的路徑 |
| `type` | `image` 或 `font` | 是 | 素材類型 |
| `author` | string | 是 | 作者 |
| `source` | 網址或 `self` | 是 | 自製填 `self` |
| `license` | 固定清單 | 是 | `CC0-1.0`、`CC-BY-4.0`、`OFL-1.1`、`MIT` |

- 不收禁止商用（NC）或禁止改作（ND）的素材，因為店家會商用也會修改。
- 代號、縮圖、ZIP 檔名和 GitHub 路徑都由資料夾名稱推得，不另設欄位。
- 出現未知欄位時建置失敗，避免欄位名稱打錯卻沒有發現。

餐廳模板範例：

```json
{
  "name": "街角小館",
  "summary": "給小餐館、麵店和咖啡店的一頁式網站，菜單與營業時間一眼就看到。",
  "category": "餐飲小吃",
  "industry": "餐廳／小店家",
  "sections": ["店名與主圖", "關於我們", "招牌料理", "菜單與價格", "營業時間", "地址與電話"],
  "publishedAt": "2027-01-15",
  "assets": [
    {
      "files": [
        "images/hero.jpg",
        "images/about.jpg",
        "images/dish-1.jpg",
        "images/dish-2.jpg",
        "images/dish-3.jpg",
        "images/dish-4.jpg"
      ],
      "type": "image",
      "author": "版模",
      "source": "self",
      "license": "CC0-1.0"
    }
  ]
}
```

日期為示意，實際填上架日期。

## 5. 建置流程

```
templates/<slug>/
   │ ① 檢查全部模板，有錯就列出並停止
   ▼
public/preview/<slug>/   ← ② 複製 site/，加入 README、LICENSE、CREDITS
   │ ③ 壓縮同一個資料夾
   ▼
public/downloads/banmo-<slug>.zip
   │ ④ 讀回 ZIP，逐檔比對內容與預覽一致
   ▼
astro build → dist/      ← ⑤ 產生首頁、詳情頁、404
   ▼
wrangler deploy          ← ⑥ 推送到 main 後由 Workers Builds 執行
```

| 指令 | 動作 |
|---|---|
| `npm run dev` | 執行 ①～④，再啟動開發伺服器 |
| `npm run check` | 只執行 ① |
| `npm run build` | 執行 ①～⑤ |
| `npm test` | 執行單元測試，覆蓋率低於 80% 會失敗 |
| `npm run test:templates` | 以 Edge、Firefox 離線打開每款模板，檢查版面、標題斷行、對比、範例電話、修改標示、手機操作和動畫 |
| `npm run images -- <slug>` | 產生缺少的占位圖，重新截取縮圖；`--redraw` 重畫占位圖 |
| `npm run test:routes` | 建置後測試路由；設定 `BASE_URL` 可直接測線上網址 |
| `npm run e2e` | 建置後以 Edge、Firefox、WebKit 執行端對端測試；設定 `BASE_URL` 可直接測線上網址 |

- 每次打包前先清空產生的資料夾，避免留下已刪除模板的檔案。
- `CREDITS.txt` 由 `assets` 自動產生，授權資料只維護一份。
- 縮圖複製到 `public/covers/<slug>.webp`。
- 壓縮時間固定，相同內容會產生相同的 ZIP。
- 欄位規則只寫在 `scripts/lib/`，`src/content.config.ts` 引用同一份。
- 其他分支由 Workers Builds 產生預覽網址，不影響正式站。

ZIP 內容：

```
banmo-corner-diner.zip
└─ banmo-corner-diner/
   ├─ index.html
   ├─ css/style.css
   ├─ images/
   ├─ README.txt
   ├─ LICENSE.txt
   └─ CREDITS.txt
```

### 建置失敗的條件

| 類別 | 檢查 |
|---|---|
| 資料 | 缺欄位、未知欄位、型別或日期錯誤、授權不在清單 |
| 檔案 | 缺必備檔、命名不合規、檔案類型不支援、縮圖過大、ZIP 超過 10 MB |
| 離線 | 引用的檔案不存在、大小寫不符、使用絕對路徑或外部資源、含 `<script>` 等禁用標籤 |
| 授權 | 圖片或字型沒有登記、重複登記、類型不符，或登記了卻找不到檔案 |
| 標示 | `index.html` 沒有任何「【修改】」、缺 `charset` 或 `lang` |

ZIP 的 10 MB 是自訂上限，低於 Cloudflare 的單檔 25 MiB。

所有錯誤一次列完，再以非 0 的結束碼停止，後面的建置與部署不會執行：

```
✖ 模板檢查失敗：1 款模板，共 3 個問題

templates/noodle-shop/template.json
  - summary：必填欄位，目前沒有填
templates/noodle-shop/site/index.html
  - 第 42 行：找不到 images/Menu.jpg，實際檔名是 images/menu.jpg（大小寫不同）
templates/noodle-shop/site/images/dish-3.jpg
  - 沒有登記來源與授權，請加到 template.json 的 assets
```

## 6. 頁面與網址

| 網址 | 用途 | 主要區塊 |
|---|---|---|
| `/` | 找模板 | 品牌標語、跟著捲動的分類列、依分類排列的模板牆、三步驟使用說明、修改標示範例、頁尾 |
| `/templates/<slug>/` | 決定並下載 | 回到分類、名稱與說明、預覽、下載 ZIP、GitHub 連結、包含區塊、授權表、同類模板 |
| 不存在的網址 | 404 | 提示文字、回到模板列表 |
| `/preview/<slug>/` | 模板原貌 | 模板本身，沒有外殼 |
| `/downloads/banmo-<slug>.zip` | 下載檔 | 無 |

- 模板牆每個分類有一塊黃色看板，寬度依款數計算，讓 2、3、4 欄時每一列都剛好排滿。新增模板不必調整版面。
- 手機每列兩款，只顯示縮圖、名稱和行業；說明文字在詳情頁。
- 動態只有標語升起、混凝土灌漿和按鈕回饋，都用 CSS；系統設定減少動態效果時全部關閉。
- 分享到 LINE、Facebook 時，所有頁面共用 `public/og.png`，網址由 `src/site.config.ts` 的 `url` 決定。
- GitHub 連結格式：`https://github.com/MrPippi/banmo/tree/main/templates/<slug>`。
- 下載鈕旁提醒「先解壓縮再打開」。在 Windows 的 ZIP 視窗裡直接點 `index.html`，樣式和圖片會載不到。
- `/preview/*` 與 `workers.dev` 網址以 `X-Robots-Tag: noindex` 避免被搜尋引擎收錄。

## 7. 預覽方式

詳情頁用 iframe 載入 `/preview/<slug>/index.html`。它是獨立文件，兩邊 CSS 不會互相影響，模板的 RWD 斷點依 iframe 寬度觸發。

| 模式 | iframe 寬度 | 顯示 |
|---|---|---|
| 手機 | 390 px | 原尺寸，空間不足時縮小 |
| 桌面 | 1280 px | 等比例縮小到容器寬度 |

- 切換與縮放使用外殼的一小段 JavaScript，不修改模板。關閉 JavaScript 時顯示手機寬度，仍可下載。
- 小螢幕預設手機模式，並提供「開新分頁看完整預覽」。
- iframe 設定 `sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"`，不開放執行腳本。
- 外殼頁面一律連到 `/preview/<slug>/index.html`。實測開發伺服器不認 `/preview/<slug>/`；正式站會把 `index.html` 轉址到 `/preview/<slug>/`，兩邊都能用。
- 最終驗收以 `wrangler dev` 為準。

## 8. 中文字型

| | 做法 | 字型下載量 |
|---|---|---|
| 網站外殼 | 內文與標題用系統字型，大標題以描邊加粗；Logo 和主標語做成 SVG | 0 KB |
| 模板 | 只用系統字型 | 0 KB |

```css
font-family: "PingFang TC", "Microsoft JhengHei", "Noto Sans TC",
  "Noto Sans CJK TC", system-ui, sans-serif;
```

- 優點：離線與線上走同一套字型規則，使用者改任何字都不會缺字。
- 缺點：各系統外觀略有不同，Windows 的微軟正黑體沒有特粗字重。
- 不採用「只打包用到的字」：使用者一改文字就會缺字，同一行混用兩種字型。
- SVG 標語若由字型轉外框，在 repo 的 `README.md` 記錄字型名稱與授權。

若之後某款模板需要內嵌標題字型，使用分片字型，瀏覽器只下載用到的分片。實測 Noto Sans TC 900 全套 108 片共約 2.2 MB，33 個標題字會下載 8 片，約 280 KB。屆時要在 `assets` 登記字型，並附上 OFL 授權全文。

## 9. 開發順序

每個階段驗收後才進入下一階段。

| 階段 | 內容 | 完成條件 |
|---|---|---|
| 1. 骨架與部署 | Git、Astro、`wrangler` 設定、404、Workers Builds | `workers.dev` 網址可開；錯誤網址回傳 404 狀態與自訂頁 |
| 2. 檢查與打包 | 腳本與單元測試，使用測試用小模板 | 第 5 節每種錯誤都有測試；ZIP 與預覽逐檔相同；覆蓋率 80% 以上 |
| 3. 模板 | 以占位圖完成 `corner-diner`，外殼頁面完成後再做另外 49 款 | 通過檢查；斷網後在 Chrome、Edge、Firefox、Safari 直接打開都正常；手機與桌面不破版 |
| 4. 外殼頁面 | 首頁、詳情頁、預覽切換、工地風格 | 端對端測試通過：首頁 → 詳情 → 切換寬度 → 下載 → 解壓縮 → 離線打開 |
| 5. 擴充驗證 | 臨時加入一款測試模板 | `git diff` 只有 `templates/` 有變動，網站就出現這一款；故意弄壞資料再推送，線上仍是舊版；驗證後移除 |
| 6. 素材與上線 | 換上 Blender 素材、重做縮圖、綁定網域並更新 `src/site.config.ts` 的 `url`、撰寫新增模板說明 | 沒有占位圖；替換素材時沒有改 HTML 或 CSS；正式網域可用；照著文件能獨立新增一款模板 |

Blender 素材可以和階段 3～5 同時製作，不影響開發。

## 10. 條件對照

| 條件 | 對應設計 | 驗證階段 |
|---|---|---|
| 靜態外殼，部署到 Cloudflare | Astro 靜態輸出、Workers Static Assets | 1 |
| 模板免建置 | 純 HTML + CSS，原樣複製 | 3 |
| 首頁、詳情頁、404 | 第 6 節 | 1、4 |
| 新增模板不改頁面程式 | 列表、詳情、授權表都由資料產生 | 5 |
| 預覽與 ZIP 同源 | ZIP 直接壓縮預覽資料夾，再逐檔比對 | 2 |
| ZIP 離線可用 | 禁止外部資源與絕對路徑、使用系統字型 | 3、4 |
| MIT 與素材授權 | ZIP 附 `LICENSE.txt`、`CREDITS.txt`；未登記就建置失敗 | 2 |

使用授權清單以外的授權時，需要修改 `scripts/lib/` 的檢查規則，但不必改頁面程式。

## 參考文件

- [Cloudflare Pages（說明新專案改用 Workers）](https://developers.cloudflare.com/pages/)
- [Workers Static Assets 費用](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)
- [Workers 限制](https://developers.cloudflare.com/workers/platform/limits/#static-assets)
- [Workers Builds 限制與費用](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)
- [Workers Builds 建置環境](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)
- [靜態網站與自訂 404](https://developers.cloudflare.com/workers/static-assets/routing/static-site-generation/)
- [HTML 路徑處理與大小寫](https://developers.cloudflare.com/workers/static-assets/routing/advanced/html-handling/)
- [自訂標頭 `_headers`](https://developers.cloudflare.com/workers/static-assets/headers/)
- [Astro 安裝需求](https://docs.astro.build/en/install-and-setup/)
- [Astro Content Collections](https://docs.astro.build/en/guides/content-collections/)
- [Astro 部署到 Cloudflare](https://docs.astro.build/en/guides/deploy/cloudflare/)
