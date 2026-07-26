# Frontend Module Rules

> 适用范围：`src/frontend/**` 目录下所有代码
> 加载时机：Implementer / Reviewer 触及前端代码时

## 文件边界

- 可写：`src/frontend/**`、`src/shared/types/**`、`tests/frontend/**`
- 只读：`src/backend/**`、`src/database/**`、`infra/**`
- 禁止：跨模块直接调用业务逻辑（通过 `src/shared/api/**` 间接调用）

## 代码规范

- 组件文件 ≤ 300 行；超过则拆分
- Hooks 必须以 `use` 开头，文件名同 Hook 名
- Props 必须显式定义 interface，禁止 `React.FC`
- 状态：组件局部 state → Zustand store → 服务端状态（tRPC query）
- 样式：Tailwind 工具类 + CSS Modules；禁止内联 style 写业务样式

## 禁止清单

- ❌ 使用 `any` 或 `@ts-ignore`（必须给类型或 `unknown`）
- ❌ 在组件中写业务逻辑（抽到 service 层）
- ❌ 直接操作 DOM（通过 React 重渲染）
- ❌ 引入 Redux、MobX（统一 Zustand）
- ❌ 引入 styled-components、emotion（统一 Tailwind）
- ❌ `console.log` / `debugger` 进入生产代码

## 成功标准

- [ ] `pnpm typecheck` 通过
- [ ] `pnpm lint` 零 error
- [ ] `pnpm test` 全部通过
- [ ] 新组件有对应的 Vitest 单测
- [ ] 关键交互有 Playwright E2E 覆盖