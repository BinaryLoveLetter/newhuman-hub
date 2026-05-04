param(
    [string]$SqlFile,
    [string]$ProjectRef = "",
    [string]$AccessToken = ""
)

if (-not $ProjectRef) { $ProjectRef = $env:SUPABASE_PROJECT_REF }
if (-not $ProjectRef) { Write-Host "ERROR: 请设置 SUPABASE_PROJECT_REF 环境变量或传入 -ProjectRef 参数"; exit 1 }
if (-not $AccessToken) { $AccessToken = $env:SUPABASE_ACCESS_TOKEN }
if (-not $AccessToken) { Write-Host "ERROR: 请设置 SUPABASE_ACCESS_TOKEN 环境变量或传入 -AccessToken 参数"; exit 1 }

$sql = [System.IO.File]::ReadAllText($SqlFile, [System.Text.Encoding]::UTF8)

$body = New-Object System.Collections.Hashtable
$body["query"] = $sql

$jsonBody = $body | ConvertTo-Json -Depth 10 -Compress

$headers = @{
    "Authorization" = "Bearer $AccessToken"
    "Content-Type"  = "application/json"
}

$uri = "https://api.supabase.com/v1/projects/$ProjectRef/database/query"

try {
    $response = Invoke-RestMethod -Uri $uri -Method Post -Headers $headers -Body ([System.Text.Encoding]::UTF8.GetBytes($jsonBody)) -TimeoutSec 60
    Write-Host "SUCCESS: Migration pushed successfully"
    Write-Host ($response | ConvertTo-Json -Depth 5)
} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
    if ($_.Exception.Response) {
        $reader = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream())
        Write-Host "Response: $($reader.ReadToEnd())"
    }
}
