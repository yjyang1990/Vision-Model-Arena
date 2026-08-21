# Qwen-inspired UI Refinement Design

## Design Direction

保留现有工具型布局，将 Qwen 首页的视觉语言映射为竞技场设计系统：

| Layer | Current role | Qwen-inspired target |
| --- | --- | --- |
| Canvas | 浅蓝灰应用背景 | 白色或接近白色主画布 |
| Soft surface | 卡片内辅助区域 | `#f7f8fc` 一类浅灰蓝功能面 |
| Primary | 蓝色主操作 | 更纯、更集中的蓝色主操作，白字 |
| Border | 较明显蓝灰边框 | 更浅的中性灰边框，只用于结构必要处 |
| Radius | 6px / 8px | 控件约 12px、卡片约 18-20px、主按钮胶囊 |
| Elevation | 多处轻阴影 | 默认无阴影，浮层保留单层柔和阴影 |
| Spacing | 紧凑工具布局 | 保持密度但增加区块呼吸空间 |

## Technical Boundary

```text
src/styles/index.css
  -> :root semantic tokens
  -> @theme inline Tailwind theme aliases
  -> global focus / motion / form primitives

Tailwind component classes
  -> AppShell / Button / ConfirmDialog / StatusBadge
  -> Arena / ResultCard / ModelConfigSheet
  -> History list / History detail
```

- 不改变 `core/`、`infrastructure/`、repositories、provider adapters 或 Arena orchestrator。
- 不引入新样式依赖；继续使用 Tailwind v4、`tailwind-merge` 和 Phosphor 图标。
- 通过语义变量改变全局基调，再对少量结构组件调整圆角、留白、边框和阴影，避免逐节点硬编码新颜色。
- 原设计图继续约束信息架构和关键几何，Qwen 参考主要影响视觉令牌与组件质感。
- 上传预览采用固定 290px 容器：预览画布 `flex-1 min-h-0 overflow-hidden`，图片使用 `h-full w-full object-contain`，底部文件信息与操作区 `shrink-0`。该结构预留图片加载空间并消除不同宽高比造成的布局偏移。
- 输出展示通过共享 `ModelOutput` 组件统一：纯解析器只识别完整合法的 JSON 对象/数组或 JSON 代码围栏，并以字符串词法保留原始数字；对象、对象数组、普通数组和嵌套结构映射为可横向滚动的语义表格，原始结果仍用于复制与持久化。

## Expected Files

- `src/styles/index.css`：语义颜色、圆角、阴影和 Tailwind theme token。
- `src/components/ui/Button.tsx`：胶囊/柔和按钮状态。
- `src/components/ui/ConfirmDialog.tsx`：大圆角、低阴影浮层。
- `src/app/AppShell.tsx`：更简洁顶栏与品牌区域。
- `src/features/arena/ArenaPage.tsx`：主工作区表面、上传区、提示词区和空状态。
- `src/features/arena/ResultCard.tsx`、`src/components/StatusBadge.tsx`：结果卡与状态层级。
- `src/features/model-config/ModelConfigSheet.tsx`：配置抽屉的输入、标签和底部操作区。
- `src/features/history/HistoryPage.tsx`、`HistoryDetailPage.tsx`：全局风格完整覆盖。
- UI 测试仅在需要锁定样式或可访问性契约时调整；业务测试不改语义。

## Compatibility and Rollback

- IndexedDB 内容、API Key 与当前运行状态不迁移。
- 旧浏览器数据可直接在新样式下读取。
- 回滚只需恢复视觉文件，不涉及存储或业务数据回滚。

## Risks

- 大圆角与增加留白可能降低桌面信息密度；通过保持现有网格宽度与结果卡最小高度控制。
- 全局令牌变化可能影响历史页或错误状态对比度；必须逐页视觉检查并测量关键文字对比度。
- 胶囊按钮可能不适合所有宽按钮；危险操作与抽屉底部 CTA 可使用统一高圆角，而非强制所有控件完全圆形。
