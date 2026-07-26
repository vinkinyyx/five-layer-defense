# Code Review Skill

## 审查维度

### 1. 正确性
- 业务逻辑是否符合需求
- 边界条件是否处理
- 错误处理是否完整
- 类型是否准确

### 2. 安全性
- SQL 注入 / XSS / CSRF
- 硬编码密钥 / Token
- 权限校验是否到位
- 输入校验是否完整

### 3. 性能
- N+1 查询
- 不必要的循环
- 大数据量操作未分页
- 缺少索引的查询

### 4. 规范
- ESLint / Prettier 通过
- 文件边界合规
- 测试覆盖达标
- 文档同步更新

## 输出格式

```json
{
  "verdict": "approve | request_changes | comment",
  "comments": [
    {
      "file": "src/auth/login.ts",
      "line": 42,
      "severity": "blocker | major | minor | nit",
      "category": "security | performance | correctness | style",
      "message": "具体建议"
    }
  ],
  "summary": "整体评价"
}
```

## 阻塞规则（必须 request_changes）

- 安全漏洞
- 业务逻辑错误
- 测试覆盖率 < 80%
- 触发禁止清单（见 `AGENTS.md`）