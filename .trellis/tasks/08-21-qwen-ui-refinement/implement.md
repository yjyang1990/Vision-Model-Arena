# Implementation Plan

## Ordered Steps

1. 对拟修改的 React 组件逐一执行 GitNexus upstream impact analysis；遇到 HIGH/CRITICAL 先报告影响范围。
2. 更新 `src/styles/index.css` 的 Qwen-inspired 语义令牌，并确认 Tailwind v4 全局入口、`@theme inline` 和唯一 CSS 文件约束。
3. 调整共享 UI 原语：`Button`、`ConfirmDialog`、`StatusBadge`、顶栏。
4. 调整 Arena 首页、上传区、提示词配置、空结果与结果卡片；保持 DOM 语义和业务回调不变。
5. 调整模型配置抽屉、历史列表和历史详情，完成全局一致性覆盖。
6. 运行静态检查、自动测试和生产构建。
7. 使用应用内浏览器在 375、768、1024、1440、1536x1024 视口进行视觉与可操作性验收，并复测核心流程。
8. 运行 GitNexus `detect-changes`，确认没有业务、存储或 provider 流程被意外改动。

## Validation

```bash
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run verify:dist
git diff --check
```

真实浏览器验证：

- 首页空状态与配置抽屉；
- 图片已上传与结果已完成状态；
- 历史列表和详情；
- 连接测试按钮、API Key 遮罩、确认弹窗焦点；
- 五个规定视口的溢出、可见性和触控目标。

## Rollback Points

- 第一层：只恢复语义令牌，组件 utility 仍可使用旧值。
- 第二层：按共享组件、Arena、配置/历史三个批次回滚视觉 class。
- 不需要数据库、IndexedDB 或 API 配置回滚。
