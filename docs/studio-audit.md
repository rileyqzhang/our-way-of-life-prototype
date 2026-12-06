# Sanity Studio 结构审查（只读）

审查范围：`cms/schemaTypes/*`、`cms/desk.ts`、网站读取路径（`lib/sanity/*`、`lib/content/*`、相关 `app/` / `components/`）、以及 production 数据集抽样（2026-05-05 只读查询）。**未改任何代码或数据。**

文档类型一览（desk 可见 / 数据集数量）：

| 类型 | Desk | 已发布数量 | 网站是否主读 |
|------|------|------------|--------------|
| `homePage` | 是（单篇） | 1 | 是 |
| `collection` | 是 | 3（另有 draft「More collections」） | 是 |
| `collectionPage` | 是（单篇） | 1 | 是 |
| `story` | 是 | 34 | 是 |
| `storyPage` | 是（单篇） | 1 | **否**（栏位全 hidden） |
| `aboutPage` | 是（单篇） | 1 | 是 |
| `teamMember` | 是 | 3 | 是 |
| `timelineEvent` | 是 | 34 | 是 |
| `publication` | 是 | 6 | 是 |
| `researchAccessPage` / `researchMethodologyPage` / `researchPublicationsPage` | 是（单篇） | 各 1 | 是 |
| `survey` / `storySubmission` | 是 | 1 / 0 | 问卷读 Sanity `shareYourStorySurvey`；提交为 draft `storySubmission` |
| `siteSettings` | 是（单篇） | **0** | 几乎无效（见下） |
| `page` | 是 | 0 | 回落到 `copy.ts` 的 `localPages` |
| `person` | **不在 Desk** | 32 | **否** |

---

## 建议优先处理（按优先级）

### P1 — 导航 / 站点名：Studio 有入口，网站几乎不读

**在哪里**  
- Schema：`siteSettings`（`cms/schemaTypes/documents.ts`），Desk「Site settings」  
- 网站：`SiteHeader` / `SiteFooter` / `generateMetadata` 使用 `ui`（`lib/content/copy.ts`）  
- `getSiteSettings()` 只把 `accessibilityUrl` 传给页脚；数据集里 **没有任何** `siteSettings` 文档

**为什么有问题**  
教授在 Studio 改「导航」「站点名」「联系邮箱」不会改变顶栏、页脚文案或浏览器标题。入口看起来可编辑，实际是死字段。

**建议**  
二选一：  
1. 接上：Header/Footer/metadata 改读 `siteSettings`（并创建并发布文档）；或  
2. 从 Desk 隐藏 / 删除 `siteSettings`，避免误导，联系邮箱改放到已在用的 `researchAccessPage.contactEmail`。

**风险**  
接上：低–中（需确认导航项是否要含 Our Team 等现有硬编码项）。隐藏：低（当前无数据）。

---

### P1 — 双重来源：同一段 UI 文案既在 Studio 又在代码里

**在哪里（教授在 Studio 改了也不生效，或只部分生效）**

| 文案 | Studio | 网站实际来源 |
|------|--------|--------------|
| 顶栏 / 页脚导航标签、站点名、站点描述 | `siteSettings`（且无文档） | `lib/content/copy.ts` → `ui` |
| Share Your Story 页 `<title>` | （无对应字段；问卷标题在 `survey`） | `ui[lang].share.title` |
| 问卷正文（当前无 Sanity 文档） | Desk「Share Your Story survey」 | `lib/survey/legacy.ts` |
| 合集短名 / 备用封面文案 | — | `legacyCollections` + `copy.stories.volumes` / `copy.collections`（合并兜底） |
| About 旧「使命/方法」长文 | — | `copy.about.*`（About 页已改读 `aboutPage` + `teamMember`，这些 copy 多半只剩 `localPages` 兜底） |
| Research 页部分旧标签 | — | `copy.research.*`（页面主体已读三个 research 单篇 + `publication`） |
| 首页无障碍条 | `homePage.accessibility` | **会生效**（`getHome`）；但 `home.ts` 的 `locale()` 在 Sanity 已有对象时用空字符串覆盖默认，**不会**按语言回落到 `home-defaults.ts` |

**为什么有问题**  
编辑不知道该改 Studio 还是等开发改代码；空字段还会把默认英文「冲掉」。

