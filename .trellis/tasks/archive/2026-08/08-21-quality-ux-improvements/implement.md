# Implementation Plan — Product quality and structured results improvements

## Ordered Checklist

1. **Start and guardrails**
   - 用户批准最终规划后运行 `task.py start`。
   - 完整读取 `trellis-before-dev` 及相关项目规范。
   - 更新 GitNexus 索引（如过期），并在修改每个现有函数、类或方法前执行 upstream impact；发现 HIGH/CRITICAL 风险先暂停告警。

2. **Repair deterministic browser fixtures**
   - 将合法测试图片迁移到稳定的 `tests/fixtures/`。
   - 修正 Playwright 引用，确认所有 Provider 请求都由测试拦截。
   - 先恢复现有 E2E 基线，避免后续改动掩盖夹具问题。

3. **Output limit and truncation visibility**
   - 增加 `2048 / 4096 / 8192` 类型、选项和默认 `4096` 的运行级选择器。
   - 将选择值贯穿 orchestrator、Provider 请求、运行快照和历史恢复。
   - 规范化 OpenAI/Anthropic 输出上限终止原因，在结果卡及历史详情展示截断提示。
   - 增加 Provider、reducer、页面与历史回归测试。

4. **Single-source model readiness**
   - 增加共享就绪判定与原因描述。
   - 更新自动选择、手动选择、运行前校验及配置变化同步。
   - 未就绪项禁选，展示具体原因与配置入口，并覆盖组件测试。

5. **Simple structured-result improvements**
   - 增加卡片内“表格 / 原文”切换。
   - 为对象数组增加行号、固定表头和局部滚动。
   - 不增加模态、单卡展开或复杂折叠。
   - 收紧 JSON 空白规则，加入深度/复杂度边界及大整数、非法/截断 JSON 测试。
   - 让 Arena 与历史详情复用相同行为。

6. **Feedback, accessibility and async resilience**
   - 为图片、运行、配置、历史、复制和持久化状态添加就地 alert/status 反馈。
   - 补充配置搜索名称、表单字段错误关联、焦点和 44px 操作目标。
   - 捕获历史加载/导出/清空、评价与配置写入错误；确保 loading 可退出、评价失败可回滚。

7. **Lightweight loading and visual polish**
   - 懒加载历史列表、历史详情与配置抽屉，添加轻量 Suspense fallback。
   - 同步 `theme-color`，确认新增 UI 全部使用 Tailwind CSS。
   - 保持图片固定预览区域和现有 Qwen-inspired 整体布局不变。

8. **Full verification and review**
   - 扩展 Playwright 场景并在五个规定视口验证无页面级水平溢出。
   - 检查空状态、图片状态、三模型结果、宽 JSON 表、配置、复制、评价、取消和重试。
   - 执行完整质量门禁、静态产物检查、GitNexus 变更影响检查和最终 diff 审阅。

## Validation Commands

```bash
npm ci
npm run typecheck
npm run lint
npm run test:coverage
npm run build
npm run verify:dist
npm run test:e2e
git diff --check
```

提交前额外执行 GitNexus `detect_changes`，对比 `main` 并确认只影响预期符号与执行流。

## Risky Areas and Rollback Points

- **Provider 终态映射**：错误归类可能改变成功/失败显示；与 reducer/UI 测试同批完成，可独立回退。
- **模型就绪判定**：会影响默认选择和运行按钮；先建立纯函数测试，再接入 UI。
- **JSON 解析器边界**：可能影响现有表格识别；保留原文回退，并以解析器测试锁定兼容行为。
- **历史异步处理**：评价回滚和 loading 状态容易出现竞态；按列表、详情、评价分小批验证。
- **路由懒加载**：可能影响测试定位或首屏 fallback；作为最后的独立优化批次，必要时单独回退。

## Pre-start Gate

- [x] 最新 `prd.md`、`design.md`、`implement.md` 已通过任务校验。
- [ ] 没有未解决的产品、范围、UX、兼容性或风险决策。
- [ ] 用户已在最终规划摘要之后明确批准实施。
- [ ] `trellis-before-dev` 和 GitNexus impact 检查已在产品代码修改前执行。
