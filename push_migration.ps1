param(
    [string]$SqlFile,
    [string]$ProjectRef = "vqihkqlyugkwwsokzbpk",
    [string]$AccessToken = "sbp_260e4ba71da538b24fef79910eb671f191dcebe0"
)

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
