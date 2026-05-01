param(
    [string]$ProjectRef = "vqihkqlyugkwwsokzbpk",
    [string]$AccessToken = "sbp_260e4ba71da538b24fef79910eb671f191dcebe0"
)

$headers = @{
    "Authorization" = "Bearer $AccessToken"
    "Content-Type"  = "application/json"
}

$uri = "https://api.supabase.com/v1/projects/$ProjectRef/database/query"

$queries = @(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('workflows','workflow_executions') ORDER BY table_name;",
    "SELECT indexname FROM pg_indexes WHERE tablename IN ('workflows','workflow_executions') ORDER BY tablename, indexname;",
    "SELECT policyname, tablename FROM pg_policies WHERE tablename IN ('workflows','workflow_executions') ORDER BY tablename, policyname;",
    "SELECT tgname, relname FROM pg_trigger t JOIN pg_class c ON t.tgrelid = c.oid WHERE relname IN ('workflows','workflow_executions') AND tgname NOT LIKE 'RI_%';",
    "SELECT name, category, is_template FROM public.workflows;"
)

foreach ($q in $queries) {
    Write-Host "`n=== Query: $($q.Substring(0, [Math]::Min(80, $q.Length)))... ==="
    $body = @{query = $q} | ConvertTo-Json -Compress
    try {
        $resp = Invoke-RestMethod -Uri $uri -Method Post -Headers $headers -Body ([System.Text.Encoding]::UTF8.GetBytes($body)) -TimeoutSec 30
        Write-Host ($resp | ConvertTo-Json -Depth 5)
    } catch {
        Write-Host "ERROR: $($_.Exception.Message)"
    }
}