**建议**  
画一张「唯一真相表」：每条 UI 字符串只保留一个来源。接上 `siteSettings` 或删掉；问卷确认是否要在 Sanity 建 `shareYourStorySurvey`；首页 `locale()` 改为「有字才覆盖，否则用 default」。

**风险**  
改合并逻辑：低。迁导航到 Sanity：中（需回归三语顶栏）。

---

### P1 — `story` 上重复的身份信息

**在哪里**  
`story.participantCode`、隐藏的 `story.title`（三语被 `StoryCodeTitleInput` 同步成同一代号）、隐藏的 `story.participant` → `person`（32 人）、时间线里的 `participants[].code` + `participants[].story`。

**为什么有问题**  
同一代号存在 3–4 处。`title` 与 `participantCode` 重复；`person` 不在 Desk、网站不读，但 32 篇 story 仍挂着引用；时间线既链 story 又手填 code，schema 说明也承认两边可能不一致。

**建议**  
- 保留 `participantCode` + `slug` 为公开标识。  
- 删除或停止同步隐藏 `title`（需确认无查询依赖 `title` 展示——当前 `mapStories` 已强制 `title = code`）。  
- `person`：从数据集归档/删除，或真正接到 Desk 并作为唯一人物档案（网站暂不读则可先隐藏类型）。  
- 时间线：有 `story` 引用时隐藏/自动填 `code`，避免双写。

**风险**  
删 `title`：低（已隐藏且映射覆盖）。删 `person`：低对网站，需确认无脚本仍写 person。时间线自动填 code：低，需小迁移核对空 code。

---

### P2 — 双向关系：Story ↔ Timeline（两边手维）

**在哪里**  
- `timelineEvent.participants[].story` → `story`（网站主路径）  
- `story.relatedEvents` → `timelineEvent`（仅 2 篇 story 有数据：MGNJ、MLNJ）  
- 本地推导 `storiesFromTimeline` 也会从时间线生成 `relatedEvents`，但 Sanity 路径用的是 story 上的数组

**为什么有问题**  
关系在时间线一侧已表达；story 上再维护一份容易过期。故事页组件 **未使用** `relatedEvents` / `quotations` / `externalHref`（文案里的 `archiveLink` 等也未见渲染）。

**建议**  
以时间线为唯一方向：故事页若需要「相关事件」，查询「哪些 timelineEvent 引用了这篇 story」。Studio 隐藏或删除 `story.relatedEvents`；`externalHref` 若产品不再链旧站，一并隐藏。

**风险**  
隐藏未使用字段：低。若将来要在故事页展示相关事件，需改查询（中，但数据已在时间线侧）。

---

### P2 — `community` vs 隐藏的 `collection`（旧枚举）

**在哪里**  
- 在用：`story.community`（reference → `collection`），标题却叫 「Collection」  
- 隐藏：`story.collection`（string：`latine` / `africanAmerican` / `chinese`），33/34 篇仍有值  

**为什么有问题**  
命名颠倒（community 字段 = Collection；collection 字段 = Legacy community）。两套并存，清理清单写在 description 里但未做完。

**建议**  
确认每篇都有 `community` 后，删除隐藏 `collection` 字段并清数据；Studio 把 `community` 的 name 改成与网站一致的 “Collection”。

**风险**  
删字段前备份；脚本若仍读 `collection` 字符串需改（中）。网站当前读 `community->slug`，不受影响。

---

### P2 — 首页预览事件 vs 完整时间线（内容双份）

**在哪里**  
- `homePage.historyEvents`（5 条短事件：period / title / description）  
- `timelineEvent`（34 条完整事件）

**为什么有问题**  
同一历史叙事维护两份；首页改了预览、时间线页不一定同步。

**建议**  
首页改为引用 3–5 个 `timelineEvent`（reference 数组 + 可选覆写短描述），或明确标注「仅首页预览、与时间线无关」并接受双份。

**风险**  
改引用：中（要选哪些事件、三语描述是否缩短）。

---

### P2 — 来历不明：`More collections` draft

**在哪里**  
Draft：`drafts.1405e04b-cd9e-482e-8027-9fdf34b1f852`，name「More collections / Más colecciones / 更多合集」，slug `more-collections`。未发布。

**为什么有问题**  
不像三个真实合集；发布后会出现在书架查询里（`*[_type=="collection"]`），造成空合集或迷路入口。

