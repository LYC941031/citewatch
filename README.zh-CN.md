# citewatch

**盯住 AI 回答引用了谁。** citewatch 测量 AI 回答引擎——Perplexity、
ChatGPT/OpenAI、豆包等——是否引用你的品牌或网站：引用率多少、
排第几位、竞品占了多少。它同时以 MCP server、Claude Code 技能
和 CLI 三种形态运行，全部在本地、用你自己的 API key。

[English README](README.md)

## 为什么再做一个 GEO 工具？

市面上的工具大多测网站「就绪度」打分，或靠灰色抓取服务爬消费端
App。citewatch 测的是**真实引用结果随时间的变化**，方法论来自
4 轮对生产环境的真实复测：

- **逐渠道分母，永不合并。** `api:perplexity-sonar` 与
  `manual:doubao-app` 是两个不同的系统，引用率分开报、永远带
  分母（`2/9`，不是光秃秃的 `22%`）。
- **未测得 ≠ 0。** 被登录墙、验证码、次数上限挡住的题不进分母，
  单独列示并说明原因；整轮被挡记为「不可观测」，不记 0%。
- **行内引用 vs 仅来源列表**分级，并记录来源位次。
- **连续性**：每页的被引天数 ÷ 可观测天数。单轮只是样本，
  连续性才是趋势。
- **竞品份额** + 「竞品被引、你未被引」题清单——你的内容缺口，
  按优先级排好。
- **只用官方 API + 手动导入。** 不自动化消费端 UI、不绕登录墙
  与验证码、不抓取。豆包 App、ChatGPT App 等消费端表面由你
  自己提问、粘贴导入测量。

## 真实数据演示

[`examples/aiunlockhub/`](examples/aiunlockhub/) 收录了 5 轮真实
复测（2026-11-30 至 2026-12-06，完整的 7 天测试）：一个真实内容
站在 Perplexity、ChatGPT、豆包三家的引用记录，包括整轮被登录墙
挡住的那一轮。生成的报告与人工记录逐项吻合：

- 可观测天数 **4 天**（2026-12-01 整轮被挡，已排除而非记 0）
- Perplexity 合计被引 **9/39 = 23.1%**（ChatGPT 0/40、豆包
  0/39，全部引用来自 Perplexity）
- 035 黄金期货 V 型反转：被引 **4/4** 天，首轮后均为行内引用
- 022 育儿补贴：被引 **3/4** 天，位次 5 → 5 → 3，从仅来源列表
  升级为行内引用——最后一轮掉出
- 013 A 股大涨：被引 **2/4** 天，两次都只是来源列表出现
  （20/20、10/11），从未进正文行内

自己跑一遍：`npm run demo`。

## 快速开始

需要 Node ≥ 20。

```bash
export PERPLEXITY_API_KEY=...   # 和/或 OPENAI_API_KEY
npx citewatch init --brand "珀莱雅" --domains proya.com --competitors "薇诺娜:winona.cn" --locale zh-CN
npx citewatch questions --template --category "国产美妆护肤"
npx citewatch estimate --platforms perplexity,openai
npx citewatch run --platforms perplexity,openai --yes
npx citewatch report --site-check
```

报告输出到 `.citewatch/reports/`（Markdown + 单文件 HTML）。
全部状态是 `.citewatch/` 里的 JSON——可 git 版本化、可 diff、
数据归你。每轮原始 API 响应都会存档，检测规则升级后可回放重算。

测豆包 App 等消费端表面：自己在 App 里逐题提问后导入：

```bash
npx citewatch import --label doubao-app --file entries.json
```

## MCP server

```json
{
  "mcpServers": {
    "citewatch": { "command": "npx", "args": ["-y", "citewatch", "mcp"] }
  }
}
```

11 个工具：`geo_init_project`、`geo_set_questions`、
`geo_estimate_cost`、`geo_run_audit`（需先确认费用）、
`geo_import_manual`、`geo_get_metrics`、`geo_compare_rounds`、
`geo_check_site`、`geo_suggest_fixes`、`geo_generate_report`、
`geo_list_rounds`。

## Claude Code 技能

`geo-audit` 技能（[`skills/geo-audit/`](skills/geo-audit/)）带
Agent 走完整个闭环：问题集设计 → 费用预估 → 跑审计 → 解读 →
修复草案 → 约定复测，方法论纪律内置。通过插件清单
（`.claude-plugin/plugin.json`）安装，或把文件夹拷进
`.claude/skills/`。技能格式是跨工具的 Agent Skills 标准，Codex、
Cursor 等兼容工具也能读。

## 测什么 / 不测什么

**测：** 引用率、行内引用率、提及率、竞品份额、来源位次、
被引页面、多轮连续性——逐渠道、带分母，数据来自官方 API 与
人工采集的消费端记录。

**不测：** 不承诺「保证被引用」，不自动化消费端 App，不绕
登录墙与验证码，不抓取 Google AI Overviews，不把一切压成一个
「AI 分数」。API 表面不等于消费端表面，每份报告都会写明。
详见 [docs/methodology.md](docs/methodology.md)。

## 成本

citewatch 本身免费。API 测量按各平台对你的 key 的计价收费
（按 2026-12-05 核实价目表，30 题一轮 Perplexity 约 $0.28）；
每次运行前先打印预估并要求确认。详见
[docs/pricing.md](docs/pricing.md)。

## 路线图

- v0.2：DeepSeek、通义千问 runner（接口已预留，解析器待实测
  响应后定稿）
- v1.1：Claude、Grok runner；豆包搜索 API 渠道（标注为 API
  表面，绝不冒充豆包 App）
- 明确不做：Gemini grounding（其条款限制链接存储）、任何消费端
  UI 自动化

详见 [docs/runners-roadmap.md](docs/runners-roadmap.md)。

## 开发

```bash
npm install
npm run demo   # 构建 demo 项目与报告，验证验收数字
npm test       # 32 个测试：检测、分母、连续性、runner、报告
```

## 许可证

MIT
