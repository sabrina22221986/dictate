# Dictate — 英文听写小工具

纯前端英文听写练习工具，支持中英文两个独立界面，部署在 GitHub Pages，无需后端服务器。

## 在线访问

| 版本 | 地址 |
|------|------|
| 中文版 | https://sabrina22221986.github.io/dictate/ |
| 英文版 | https://sabrina22221986.github.io/dictate/en/ |
| **离线版（中文）** | https://sabrina22221986.github.io/dictate/offline/ |
| **离线版（英文）** | https://sabrina22221986.github.io/dictate/offline/en/ |

离线版无需联网，可下载 `web-offline/`（中文）或 `web-offline-en/`（英文）文件夹到本地使用（双击 `index.html` 即可打开）。

### iPad / 平板

中文版、英文版、离线版（中/英）均已针对 iPad 优化：

- 支持 iOS 安全区域（刘海屏 / 横屏边缘）
- 触摸控件最小点击区域 44px
- 768px 以上放大字号与输入框，听写页输入框更易操作
- 横屏时首页词表与错题集左右分栏显示（中文版、离线版）
- 可添加到 iPad 主屏幕，以 Web App 方式全屏使用

## 功能概览

- **词表输入**：每行一个单词，或用逗号、空格分隔
- **拼写校验**：开始听写前联网校验单词是否存在（dictionaryapi.dev + datamuse.com）
- **随机听写**：Fisher-Yates 打乱顺序，Web Speech API 朗读
- **作答反馈**：输入答案并确认后，显示正确答案、中文/英文释义、对错
- **结果报告**：本次正确率 + 拼写 diff 高亮
- **累计统计**：localStorage 保存历史正确率（中英文分开计数）

## 项目结构

```
dictate/
├── web/                    # 中文版（部署到站点根路径 /）
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── app.js          # 主状态机、三屏切换、事件绑定
│       ├── parser.js       # 词表解析
│       ├── shuffler.js     # 随机打乱
│       ├── speech.js       # Web Speech API 封装
│       ├── dictionary.js   # 单词拼写校验
│       ├── translation.js  # 中文释义（MyMemory + 词典回退）
│       ├── grader.js       # 批改与 diff
│       └── stats.js        # 累计正确率
│
├── web-en/                 # 英文版（部署到 /en/）
│   └── （结构同 web/，UI 与文案为英文，释义为英文 definition）
│
├── web-offline/            # 离线版·中文（部署到 /offline/，可本地双击打开）
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── app.js          # 单文件逻辑，无 ES Module，无网络请求
│       └── word-dict.js    # 内置常用词中文释义，可自行扩展
│
├── web-offline-en/         # 离线版·英文（部署到 /offline/en/，可本地双击打开）
│   └── （结构同 web-offline/，UI 与释义为英文）
│
├── .github/workflows/
│   └── pages.yml           # GitHub Pages 自动部署（合并 web + web-en + offline）
│
├── tests/
│   └── test_dictation_logic.py
│
└── tools/                  # 项目脚手架工具（与听写无关，可选）
```

## 技术方案

