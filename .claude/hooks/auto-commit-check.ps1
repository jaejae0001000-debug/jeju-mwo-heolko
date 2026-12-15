# Stop hook: 작업이 끝났는데 커밋 안 된 변경이 있으면 Claude에게 커밋하라고 알려 줍니다.
# Claude가 변경 내용을 보고 제목을 직접 정해서 커밋합니다.
$ErrorActionPreference = 'SilentlyContinue'
$raw = [Console]::In.ReadToEnd()
try { $data = $raw | ConvertFrom-Json } catch { $data = $null }

# 이미 한 번 알렸으면 다시 막지 않음 (무한 반복 방지)
if ($data -and $data.stop_hook_active) { exit 0 }

$dir = $env:CLAUDE_PROJECT_DIR
if (-not $dir) { $dir = (Get-Location).Path }
$git = 'C:\Program Files\Git\cmd\git.exe'
if (-not (Test-Path $git)) { $git = 'git' }

$changes = & $git -C $dir status --porcelain 2>$null
# GitHub에 아직 안 올린 커밋 수
$ahead = & $git -C $dir rev-list --count '@{u}..HEAD' 2>$null
if (-not $ahead) { $ahead = 0 }

if ($changes) {
  $reason = "Uncommitted changes in the project. Check git status/diff, write a short Korean commit title describing what changed, run git add -A and git commit, then git push to GitHub (origin main). Tell the user the commit title in one line."
} elseif ([int]$ahead -gt 0) {
  $reason = "There are $ahead commit(s) not yet pushed to GitHub. Run git push (origin main) and tell the user in one line."
} else { exit 0 }
@{ decision = 'block'; reason = $reason } | ConvertTo-Json -Compress
exit 0
