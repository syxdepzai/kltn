param(
    [string]$RemoteHost = "192.168.152.10",
    [int]$RemotePort = 4444,
    [int]$TimeoutSec = 30
)

$result = @{
    ever_established   = $false
    first_ts           = $null
    last_ts            = $null
    duration_sec       = 0
    states_observed    = @{}
    method             = "none"
    samples            = 0
}

$deadline = (Get-Date).AddSeconds($TimeoutSec)
$first_seen = $null
$last_seen = $null

while ((Get-Date) -lt $deadline) {
    $result.samples++

    # Primary: Get-NetTCPConnection, all states
    $conns = $null
    try {
        $conns = Get-NetTCPConnection -RemoteAddress $RemoteHost `
            -RemotePort $RemotePort -ErrorAction Stop
        if ($conns) { $result.method = "Get-NetTCPConnection" }
    } catch {
        # Fallback netstat - always available, no admin needed
        $ns = netstat -ano | Select-String "$RemoteHost`:$RemotePort\s+ESTABLISHED"
        if ($ns) {
            $result.method = "netstat"
            if (-not $first_seen) { $first_seen = Get-Date }
            $last_seen = Get-Date
            $result.ever_established = $true
            $result.states_observed["ESTABLISHED"] = $true
        }
        Start-Sleep -Milliseconds 500
        continue
    }

    foreach ($c in $conns) {
        $s = $c.State.ToString()
        $result.states_observed[$s] = $true
        if ($s -eq "Established") {
            if (-not $first_seen) { $first_seen = Get-Date }
            $last_seen = Get-Date
            $result.ever_established = $true
        }
    }

    Start-Sleep -Milliseconds 500
}

if ($first_seen) {
    $result.first_ts     = $first_seen.ToString("o")
    $result.last_ts      = $last_seen.ToString("o")
    $result.duration_sec = [math]::Round(($last_seen - $first_seen).TotalSeconds, 2)
}
$result.states_list = $result.states_observed.Keys -join ","

$result | ConvertTo-Json -Compress