| 项目 | 选型 |
|------|------|
| 架构 | 方案 A：纯静态前端，无构建步骤 |
| 语音 | Web Speech API（`SpeechSynthesisUtterance`） |
| 拼写校验 | [Free Dictionary API](https://dictionaryapi.dev/) |
| 拼写建议 | [Datamuse API](https://www.datamuse.com/api/) |
| 中文释义 | [MyMemory 翻译 API](https://mymemory.translated.net/) |
| 数据持久化 | `localStorage`（词表、累计统计） |
| 部署 | GitHub Actions → GitHub Pages |

### 三屏流程

```
输入词表 → 校验拼写 → 随机听写 → 确认答案（显示释义）→ 下一题 → 结果报告
   setup      setup       dictate      dictate              dictate    result
```

### localStorage 键名

| 键 | 用途 | 版本 |
|----|------|------|
| `dictate_word_list` | 保存词表 | 中文 |
| `dictate_stats` | 累计统计 | 中文 |
| `dictate_word_list_en` | 保存词表 | 英文（在线） |
| `dictate_stats_en` | 累计统计 | 英文（在线） |
| `dictate_word_list_offline` | 保存词表 | 离线·中文 |
| `dictate_stats_offline` | 累计统计 | 离线·中文 |
| `dictate_word_list_offline_en` | 保存词表 | 离线·英文 |
| `dictate_stats_offline_en` | 累计统计 | 离线·英文 |

## 本地开发

### 离线版（推荐无网络时使用）

**直接双击** `web-offline/index.html`（中文）或 `web-offline-en/index.html`（英文）即可打开，无需安装、无需联网。

也可将整个 `web-offline/` 或 `web-offline-en/` 文件夹复制到 U 盘或其他电脑使用。

中文释义来自内置词典（约 200 个常用词）。要添加更多词，编辑对应目录下的 `js/word-dict.js`。

### 在线版（需 HTTP 服务）

```powershell
# 中文版
cd web
python -m http.server 8080
# 打开 http://localhost:8080

# 英文版
cd web-en
python -m http.server 8081
# 打开 http://localhost:8081
```

模拟 GitHub Pages 合并部署（可选）：

```powershell
mkdir _site\en
Copy-Item -Recurse web\* _site\
Copy-Item -Recurse web-en\* _site\en\
cd _site
python -m http.server 8080
# 中文: http://localhost:8080/
# 英文: http://localhost:8080/en/
```

### 运行测试

```powershell
.\venv\Scripts\Activate.ps1
pytest tests/test_dictation_logic.py -q
```

## 部署到 GitHub Pages

推送到 `main` 分支后，GitHub Actions 自动：

1. 将 `web/` 复制到站点根目录
2. 将 `web-en/` 复制到 `/en/` 子目录
3. 将 `web-offline/` 复制到 `/offline/` 子目录
4. 将 `web-offline-en/` 复制到 `/offline/en/` 子目录
5. 发布到 GitHub Pages

```powershell
git add .
git commit -m "[Cursor] your message"
git push
```

首次部署需在 GitHub 仓库 **Settings → Pages → Build and deployment** 中选择 **GitHub Actions**。

## 分发给他人

只需发送 `web/` 或 `web-en/` 文件夹（各 7+ 个文件），对方用 `python -m http.server` 即可本地使用；或直接分享 GitHub Pages 链接。

## 将来拓展建议

### 功能

- [ ] 错题再练（仅重听写错误单词）
- [ ] 听写过程中可调节语速 / 重复次数
- [ ] 词表导入/导出（JSON、CSV）
- [ ] 结果页展示每词中文释义
- [ ] 多用户 / 云端同步（需后端或 Firebase）

### 技术

- [ ] **方案 B**：接入 FastAPI + edge-tts，提升语音质量
- [ ] 抽取 `web/js` 与 `web-en/js` 公共逻辑到 `shared/`，减少重复维护
- [ ] 引入 i18n 配置文件，替代两套完整代码
- [ ] 添加 Playwright 端到端测试
- [ ] PWA 支持（离线缓存静态资源，语音仍依赖浏览器）

### 新增语言版本

1. 复制 `web-en/` 为新目录（如 `web-ja/`）
2. 翻译 `index.html` 与各 JS 文件中的 UI 文案
3. 在 `.github/workflows/pages.yml` 中增加复制步骤
4. 在现有版本页面添加语言切换链接

### 修改部署路径

编辑 `.github/workflows/pages.yml` 中的 `Build combined site` 步骤，调整 `_site` 目录结构即可。

## 已知限制

- 语音质量依赖浏览器和操作系统（推荐 Chrome / Edge / Safari）
- 拼写校验和释义加载需要联网
- **免费词典 API（dictionaryapi.dev）偶尔不稳定**，会返回 522/超时，此时可勾选「跳过拼写校验」
- 极生僻词或专有名词可能被词典 API 误判
- 累计统计仅存于本机浏览器，清除网站数据会丢失
- iOS Safari 首次播放语音需用户点击操作（浏览器安全策略）

### 校验失败 / 提示连网

若已联网但仍失败，通常是 **词典 API 服务暂时不可用**（不是你的网络问题）。当前版本已：

- 自动重试 3 次
- 主词典失败时改用 Datamuse 备用校验
- 提供「跳过拼写校验」选项


## 许可证

MIT
