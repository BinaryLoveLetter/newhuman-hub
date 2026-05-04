$ref = $env:SUPABASE_PROJECT_REF
if (-not $ref) { Write-Host "ERROR: 请设置 SUPABASE_PROJECT_REF 环境变量"; exit 1 }
$token = $env:SUPABASE_ACCESS_TOKEN
if (-not $token) { Write-Host "ERROR: 请设置 SUPABASE_ACCESS_TOKEN 环境变量"; exit 1 }

$sql = Get-Content "supabase/migrations/014_chat_multimodal.sql" -Raw
$body = @{query=$sql} | ConvertTo-Json -Depth 10
$headers = @{
  "Authorization"="Bearer $token"
  "Content-Type"="application/json"
}
try {
  $resp = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/$ref/database/query" -Method POST -Headers $headers -Body $body -TimeoutSec 30
  Write-Host "SUCCESS: Migration 014 pushed"
} catch {
  Write-Host "ERROR: $($_.Exception.Message)"
}
