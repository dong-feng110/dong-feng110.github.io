#Requires -Version 7.0
<#
.SYNOPSIS
  把安装包发到 GitHub Releases，并打印一条“点一下就能下载”的直链。

.DESCRIPTION
  为什么不在后台网页里传大文件：
  浏览器发 Git blob 时，文件要先转成 Base64 塞进 JSON（体积 ×1.33），
  GitHub 对单个请求体有硬上限，78.5 MB 的包会变成约 104.7 MB 请求体，直接 422。
  这个脚本用 curl 以二进制流的方式直接传到 Releases 上传接口，不经过 Base64，
  单文件支持到 2 GB（受账号 LFS 配额限制），而且不限下载流量。

.PARAMETER File
  安装包在本机的完整路径，例如 D:\build\LedgerApp-Setup-0.1.4.exe

.PARAMETER Tag
  Release 的标签名，例如 v0.1.4。已存在就复用，不存在会自动创建。

.PARAMETER Title
  Release 标题，默认与 Tag 相同。

.PARAMETER Notes
  Release 说明，可写更新日志。

.PARAMETER Repo
  仓库，默认本站仓库 owner/repo。

.PARAMETER Token
  GitHub 令牌。也可以放在环境变量 GITHUB_TOKEN 或 GH_TOKEN 里（推荐）。
  脚本不会回显令牌，也不会把令牌写到磁盘。

.PARAMETER DryRun
  只检查文件与参数，不发起任何网络请求。

.EXAMPLE
  $env:GITHUB_TOKEN = 'github_pat_xxx'
  pwsh -File tools\publish-release.ps1 -File D:\build\LedgerApp-Setup-0.1.4.exe -Tag v0.1.4 -Notes "修复登录"
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$File,
  [Parameter(Mandatory = $true)][string]$Tag,
  [string]$Title,
  [string]$Notes = "",
  [string]$Repo = "dong-feng110/dong-feng110.github.io",
  [string]$Token,
  [switch]$DryRun
)

$ErrorActionPreference = 'Stop'
$Api = 'https://api.github.com'

function Format-Size([long]$bytes) {
  if ($bytes -ge 1GB) { return ('{0:N2} GB' -f ($bytes / 1GB)) }
  if ($bytes -ge 1MB) { return ('{0:N1} MB' -f ($bytes / 1MB)) }
  return ('{0:N0} KB' -f ($bytes / 1KB))
}

# ---------- 1. 校验文件 ----------
$item = Get-Item -LiteralPath $File -ErrorAction SilentlyContinue
if (-not $item -or $item.PSIsContainer) {
  throw "找不到安装包：$File"
}
$sizeText = Format-Size $item.Length
Write-Host ("文件：{0}（{1}）" -f $item.Name, $sizeText) -ForegroundColor Cyan

if ($item.Length -gt 2GB) {
  throw "单个文件超过 2 GB，Releases 装不下，请拆分或换对象存储。"
}

$assetName = $item.Name
$uploadUrl = $null
$release = $null

# ---------- 2. 令牌 ----------
if (-not $Token) { $Token = $env:GITHUB_TOKEN }
if (-not $Token) { $Token = $env:GH_TOKEN }

if ($DryRun) {
  Write-Host "DryRun：参数与文件都正常，未发起网络请求。" -ForegroundColor Yellow
  Write-Host ("将发布到 {0} 的 Release {1}，资产名 {2}" -f $Repo, $Tag, $assetName)
  Write-Host ("令牌：{0}" -f $(if ($Token) { '已就绪' } else { '未提供（正式运行前需要）' }))
  return
}

if (-not $Token) {
  throw "缺少令牌：先执行 `$env:GITHUB_TOKEN = '你的令牌' 再运行（权限需要 Contents: Read and write）。"
}

if (-not (Get-Command curl.exe -ErrorAction SilentlyContinue)) {
  throw "系统里没有 curl.exe（Windows 10 1803 以上自带）。"
}

$headers = @{
  Authorization          = "Bearer $Token"
  Accept                 = 'application/vnd.github+json'
  'X-GitHub-Api-Version' = '2022-11-28'
  'User-Agent'           = 'df-lab-release-uploader'
}

