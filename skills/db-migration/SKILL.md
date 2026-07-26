# DB Migration Skill

## 安全铁律

1. **先备份后变更** — 任何 DDL 前必须有备份
2. **小步快跑** — 一次迁移只做一类变更
3. **可回滚** — 每个 up 必须对应可执行的 down
4. **双环境验证** — staging 跑通后再上 production

## 执行流程

```
1. dry_run=true 生成 SQL 预览
2. 人工会签（迁移 > 100 万行需 DBA 审批）
3. 备份当前数据库
4. 执行迁移（带超时：5 分钟）
5. 验证 schema + 数据完整性
6. 若失败 → 自动回滚
```

## 危险操作清单

- ❌ DROP COLUMN 含有数据的列（必须先迁移到新列）
- ❌ 修改 ENUM 值（必须新建 + 迁移 + 删除）
- ❌ 一次性添加多个索引（分开执行）

参考 `references/backup-strategy.md` 和 `references/rollback-templates/`。