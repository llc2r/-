# 远旅 · 一页案例卡内容来源说明（新版）

时间：2026-12-19（Asia/Shanghai）｜执行：AStudio × Spark-X2.6｜规格：A4 横版 1 页（2244×1588 PNG）。

以下每块内容均来自真实材料，未编造人物、数据、截图或验证结果。

## 1. 页眉

- 作品名「远旅 · YUANLV」、口号「把中国地图，走成自己的地理志」、副标「点亮未抵之境 · 每个人的中国山河行迹 Agent」：来自 `PROJECT_BRIEF.md`、`AGENTS.md` 与最终 H5 页面标题。
- 「25-004 · Agent 赛道 | 开放选题」「AStudio × Spark-X2.6」：来自 `PROJECT_BRIEF.md` 与 AStudio 任务会话。
- 线上运行地址 `https://118.178.237.207/`：来自 `output/部署验收记录.md`（2026-12-19 23:25 验收，HTTPS 公网首页 200）。

## 2. 真实产品截图（6 张，全部为真实截图）

| 位置 | 文件 | 说明 |
| --- | --- | --- |
| 线上首页 · 真实访问 | `output/evidence/yuanlv-public-https-20261219.png` | 公网 HTTPS 首页 1440×900 真实访问截图（23:23） |
| 星云首屏 · 行迹手记另起一页 | `output/evidence/yuanlv-blue-home-v2.png` | 首页星空 v2 重做后 516×722 视口实拍（21:27） |
| 行迹地图 · 472 目的地 | `output/evidence/yuanlv-blue-map.png` | 蓝调版行迹地图真实截图（19:31） |
| 人生足迹时间轴 | `output/evidence/yuanlv-blue-timeline.png` | 蓝调版多年份时间轴真实截图（19:31；测试数据仅 localStorage，已重置） |
| 山河护照 · 水粉邮戳 | `output/evidence/yuanlv-blue-passport.png` | 蓝调版护照真实截图（19:31） |
| 票根工坊 · 4 套模板 | `output/evidence/yuanlv-blue-ticket-canvas.png` | 蓝调版票根 Canvas 成图真实截图（19:31） |

- 后四张为 19:31 蓝调版真实截图，之后首页星云与票根编辑器有升级；案例卡如实标注模块名称，未用旧图冒充新版首页。

## 3. 真实痛点与方案（记 → 懂 → 绘 → 谋 → 忆）

- 痛点与人群：来源 `PROJECT_BRIEF.md`（面向所有在中国旅行的人；不写虚拟人物或虚构用户故事）。
- 5 步方案：来源 `PROJECT_BRIEF.md`「记 → 懂 → 绘 → 谋 → 忆」。
- 「先确认再写入 / 不编日期与感受 / 不伪造打卡证据」：来源 `AGENTS.md` 硬规则。
- 「9 种薄模式只在 Agent 内部使用、H5 不强制选模式」：来源 `AGENTS.md` 2026-12-19 注记与 `data/modes.json`。
- 「单文件 2.81 MB 可离线打开 / Node 24+ 原生服务」：来自构建产物与 `scripts/yuanlv-server.mjs`、`output/远旅使用指南.md`。

## 4. 产品与数据口径

- 472 目的地 = 338 优秀旅游城市 + 127 地级行政区 + 7 港澳台；34 个省级单元；三级阶梯 16 / 144 / 312：来自 `data/dataset_summary.json`。
- 447 个目的地配图 / 443 张 Wikimedia Commons 作品：来自 `output/远旅使用指南.md` 与 `output/city-views/credits.json`。
- 首页星海 / 行迹手记拆页、时间轴、山河护照、票根工坊（4 套模板、多图上传、实时预览、编辑面板、PNG 导出、我的票根）：来自本轮真实实现与浏览器验收记录（见 `build-report.md`）。
- 线上 Node 服务与账户同步：来自 `output/部署验收记录.md`、`scripts/yuanlv-server.mjs`。

## 5. AStudio 原生实据 4 格

| 格 | 素材 | 任务 | 时间 | 模型 |
| --- | --- | --- | --- | --- |
| /init 记录 | `output/evidence/01-init-record.png` | 扫描项目、改进 AGENTS.md | 2026-12-19 14:58 | Spark-X2.6 High |
| 模型 / 会话 | `output/evidence/02-model.png` | 确认运行模型与会话 | 2026-12-19 14:58 | Spark-X2.6 High |
| 规划输出 | `output/evidence/03a-plan.png` | 可执行 MVP 计划 | 2026-12-19 14:58 | Spark-X2.6 High |
| 执行轨迹 | `output/evidence/03b-trajectory.png` | 构建 / 修复阶段轨迹 | 2026-12-19 15:24 | Spark-X2.6 High |

- 自动化月报未启用，案例卡与实据 PDF 均如实标为「待补」，未用空状态截图冒充运行。

## 6. 页脚口径

- 地形与边界仅作研学示意（DataV 公开数据），非标准地图，不用于导航 / 测绘 / 出版；公开传播前请完成地图合规审查。
- 海拔 / 阶梯 / 地表 / 气候带以 `data/cities.json` 为准；实时信息请核实。
- 无虚拟人物、无示例打卡、无伪造验证；4K 沙盒为已有作品，本次新增 Agent 层 / 数据 / H5 / 真实运行与部署记录。
- 自动化月报未启用（待补）；微信 / QQ OAuth、真实短信 / 邮件等未接入，均已如实标注。