function Invoke-Gh {
  param([string]$Method, [string]$Path, $Body)
  try {
    if ($null -ne $Body) {
      $json = $Body | ConvertTo-Json -Depth 4 -Compress
      return Invoke-RestMethod -Method $Method -Uri "$Api$Path" -Headers $headers -ContentType 'application/json; charset=utf-8' -Body $json
    }
    return Invoke-RestMethod -Method $Method -Uri "$Api$Path" -Headers $headers
  }
  catch {
    $code = $null
    if ($_.Exception.Response) { $code = [int]$_.Exception.Response.StatusCode }
    $detail = $_.ErrorDetails.Message
    if (-not $detail) { $detail = $_.Exception.Message }
    $e = [System.Exception]::new("GitHub 返回 $code：$detail")
    $e.Data['Status'] = $code
    throw $e
  }
}

# ---------- 3. 找/建 Release ----------
try {
  $release = Invoke-Gh -Method GET -Path "/repos/$Repo/releases/tags/$Tag"
  Write-Host ("复用已存在的 Release：{0}" -f $Tag) -ForegroundColor Green
}
catch {
  if ($_.Exception.Data['Status'] -eq 404) {
    Write-Host ("Release {0} 不存在，正在创建…" -f $Tag) -ForegroundColor Yellow
    $release = Invoke-Gh -Method POST -Path "/repos/$Repo/releases" -Body @{
      tag_name         = $Tag
      name             = $(if ($Title) { $Title } else { $Tag })
      body             = $Notes
      draft            = $false
      prerelease       = $false
      generate_release_notes = $false
    }
    Write-Host ("已创建 Release：{0}" -f $release.html_url) -ForegroundColor Green
  }
  else {
    throw
  }
}

# ---------- 4. 清掉同名旧资产 ----------
$assets = Invoke-Gh -Method GET -Path "/repos/$Repo/releases/$($release.id)/assets"
$dup = $assets | Where-Object { $_.name -eq $assetName }
if ($dup) {
  foreach ($d in $dup) {
    Invoke-Gh -Method DELETE -Path "/repos/$Repo/releases/assets/$($d.id)" | Out-Null
    Write-Host ("已删除同名旧资产：{0}" -f $d.name) -ForegroundColor Yellow
  }
}

# ---------- 5. 上传（二进制流，不经过 Base64） ----------
$uploadBase = ($release.upload_url -split '\{')[0]
$escapedName = [uri]::EscapeDataString($assetName)
$target = ("{0}?name={1}" -f $uploadBase, $escapedName)

$tmp = [System.IO.Path]::GetTempFileName()
$cfgLines = @(
  'header = "Authorization: Bearer ' + $Token + '"',
  'header = "Accept: application/vnd.github+json"',
  'header = "Content-Type: application/octet-stream"'
) -join "`n"

Write-Host ("正在上传 {0} …（不显示进度条，大文件请耐心等）" -f $sizeText) -ForegroundColor Cyan
$stopwatch = [System.Diagnostics.Stopwatch]::StartNew()

try {
  # 令牌通过 stdin 传给 curl 的 config，不出现在命令行参数里，也不落盘
  $code = ($cfgLines | & curl.exe -K - --silent --show-error --max-time 0 -H 'Expect:' --retry 2 --retry-delay 3 -o $tmp -w '%{http_code}' -X POST --data-binary "@$($item.FullName)" $target)
}
finally {
  $stopwatch.Stop()
}

$body = ''
if (Test-Path -LiteralPath $tmp) {
  $body = Get-Content -LiteralPath $tmp -Raw -Encoding utf8
  Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
}

if ($code -ne '201') {
  throw ("上传失败，HTTP {0}：{1}" -f $code, $body)
}

$asset = $body | ConvertFrom-Json
$seconds = [math]::Round($stopwatch.Elapsed.TotalSeconds, 1)
$mbps = if ($seconds -gt 0) { [math]::Round($item.Length / 1MB / $seconds, 2) } else { 0 }

Write-Host ("上传完成，用时 {0} 秒（约 {1} MB/s）" -f $seconds, $mbps) -ForegroundColor Green
Write-Host ""
Write-Host "直链（点一下就是直接下载，没有转存、没有提取码）：" -ForegroundColor Cyan
Write-Host $asset.browser_download_url -ForegroundColor White
Write-Host ""
Write-Host "接下来：把这个地址粘贴到后台的「外部下载链接」输入框，再点「上传并发布」。" -ForegroundColor DarkGray