**建议**  
问清意图后：删除 draft，或改成真实合集并补故事。在问清楚前不要发布。

**风险**  
删 draft：低。误发布：高（书架多一本书）。

---

### P3 — 已隐藏 / 旧栏位（有数据）

| 栏位 / 文档 | 隐藏方式 | 数据 | 网站 | 建议 |
|-------------|----------|------|------|------|
| `story.body` / `story.article` | 有 segments 时 hidden + readOnly | 33 / 32 篇仍有 | 查询仍拉；有 segments 时故事页主读 segments | 确认全员 segments 后可停查、再删字段（需迁移/备份） |
| `story.participant` | `hidden: true` | 32 篇有 ref | 不读 | 与 `person` 一并清理 |
| `story.collection` | `hidden: true` | 33 篇 | 不读 | 有 `community` 后可删 |
| `story.title` | `hidden: true` | 33 篇 | 映射覆盖为 code | 可删或停同步 |
| `storyPage.*`（toldIn*、translate*） | 全部 `hidden: true` | 有（旧 Google 翻译文案） | 不读 | Desk 可去掉该单篇；文档可归档 |
| `timelineEvent` legacy `blocks` | schema 已无此字段 | 0 | 查询仍选 `blocks[]`「直到 structured migration」 | 可从 query 去掉 |
| `photograph.legacySrc` / timeline `legacySrc` | 有图时 hidden | 部分 story 仍有旧 URL 在 `source` 等 | 图片优先 `image` | 上传齐全后清 legacy |

**能不能安全删除**  
- 仅 Desk 隐藏 / 去掉 `storyPage` 菜单：安全。  
- 从 schema 删字段：要先停查询引用并备份 JSON；`body`/`article` 建议最后删。  
- 删 `person` 文档：先解绑 `story.participant`。

---

### P3 — 没在用（网站 / 主要脚本不读，或无文档）

| 项 | 说明 |
|----|------|
| `story.themes` | 0 条有标签；无 UI |
| `story.relatedEvents` | 几乎无 UI；见 P2 |
| `story.externalHref` | 32 篇有旧站 URL；故事页未渲染 `archiveLink` |
| `story.quotations` | schema 无此字段；map 里有遗留映射 |
| `photograph.caption` / `usagePermission` | 映射进类型，故事 UI 主用 credit；caption 基本为空 |
| `person` 文档类型 | 32 篇，不在 Desk，网站不读 |
| `page` 文档类型 | 0 篇；页面文案走 copy / 各单篇 |
| `siteSettings` | 0 篇 |
| `survey` / `storySubmission` | 问卷读 Sanity；提交为 draft（勿发布） |
| `copy.ts` 大量 About/Research/Home 旧字符串 | 部分页面已迁 Sanity，copy 仍庞大 |

---

### P3 — 拆得太碎

**在哪里**  
- ~~首页标题：`heroTitleLead` + `heroTitleAccent` + `heroTitleEnd`~~ → 已改为单行 `heroTitle`（Highlight 标记）；旧三栏 hidden  
- 无障碍：十余个独立 locale 字段（合理但 Studio 很长）  
- 故事段：`quote` + `isQuote` + `shortTitle` + `body` + `lifeStage`  
- 出版物：APA 拆成 authors/year/title/source/publisher/volume/issue/pages/link（有意为之，说明较清）→ 已改为整段 `citation`（旧栏 hidden）

**建议**  
故事 `shortTitle` 可默认空、依赖网站截断（已如此）。

**风险**  
~~合并标题字段：中（要改首页组件）。~~ 已处理。

---

### P3 — 分得太散（同一页面多文档类型）

| 页面 | 分散在 |
|------|--------|
| 首页 | `homePage` + `collection`（书架）+ 实际时间线是另一套 |
| Participants / 合集 | `collection` + `collectionPage` + `story` +（方法论页上还有旧 participants 文案） |
| Our Team | `aboutPage` + `teamMember`（合理） |
| Research | 三个单篇 + `publication` 列表（合理，但 tab 文案分散在三篇的 `tabLabel`） |
| 故事页 | `story` + 曾计划的 `storyPage` 共用文案（现已空壳） |

**建议**  
Research 三个 `tabLabel` + `navAria` 可收到一个小「Research chrome」对象或留在 access 篇统一编辑。`storyPage` 空壳从 Desk 移除。

