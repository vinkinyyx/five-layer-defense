# Testing Module Rules

> 适用范围：`tests/**` 目录

## 测试金字塔

```
        /\
       /E2E\         Playwright（关键用户旅程）
      /------\
     /  API  \       Vitest + Supertest（接口契约）
    /----------\
   /   Unit    \     Vitest（业务逻辑）
  /--------------\
```

覆盖率要求：

| 层 | 覆盖率目标 |
|----|----------|
| Service 层 | ≥ 90% |
| Repository 层 | ≥ 85% |
| 组件层 | ≥ 80% |
| 工具函数 | ≥ 95% |
| E2E 关键路径 | 100% 覆盖 |

## 编写规范

- 测试文件命名：`<unit>.spec.ts`（同目录或 `__tests__/`）
- 一个 it 只测一个行为；禁止连写多个断言在一个 it 里
- 测试数据：使用 factory（`tests/factories/`），禁止共享可变全局状态
- Mock：外部依赖一律 mock（DB / 第三方 API / 时间）
- 时间：使用 `vi.useFakeTimers()`，禁止 `Date.now()` 直接断言

## 禁止清单

- ❌ 测试中访问真实数据库（必须使用 testcontainers 或 mock）
- ❌ 测试中调用真实第三方 API
- ❌ 跳过测试（`.skip` / `.only`）合并到 main
- ❌ 编写依赖执行顺序的测试（必须独立可运行）

## 成功标准

- [ ] 所有测试通过且独立可重跑
- [ ] 覆盖率达标
- [ ] E2E 关键路径无 flaky