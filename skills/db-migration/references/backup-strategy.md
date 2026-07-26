# 备份策略

## 备份时机

| 变更类型 | 是否必须备份 | 保留时长 |
|---------|-------------|---------|
| DROP TABLE | 必须 | 永久 |
| ALTER TABLE 大表（>100 万行） | 必须 | 30 天 |
| CREATE INDEX | 推荐 | 7 天 |
| 小表 ALTER | 推荐 | 3 天 |

## 备份命令

```bash
pg_dump -Fc --schema=public \
  -h $DB_HOST -U $DB_USER \
  -d $DB_NAME \
  -f /backup/${DB_NAME}_$(date +%Y%m%d_%H%M%S)_${MIGRATION_NAME}.dump
```

## 备份验证

```bash
# 创建临时库还原验证
pg_restore -d postgres:///verify_tmp /backup/<file>.dump
```

## 自动清理

超过保留时长的备份由 `cron.d/cleanup-backups` 自动清理。