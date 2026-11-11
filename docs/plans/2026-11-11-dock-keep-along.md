# 方案：贴边停靠保留沿边方向坐标

状态：已确认（方案 A；存量数据不迁移）· 2026-11-11 按本方案落地
影响面：内容脚本球体交互 + ui 存储结构 + 后台消息契约 + 文档

## 1. 现状与问题

- 拖动本身是自由的（src/content/orb.js:220-233，clampPos 只限制球不出屏）。
- 松手时球心距最近边 ≤20px（orb.js:241-244）触发磁吸停靠 dockTo。
- dockTo 把坐标写死为该边的正中间（orb.js:166-174 dockOffset、182-189 dockTo），
  沿边方向的落点被直接丢弃 → 用户感知为“必定锁定浏览器边框中部”。
- 恢复 / 缩放路径同样只按“边中间”重算：
  启动恢复 src/content/main.js:118；视口变化 src/content/main.js:90-93。

## 2. 目标行为

- 磁吸触发条件不变（球心距边 ≤20px）。
- 触发停靠时：垂直于边的坐标贴边；沿边方向的坐标保留用户松手时的位置（夹取在视口内）。
- 双击停靠同样保留沿边坐标。
- 窗口缩放 / 侧边栏开合：停靠态重新贴边，沿边坐标尽量保留（越界则夹回边界）。
- 月牙收拢、悬停滑出 16px、单击开面板、位置记忆等交互不变。

## 3. 方案选型

### 方案 A（推荐）：ui 存储新增可选字段 dockPos

停靠时把完整坐标 {x, y} 存入 ui.dockPos；恢复 / 缩放时按 dockPos 的沿边坐标重建贴边位置。

- 优点：语义清晰（“停靠坐标”独立成字段）；旧数据无 dockPos → 精确回退旧的居中行为，
  无需启发式判断；读写双向兼容。
- 代价：存储多一个可选字段；后台白名单与 quorb/get 投影各同步加一个键。

### 方案 B（备选，不推荐）：复用 ui.pos 的语义

停靠时强制 savePos 存“当前停靠坐标”（现在是 home || pos，停靠时可能存的是旧的自由位置）。

- 优点：不新增字段，改动面更小（只动 orb.js / main.js）。
- 缺点：ui.pos 在停靠态含义改变；老数据首次恢复需要启发式判断“存的坐标像不像贴边坐标”，
  有误判空间；与旧版本回滚后语义不一致。

## 4. 数据结构变动（重点）

### 4.1 存储结构（chrome.storage.local 键 ui）

- 变动：新增可选字段 dockPos: {x, y} | null。其余字段（orbScope / pos / docked /
  hiddenOrigins / order）不变。
- 兼容性：
  - 旧数据 + 新代码：dockPos 缺失 → 按旧的“边中间”停靠（与旧版行为完全一致），无报错。
  - 新数据 + 旧代码（回滚场景）：旧后台白名单丢弃 dockPos、旧内容端不读取 → 完全忽略，
    行为回到旧版；残留字段留在本地存储中无害。
  - schemaVersion 不提升：字段为可选附加、读写双侧容错，符合渐进兼容原则。
- 存量数据迁移：**无**（旧版本从未保存过沿边坐标，物理上没有可迁移的数据；
  不迁移、不清理、不回填即默认方案）。
- 回滚成本：零（见上）。
- 风险等级：低。

### 4.2 消息契约

- quorb/ui:save 请求 payload 新增可选键 dockPos
  （src/background/service-worker.js:96 白名单需同步加键）。
- quorb/get 响应的 ui 新增可选键 dockPos
  （src/background/connections.js buildGetResponse 投影需同步）。
- 兼容性：旧内容脚本发新键会被旧后台白名单丢弃（降级安全）；
  新后台收到不含 dockPos 的旧消息 → patch 缺键不覆盖，安全。
  主要风险：漏加白名单 / 投影会导致保存被**静默丢弃**（功能失效但不报错）——用单元测试覆盖。

### 4.3 其余数据结构

- 数据库表结构 / Schema：无
- Manifest（权限 / 入口）：无
- 配置文件结构：无
- TS 类型定义：无（本仓库为纯 JS，无类型文件；代码内默认值形状见改动清单第 6 / 11 项）

## 5. 改动清单（逐项）

