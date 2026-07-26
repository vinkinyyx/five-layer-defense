#!/usr/bin/env pwsh
# rules/ci/check-rules.ps1
# CI 拦截脚本：扫描本次 diff，命中禁止清单则拒绝合并
# 用法：在 PR 检查流程中调用
#   pwsh rules/ci/check-rules.ps1 -ChangedFiles "<file1>,<file2>..."

param(
    [Parameter(Mandatory = $true)]
    [string]$ChangedFiles
)

$ErrorActionPreference = 'Stop'
$violations = @()
$changedPaths = $ChangedFiles -split ',' | ForEach-Object { $_.Trim() } | Where-Object { $_ }

# ───── 全局禁止模式 ─────
$globalForbiddenPatterns = @(
    @{ Pattern = 'rm\s+-rf'; Reason = 'rm -rf 禁止在任何提交中出现' },
    @{ Pattern = '--force'; Reason = '禁止 force push' },
    @{ Pattern = 'force\s+push'; Reason = '禁止 force push' },
    @{ Pattern = 'DROP\s+TABLE'; Reason = '禁止 DROP TABLE，必须走迁移流程' },
    @{ Pattern = 'TRUNCATE'; Reason = '禁止 TRUNCATE' },
    @{ Pattern = 'console\.log'; Reason = '生产代码禁止 console.log' },
    @{ Pattern = 'TODO:?\s*需确认'; Reason = '未确认 TODO 必须在合并前解决' }
)

# ───── 硬编码密钥检测 ─────
$secretPatterns = @(
    @{ Pattern = 'AKIA[0-9A-Z]{16}'; Reason = '疑似 AWS Access Key' },
    @{ Pattern = 'sk-[a-zA-Z0-9]{32,}'; Reason = '疑似 OpenAI API Key' },
    @{ Pattern = 'ghp_[a-zA-Z0-9]{36}'; Reason = '疑似 GitHub Token' },
    @{ Pattern = '-----BEGIN (RSA |OPENSSH |)PRIVATE KEY-----'; Reason = '疑似私钥' }
)

# ───── 业务代码扫描 ─────
foreach ($file in $changedPaths) {
    if (-not (Test-Path $file)) { continue }
    $ext = [System.IO.Path]::GetExtension($file)
    if ($ext -notin @('.ts', '.tsx', '.js', '.jsx', '.sql', '.sh', '.ps1', '.yml', '.yaml')) { continue }

    $content = Get-Content $file -Raw -ErrorAction SilentlyContinue
    if (-not $content) { continue }

    foreach ($rule in $globalForbiddenPatterns) {
        if ($content -match $rule.Pattern) {
            $violations += "[$file] $($rule.Reason) (匹配: $($rule.Pattern))"
        }
    }
    foreach ($rule in $secretPatterns) {
        if ($content -match $rule.Pattern) {
            $violations += "[$file] $($rule.Reason)"
        }
    }
}

# ───── 输出结果 ─────
if ($violations.Count -eq 0) {
    Write-Host "✓ Rule 检查通过：$($changedPaths.Count) 个文件无违规" -ForegroundColor Green
    exit 0
} else {
    Write-Host "✗ Rule 检查失败：发现 $($violations.Count) 项违规" -ForegroundColor Red
    $violations | ForEach-Object { Write-Host "  - $_" -ForegroundColor Yellow }
    exit 1
}