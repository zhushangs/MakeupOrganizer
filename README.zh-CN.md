# Vanity — 化妆品整理

[English](README.md) | 中文

一个用来整理化妆品的小网页 App。添加一件产品（品牌、产品名、色号、购买渠道、原价、实付价、备注），然后从网上搜图里挑一张图片。App 会根据图片自动生成色卡，你可以用取色器或调色盘微调。每个分类都能合成一张色卡总表，单张色卡和总表都能存成图片。

App 跑在 Cloudflare 上（Workers + D1 + R2）：一直在线，随时随地能用，不需要手动启动。见 [部署到 Cloudflare](#部署到-cloudflare)。

> 早期的 ASP.NET Core 版本（`server/`、`start.bat`）**已不再使用和维护**。见 [旧版电脑本地版本](#旧版电脑本地版本已停用)。

## 截图

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.webp" width="220" alt="首页：色卡视图"><br><sub>首页：每件产品一张色卡</sub></td>
    <td align="center"><img src="docs/screenshots/list.webp" width="220" alt="首页：列表视图"><br><sub>也可以切换成列表</sub></td>
    <td align="center"><img src="docs/screenshots/detail.webp" width="220" alt="双色腮红的详情页"><br><sub>详情：一盘双色腮红</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/palette.webp" width="220" alt="从产品图上给眼影盘取色"><br><sub>眼影盘排版 + 在图片上取色</sub></td>
    <td align="center"><img src="docs/screenshots/chart.webp" width="220" alt="腮红色卡总表"><br><sub>一个分类合成一张色卡总表</sub></td>
    <td></td>
  </tr>
</table>

## 目录结构

```
client/                      React + Vite 前端源码
worker/                      Cloudflare Worker 后端（TypeScript）：API + D1 数据库 + R2 图片
  ├─ migrations/             D1 建表（npm run setup / npm run migrate-db）
  ├─ scripts/                初始化、部署辅助、数据迁移、备份
  ├─ wrangler.example.toml   Cloudflare 配置模板（提交到仓库）
  └─ wrangler.toml           你自己的配置，含你的数据库 ID（不进 git，由 npm run setup 生成）
server/MakeupOrganizer.Api   旧版 ASP.NET Core 后端，已不再使用
  └─ wwwroot/                仍在使用：Worker 提供的前端打包产物
backups/                     npm run backup 生成的 Cloudflare 备份（不进 git）
docs/screenshots/            README 用的截图
start.bat                    旧版：启动以前的 ASP.NET Core 版本
```

## 使用说明

- **从截图导入**（底部栏中间的 **+**）：选一张或多张订单、购物车截图。文字识别在手机上本地完成，用的是免费的内置 OCR（tesseract.js，不需要 API key），然后自动猜出品牌、产品、色号、购买渠道和价格。核对并修改每一行，把不是化妆品的取消勾选，然后保存。识别不到的字段留空，之后可以在每件产品里补图片和备注（“Find a picture & make the color card”）。
- **添加单件产品**：填好信息 → **Save & find a picture**。
- 在图片页面，如果有自己拍的照片可以点 **Upload my own photo**，或者点 **Search**（搜索框会自动填好“品牌 + 产品 + 色号”）。只有点了 Search 才会搜索，所以用自己的照片不消耗 Serper 额度；搜过的结果在 App 关闭前都会记住。点选对应的图片即可。搜索会先只查品牌官网、Sephora、Ulta、百货公司（Nordstrom、Macy's、Bloomingdale's、Saks、Neiman Marcus）和 Temptalia；如果找到的图片少于 3 张，会再全网搜一次（多用一个 Serper 额度）。**Not here? Search everywhere** 可以手动全网搜。品牌官网列表在 `worker/src/sources.ts`。
- 图片会存到 R2，色卡取自图片里饱和度最高的主色。不准的话，在图片上拖动选准确的位置，或者用调色盘。
- 眼影盘：设置行 × 列，然后在图片上依次点每一格，会自动跳到下一格。
- 腮红、修容等非眼影盘产品可以有 2–4 个颜色（左右、上下或四格）：在取色那一步的 **Colors** 里选。
- **首页和导航**：首页顶部是收藏概览——产品数、品牌数，下面四个数字：彩妆显示最多的三个分类和你最多的品牌，护肤显示已过期、快到期、备用和已开封的数量。底部导航栏：**Collection**（首页）、**Match**（按颜色找）、**+**（添加：截图导入或单个添加）、**Charts**（色卡总表）、**Settings**（设置）。
- **Categories & brands**（底部栏的 **Settings**）：添加、重命名、排序或删除分类（分类可以设成眼影盘并指定默认排版；正在使用的分类不能删），也可以维护自己的品牌列表。你加的品牌和你已有产品的品牌，会在输入时提示，并在截图导入时被识别。添加产品时也可以用 **+ New** 当场新建分类。
- 首页可以显示成色卡或列表（排序菜单旁边的切换按钮）。在手机上，在列表上左右滑动可以切换到下一个或上一个分类。
- **使用信息**（在 Edit 里，可选）：**Opened on** 开封日期（或点 **Today**）、**Good for after opening** 开封后保质期（包装上开盖罐图标里的 12M 之类）、**Batch code** 批号和 **Made in** 生产年月。详情里会显示开封了多久、**Use by** 用到哪天（这个月或下个月到期是橙色，已过期是红色），以及生产了多久；没开封又超过 3 年的会提醒一下。每个品牌的批号规则都不一样，App 不自己解码：点 **Look it up on CheckFresh** 会打开查询网站（同时复制批号），查到后把生产年月填回来。
- **Makeup / Skincare（彩妆 / 护肤）**：首页最上面的切换，一次只显示一边，各有各的分类、排序和视图。在 **Categories & brands** 里，每个分类属于彩妆或护肤（**Move to …** 可以换边）；第一次可以点 **Add the usual ones** 一键加上 Cleanser、Toner、Serum、Moisturizer、Eye Cream、Mask。护肤分类的新产品默认无色卡（**No color card for new items**）。搜索时会提示另一边有几个结果。
- **护肤清单**：每张图片外面有一圈方形进度环，按开封后的保质期用掉多少顺时针填满（过期后整圈变红，未开封没有环），名字下面写着什么时候开封的，右边是短状态：还剩几个月（绿）、到期月份（橙）、**Expired** 已过期（红）、**New** 未开封、**Used up** 用完了。排序选 **Use-by**，先用哪个一目了然。
- **数量（How many）**（Edit → Usage）：囤货用，名字旁显示 **×3**。详情里 **Opened today** 开封一件，**Used one up** 用完一件（下一件从未开封开始）；最后一件用完时可以保留成 **Used up** 或者删除。
- **踩雷**：详情里 ♡ 旁边的炸弹。一件产品要么 ♡ 要么 💣，不会同时有；踩雷的产品会变淡，搜索框旁边的炸弹按钮只显示踩雷的产品。
- **折扣**：价格下面点 **10% / 15% / 20% / 25% / 30%**，或者输入别的折扣，自动从原价算出实付价（只填了实付价时会反推原价）。详情里会显示省了几 %。
- **收藏**：在产品详情里点 ♡ 标记喜欢的产品（再点一次取消）。搜索框旁边的 ♡ 按钮只显示收藏的产品，作用于当前选中的分类；分类旁的数量和 **Charts** 也会跟着变。
- **Close in your collection（收藏里相近的）**（彩妆产品详情里）：列出你收藏里颜色最接近的四件（眼影盘则是最像的几盘）；点一下打开那件，点 **See all** 用这个颜色打开按颜色找。
- 详情里的产品图位置会先留好，图片下载完再淡入，色卡不会跳动；前一件和后一件的图片会提前下载。
- 产品详情以弹出面板显示：左右滑动（或点 ‹ ›）切换到列表里的下一件或上一件（同一分类、搜索和排序），向下滑动关闭。
- **By color（按颜色排序）** 按人眼看到的颜色来排（CIE Lab）：先分色系，依次是裸色、粉、珊瑚、红、莓果、紫、棕、金，最后是绿、蓝和黑白灰；同一个色系里从浅到深。眼影盘按所有格子的平均色来算。
- **按颜色找（Find by color）**（底部栏的 **Match**）：拍照、选照片或网上搜图，再取一个颜色（也可以用调色盘或输入色号）。**One color** 用人眼色差公式 CIEDE2000 找出你收藏里颜色最接近的产品，最像的排前面（ΔE 小于 2 几乎一样，小于 5 很接近，小于 10 相近）；眼影盘的每一格都会比较。**Palette** 会自动取出照片里的几个主色（可以改、加、删），按对得上几个颜色给你的眼影盘排名，另外列出能补上最像那盘所缺颜色的单色。**Look in** 可以只在某些分类里找。质地不影响排序，只用小标签标出来。手机里的照片不会上传。
- **Charts**（底部栏）把当前分类合成一张按颜色排序的色卡总表。在 **All** 下，总表按分类分成几段；产品很多时会拆成几张图，方便在手机上保存。
- **质地（Finish）**：在色卡上面，为每个颜色选 **Matte（哑光）、Sheen（珠光柔光）、Satin（缎光）、Shimmer（细闪）、Metallic（金属）** 或 **Glitter（亮片）**（眼影盘每一格都可以单独设，先点那一格再选）。Sheen 是粉质带一层柔和珠光、但看不到闪点的质地（介于哑光和细闪之间）；Satin 是口红膏体那种带光泽的质感。任何产品都能用：缎光口红、金属眼线、亮片眼影都可以。质地会显示在首页卡片、列表、详情，以及存成图片的色卡和总表上。以前存的产品默认是哑光。
- 透明、无色产品：在取色那一步（或 Edit 里）勾选 **No color card**。这样在所有地方（首页、详情、存的色卡、总表）都会显示产品图片，而不是颜色。
- 搜索匹配品牌、产品名、色号和眼影格名称的单词开头（例如 `mac` 会找到 MAC，但不会找到在 Macy's 买的东西）。
- 在 iPhone 上保存图片：长按色卡或总表 → **存储到“照片”**。在电脑上用 **Download**。

### 截图导入小提示

- 裁剪或放大截图，让产品那几行足够大；手机原尺寸截图效果最好。
- 普通列表也可以（比如备忘录截图）：每行一件，或者用逗号隔开，例如 `mac lipstick ruby woo, ysl lipstick 416`。会自动拆出品牌、产品类型和色号；没有品牌或产品词的标题行会被跳过。
- 只能识别英文。品牌会和内置列表、你自己加的品牌（Categories & brands）以及你已有产品的品牌进行匹配。
- 划线的原价比较难识别，可能有点偏差，请再核对一下。

## 部署到 Cloudflare

全部用 Cloudflare 的免费套餐：Worker 提供 App 和 API，**D1** 存产品和设置，**R2** 存图片。

### 首次设置（在电脑上，需要 Node.js 18+）

1. 在 https://dash.cloudflare.com 注册一个免费账号。
2. 在控制台打开 **R2 Object Storage**，点一次 **Get started** 启用 R2（免费额度 10 GB；Cloudflare 可能要求绑定付款方式，但在免费额度内不收费）。
3. 在终端里运行：
   ```
   cd worker
   npm install
   npm --prefix ../client install
   npx wrangler login        # 打开浏览器授权
   npm run setup             # 创建数据库和存储桶，打包并部署
   ```
   `setup` 会把 `wrangler.example.toml` 复制成 `wrangler.toml`（你自己的那份，不提交），填入你的数据库 ID，并打印出网址，例如 `https://makeup-organizer.<你的子域名>.workers.dev`。
4. 在手机上打开这个网址，然后 **添加到主屏幕**。

**之后忘了网址**：每次运行 `deploy.bat` 结束时都会再打印一次；在 Cloudflare 后台 Workers & Pages → makeup-organizer 里也能看到。

**重新添加主屏幕快捷方式**（比如换了 App 图标，iPhone 会缓存旧图标）：删掉快捷方式，用 Safari 打开网址，分享 → **添加到主屏幕**。产品和图片都存在 Cloudflare 上，不在手机里，所以不会丢；可能需要再输一次密码（主屏幕 App 的登录和 Safari 分开），卡片/列表视图和排序会回到默认。

### 图片搜索（Serper）

网上搜图用的是 [Serper.dev](https://serper.dev)（Google 图片搜索结果）。免费注册，不需要信用卡，送 2,500 次免费搜索。在 Serper 控制台复制你的 API key，然后：

```
cd worker
npx wrangler secret put SERPER_API_KEY      # 粘贴 key，然后回车
```

没有 key 也能用 App，只是要自己上传照片，不能搜图。

### 设置密码（马上就做）

```
cd worker
npm run set-password      # 输入想要的密码（不显示），然后回车
```

之后打开 App 会先显示登录页；每部手机或每个浏览器登录一次，一年内都保持登录。要改密码，再运行一次 `npm run set-password`（所有设备都会被登出）。**Sign out** 在 Categories & brands 页面的最下面。

图片、资料和搜图都在密码后面；只有 App 图标和 manifest（添加到主屏幕需要）是公开的。

- 如果密码 secret 丢失了，App 会显示 “no password is set” 页面，而不是直接开放（只有在本机运行的 `wrangler dev` 是开放的）。如果确实想不设密码，把变量 `ALLOW_OPEN=1` 设上。
- 15 分钟内，同一个网络输错 5 次密码，或者总共输错 30 次，会锁住登录直到 15 分钟过去。已经登录的手机不受影响。
  - 锁定次数记在 D1 里。如果连不上 D1，登录会放行，而不是把你锁在外面，所以锁定不能保证一直生效；真正的保护是足够长的密码。如果想要硬性限制，可以在 Cloudflare 给 `POST /login` 加一条 Rate Limiting 规则（Security → WAF → Rate limiting rules）。
- 退出登录会删除登录 cookie，但浏览器已经缓存的图片（为了加快速度）可能还留在那个浏览器里。在共用或借来的设备上，退出后也请清除浏览数据。

也可以改用 Cloudflare Access（邮箱一次性验证码）：Workers & Pages → makeup-organizer → Settings → Domains & Routes → 在 `workers.dev` 旁边点 **Enable Access**。它的免费套餐可能要求绑定付款方式。

### 改代码后更新

双击 `worker/deploy.bat`，或者：

```
cd worker
npm run deploy
```

`deploy` 会先打包前端（输出到 `server/MakeupOrganizer.Api/wwwroot`），再部署 Worker。直接运行 `npx wrangler deploy` 只会上传上次打包的结果，所以前端改动要打包后才会生效。数据库表由 `npm run setup` 创建；登录锁定用的表 Worker 也会自己创建，所以部署时不需要运行 `npm run migrate-db`。

#### 不用再重新登录（API token）

`deploy.bat` 会先检查 Cloudflare 的登录状态，只有过期时才打开登录页面（如果部署途中因为登录失败，也会再登录一次后重试）。浏览器登录没办法自动帮你选账户，想彻底不用登录，可以改用 API token：

1. Cloudflare 控制台 → 右上角头像 → **API Tokens** → **Create Token** → 选 **Edit Cloudflare Workers** 模板。
2. 在 **Permissions** 里再加一行 **Account → D1 → Edit**（备份和数据脚本要用），**Account Resources** 选你的账户。创建后复制 token。
3. 把 token 存成一行，放在 `worker/.cloudflare-token`（不进 git）。如果你有不止一个 Cloudflare 账户，再把账户 ID（Workers & Pages 概览页右侧）放进 `worker/.cloudflare-account`。

之后 `deploy.bat` 就用这个 token，不会再打开登录页。想在终端里也用，设置环境变量 `CLOUDFLARE_API_TOKEN`（和 `CLOUDFLARE_ACCOUNT_ID`）。

### 你的配置文件：wrangler.toml

`worker/wrangler.toml` 里有你自己的 Cloudflare 数据库 ID，所以不进 git；提交到仓库的是模板 `worker/wrangler.example.toml`。`npm run setup` 会自动用模板生成 `wrangler.toml`。如果不跑 setup（比如只想在本地运行），就自己复制一份：

```
cd worker
copy wrangler.example.toml wrangler.toml
```

如果改了设置（比如 `[triggers]` 下的清理时间），两个文件都要改，让模板保持最新。

### 分享这个仓库

仓库里只有代码。你的产品、分类和图片存在你自己的 Cloudflare 账号里（D1 + R2），Serper key 和 App 密码是 Cloudflare 的 secret，所以都不在 git 里。别人 clone 仓库后，用他们自己的 Cloudflare 账号、Serper key 和密码走一遍 [首次设置](#首次设置在电脑上需要-nodejs-18)，就会得到一个属于自己的空白 App。（不过 `docs/screenshots/` 里的截图是公开的。）

### 其他说明

- 下载或上传了但最后没存到任何产品里的图片，每天会自动清理（定时任务）。
- 每次图片搜索向 Serper 要 10 张图：超过 10 张会按 2 个额度计费。
- 如果 `wrangler d1 …` 命令（migrate-db、backup）报 `The given account is not valid or is not authorized to access this service [code: 7403]`，说明 wrangler 的登录能部署 Worker，但没有 D1 的权限：运行 `npx wrangler whoami` 检查账号和 token 权限，确认没有设置权限更少的 `CLOUDFLARE_API_TOKEN` 环境变量，或者 `npx wrangler logout` 后再 `npx wrangler login`。部署本身不需要 D1 权限。

## 修改前端（需要 Node.js 18+）

先在本地运行 Worker（本地数据库和图片，localhost 上不需要密码），再在第二个终端里运行 Vite 开发服务器：

```
cd worker
copy wrangler.example.toml wrangler.toml                     # 仅第一次，如果你没跑过 npm run setup
npx wrangler d1 migrations apply makeup-organizer --local    # 仅第一次
npm run dev                                                  # Worker 在 http://localhost:8787

cd client
npm run dev      # 开发服务器在 http://localhost:5173；/api 和 /images 会转发到 8787 的 Worker
```

本地测试时想用搜图，把 `SERPER_API_KEY=你的key` 写进 `worker/.dev.vars`（不进 git）。

在 `client/` 里运行 `npm run build`（或在 `worker/` 里运行 `npm run deploy`）会打包到 `server/MakeupOrganizer.Api/wwwroot`，也就是 Worker 提供的内容。

## 备份

在 `worker` 文件夹里运行 `npm run backup`。它会保存 `backups/<日期>/database.sql`（所有产品和设置）和 `backups/<日期>/images/`（产品用到的每张图片）。第一次会下载所有图片，需要一些时间；之后只下载新的。`backups/` 不进 git。

恢复到一个全新的部署：`npx wrangler d1 execute makeup-organizer --remote --file=../backups/<日期>/database.sql`，然后用 `npx wrangler r2 object put makeup-organizer-images/<文件名> --remote --file=../backups/<日期>/images/<文件名>` 把每张图片放回去。

## 旧版电脑本地版本（已停用）

这个 App 最早是 `server/MakeupOrganizer.Api` 里的 ASP.NET Core（.NET 8）服务器，在家里 Wi-Fi 下用 `start.bat` 运行，资料存在 `server/MakeupOrganizer.Api/data/`（products.json、settings.json、images/），Serper key 存在 `appsettings.Local.json`。它已经被 Cloudflare 版本取代，**不再使用和维护**；新功能（多色、列表视图、登录保护、备份……）都只在 Worker 版本上验证过。

这个文件夹里仍然有用的：

- `server/MakeupOrganizer.Api/wwwroot/` 是前端打包产物，由 Worker 提供（`worker/wrangler.toml`）。不要删。
- `npm run migrate-data`（在 `worker/` 里）把以前的本地资料复制到了 Cloudflare。只有还有旧的本地资料要搬过去时才需要。