| # | 文件 | 位置（函数 / 行） | 改动 | 风险 | 原因 | 收益 |
|---|------|------------------|------|------|------|------|
| 1 | src/shared/geometry.js | 新文件（约 40 行） | 纯函数：ORB、dockAlong(side,pos)、dockOffset(side,along,W,H)、clampAlong、resolveDock(side,fromPos,W,H) | 低：无 DOM / chrome 依赖，node --test 直测 | 停靠几何是纯逻辑，放 shared/ 符合仓库分层 | 沿边保留逻辑一处实现、多处复用、可回归 |
| 2 | src/content/orb.js | ORB 常量（11 行） | 改为从 geometry 重导出 | 低 | geometry.js 需要 ORB 做夹取，保持单一来源 | panel.js 等现有 import 不受影响 |
| 3 | src/content/orb.js | dockTo（183 行） | dockOffset(side) → resolveDock(side, state.pos, innerWidth, innerHeight) | 低：pointerup（243）/ dblclick（257）调用方签名不变 | 松手 / 双击时保留沿边坐标 | 核心诉求落地 |
| 4 | src/content/orb.js | savePos（201-204） | payload 增加 dockPos: docked ? pos : null | 低 | 持久化停靠坐标供恢复使用 | 位置记忆完整 |
| 5 | src/content/main.js | import（8 行） | dockOffset 换为 geometry.resolveDock | 低 | 无 | 无 |
| 6 | src/content/main.js | state.ui 默认值（29 行） | 加 dockPos: null | 低：仅本地默认形状，真实值来自 quorb/get | 默认形状与存储一致 | 无 |
| 7 | src/content/main.js | 启动恢复（118 行） | clampPos(resolveDock(docked, r.ui.dockPos, W, H))；dockPos 缺失自动回退居中 | 低：null / 非法时走居中分支 = 旧行为 | 恢复用户停靠位置 | 重启 / 换标签页位置正确 |
| 8 | src/content/main.js | resize 停靠分支（90-93） | dockOffset(docked) → resolveDock(docked, dockBase, W, H)（以 dockBase 为准，避开悬停滑出的 ±16 偏移） | 低 | 视口变化后保留沿边坐标 | 缩放 / 侧边栏开合不跳回中部 |
| 9 | src/background/service-worker.js | ui:save 白名单（96 行） | 数组加 'dockPos' | 低（漏加则保存被静默丢弃） | 消息契约同步 | 无 |
| 10 | src/background/connections.js | buildGetResponse（152、171-173） | ui 默认值与投影加 dockPos | 低（漏加则恢复拿不到坐标） | 消息契约同步 | 无 |
| 11 | src/lib/store.js | getUi 默认值（85）+ 注释（32） | 加 dockPos: null，注释补字段 | 低 | 默认形状一致 | 无 |
| 12 | test/unit/geometry.test.js | 新文件 | 四组用例：dockAlong 映射 / dockOffset 居中回退 / resolveDock 保留与夹取 / 旧数据回退 | 低 | 几何逻辑回归 | 防止后续改动回退行为 |
| 13 | docs/architecture.md | ui schema（156 行）、消息契约表（258 行） | 补 dockPos | 无 | 文档与实现一致 | 无 |
| 14 | design/DESIGN.md | 交互描述（120 行） | 磁吸描述补“保留沿边位置” | 无 | 无 | 无 |
| 15 | README.md | 交互（35 行） | 同上措辞 | 无 | 无 | 无 |

### 明确无改动项

- src/content/bridge.js reload（20 行已有 !state.docked 保护，停靠态不被 reload 覆盖）：无
- src/content/panel.js placePanel（基于球心实时坐标取位，自动适配任意沿边位置）：无
- src/content/ui.css、options、sidepanel：无
- src/lib/migrate.js（v1→v2 迁移无沿边坐标可带，缺字段即回退居中）：无
- manifest.json：无
- 存量数据迁移 / 清理：无（见 §4.1；老停靠状态升级后首次恢复仍为居中，
  下一次贴边停靠起即按新行为记忆 —— 请确认接受此范围）

## 6. 验证

1. npm run check（语法 + 构建）、npm test（新增 geometry 用例 + 既有用例全绿）。
2. 手动（chrome://extensions 重载扩展）：
   - 拖球到左边框约 1/4 高度松手 → 停在左边缘 1/4 高度，月牙 + 悬停滑出正常；
   - 拖到四角分别松手 → 贴最近边、沿边坐标夹在视口内；
   - 双击 → 保留沿边坐标停靠；再双击 → 解停靠；
   - 关闭标签页重开 / 重启浏览器 → 停靠位置按沿边坐标恢复；
   - 窗口缩放、开合侧边栏 → 重新贴边、沿边坐标保留或夹回；
   - （可选）切回旧版构建 → 旧代码忽略 dockPos，行为恢复旧版居中停靠。

## 7. 回滚方案

代码整体 git revert 即可；已写入的 ui.dockPos 字段残留在本地存储中，
旧代码不读不写，无清理必要。
