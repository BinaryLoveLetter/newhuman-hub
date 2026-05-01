$sql = Get-Content "supabase/migrations/014_chat_multimodal.sql" -Raw
$body = @{query=$sql} | ConvertTo-Json -Depth 10
$headers = @{
  "Authorization"="Bearer sbp_260e4ba71da538b24fef79910eb671f191dcebe0"
  "Content-Type"="application/json"
}
try {
  $resp = Invoke-RestMethod -Uri "https://api.supabase.com/v1/projects/vqihkqlyugkwwsokzbpk/database/query" -Method POST -Headers $headers -Body $body -TimeoutSec 30
  Write-Host "SUCCESS: Migration 014 pushed"
} catch {
  Write-Host "ERROR: $($_.Exception.Message)"
}