**风险**  
低。

---

### P3 — 名称不清楚 / 与网站叫法不一致

| Studio | 网站 / 问题 |
|--------|-------------|
| Story 字段 `community`，标题 “Collection” | 网站叫 collection；旧字段却叫 `collection` |
| “Participant name or code” | 实际几乎都是代号（AAWE…），不是姓名 |
| “Story page wording” | 栏位全藏，像坏掉的菜单项 |
| “Pages” | 无文档；Contact 还被 filter 藏起 |
| “Legacy community” | 编辑若开 hidden 插件会困惑 |
| Methodology「Participants heading/body/photo」 | 放在方法论文档里，其实是 Participants 页顶区遗留迁过来的文案 |
| `lifeStage` 选项 “Youth and Adolescence (-18)” | 与 Adulthood (20-59) 年龄缝隙（18–19）未说明 |

**建议**  
统一术语表（Collection / Participant code / Story section）；Desk 去掉空壳；方法论里 participants 区块改名「Participants page intro（also on methodology）」或迁回故事列表页配置。

**风险**  
改名（name/title）：低（不改 name 只改 title 最安全）。

---

### P3 — 照片两套模型

**在哪里**  
- `story.photographs[]`（`photograph` 对象：卡片 / 英雄图）  
- `segments[].body` 内嵌 `storyImage`（正文插图）

**为什么有问题**  
合理分工，但 credit/alt/hotspot 规则不一致；编辑容易只改一处。

**建议**  
在 story 文档顶部加简短说明：「列表/头图用 Photographs；正文插图在 Section text → Insert → Photo」。不必强行合并类型。

**风险**  
低。

---

## 汇总表

### 可以直接隐藏（对网站影响极低）

| 项 | 备注 |
|----|------|
| Desk 去掉「Story page wording」 | 字段已全 hidden |
| Desk 去掉或折叠空的「Pages」「Site settings」（若暂不接线） | 目前无数据 / 未驱动 UI |
| `story.themes` | 无数据 |
| 查询里的 timeline `blocks[]` | 已无数据 |
| Studio 内 `storyPage` 字段保持 hidden | 已是 |

### 需要迁移 / 清数据后再删

| 项 | 备注 |
|----|------|
| `story.collection`（legacy string） | 33 篇有值；先确认 `community` 全覆盖 |
| `story.participant` + 32×`person` | 解绑后删文档 |
| `story.body` / `article` | 全员 segments 后备份再删 |
| `story.title` | 停 `StoryCodeTitleInput` 同步后删 |
| Draft「More collections」 | 删除或正式产品化 |
| 创建并发布真正的 `siteSettings` 或删除类型 | 与 Header 接线二选一 |
| 创建 `shareYourStorySurvey` 或 Desk 标明「当前用代码默认问卷」 | 避免空单篇 |

### 要先问你

| 项 | 问题 |
|----|------|
| **More collections** draft | 是否保留？用途是什么？ |
| **旧站 `externalHref`** | 故事页还要不要「也可在旧档案查看」链接？ |
| **`person` 文档** | 是否计划做独立人物页，还是可以删？ |
| **首页 historyEvents** | 是否必须与时间线事件同步？ |
| **Site settings / 导航** | 教授要不要在 Studio 改顶栏？还是继续只改代码？ |
| **问卷** | ~~Share Your Story 是否要以 Sanity 为源~~ → 已迁入 `shareYourStorySurvey` |
| **`story.body`/`article` 备份** | 分段完成后是否还要保留纯文本全文备查？ |

---

## 附录：双重来源速查（教授改 Studio）

**会生效（主路径已接 Sanity）**  
首页大部分字段、合集名/描述/封面、合集页 back/eyebrow/titleSuffix、故事正文与照片、时间线事件、团队、研究三页 + 出版物、无障碍条（在 `homePage`）。

**基本不生效 / 易误导**  
Site settings 导航与站点名、Story page wording、空的 Survey 单篇、Pages、`person`、故事上的 `relatedEvents`/`externalHref`/`themes`（无对应 UI）。

**半生效**  
合集：Sanity 优先，缺字段时 `legacyCollections` / `copy` 兜底；首页：Sanity 对象存在但某语言为空时，不会回落 `home-defaults` 该语言。

---

*本文件为只读审查结果，不包含代码或数据变更。*
