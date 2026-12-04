<#
.SYNOPSIS
  Mengunduh semua library CDN dan Google Fonts ke folder lokal `vendor/`
  lalu mengganti referensi URL CDN di file aplikasi agar 100% offline.
#>
param(
  [switch]$SkipDownload,
  [switch]$SkipRewrite
)

$ErrorActionPreference = 'Stop'
$Root = Resolve-Path (Join-Path $PSScriptRoot '..')
$VendorDir = Join-Path $Root 'vendor'
$FontsDir = Join-Path $VendorDir 'fonts'

New-Item -ItemType Directory -Force -Path $VendorDir | Out-Null
New-Item -ItemType Directory -Force -Path $FontsDir | Out-Null

$Libraries = @(
  @{ Url = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; Out = 'xlsx-0.20.3.full.min.js' },
  @{ Url = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; Out = 'xlsx-0.18.5.full.min.js' },
  @{ Url = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'; Out = 'jszip.min.js' },
  @{ Url = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js'; Out = 'html2canvas.min.js' },
  @{ Url = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js'; Out = 'jspdf-2.5.1.umd.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js'; Out = 'jspdf-2.5.2.umd.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js'; Out = 'pptxgen.bundle.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js'; Out = 'pdf.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js'; Out = 'pdf.worker.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/docx-preview@0.4.1/dist/docx-preview.min.js'; Out = 'docx-preview-0.4.1.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/docx-preview@0.1.20/dist/docx-preview.min.js'; Out = 'docx-preview-0.1.20.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js'; Out = 'mammoth.browser.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js'; Out = 'chart-4.4.4.umd.min.js' },
  @{ Url = 'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js'; Out = 'chart-4.4.1.umd.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/chartjs-plugin-datalabels@2.2.0/dist/chartjs-plugin-datalabels.min.js'; Out = 'chartjs-plugin-datalabels.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js'; Out = 'exceljs.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/dayjs@1.11.10/dayjs.min.js'; Out = 'dayjs.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/dayjs@1.11.10/locale/id.js'; Out = 'dayjs-locale-id.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/lz-string@1.5.0/libs/lz-string.min.js'; Out = 'lz-string.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js'; Out = 'qrcode.min.js' },
  @{ Url = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js'; Out = 'tesseract.min.js' }
)

$FontBundles = @(
  @{
    Url = 'https://fonts.googleapis.com/css2?family=Nunito+Sans:opsz,wght@6..12,400;6..12,600;6..12,700;6..12,800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap'
    CssOut = 'fonts-main.css'
  },
  @{
    Url = 'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&display=swap'
    CssOut = 'fonts-barlow.css'
  },
  @{
    Url = 'https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap'
    CssOut = 'fonts-cm.css'
  }
)

if (-not $SkipDownload) {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  Write-Host "[1/2] Mengunduh $($Libraries.Count) library JS ke vendor/..." -ForegroundColor Cyan
  foreach ($lib in $Libraries) {
    $dest = Join-Path $VendorDir $lib.Out
    if (Test-Path $dest) {
      Write-Host "  - Skip (sudah ada): $($lib.Out)"
      continue
    }
    Write-Host "  - Mengunduh $($lib.Out)..."
    Invoke-WebRequest -Uri $lib.Url -OutFile $dest -UseBasicParsing
  }

  Write-Host "[2/2] Mengunduh Google Fonts (.woff2) ke vendor/fonts/..." -ForegroundColor Cyan
  $ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36'
  $fontIdx = 0
  foreach ($fb in $FontBundles) {
    $cssText = (Invoke-WebRequest -Uri $fb.Url -Headers @{ 'User-Agent' = $ua } -UseBasicParsing).Content
    $matches = [regex]::Matches($cssText, 'https://fonts\.gstatic\.com/[^\s\)\"'']+\.woff2')
    $seen = @{}
    foreach ($m in $matches) {
      $fUrl = $m.Value
      if ($seen.ContainsKey($fUrl)) { continue }
      $seen[$fUrl] = $true
      $fontIdx++
      $hash = [System.BitConverter]::ToString(
        [System.Security.Cryptography.MD5]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($fUrl))
      ).Replace('-', '').Substring(0, 10).ToLower()
      $fileName = "font-$hash.woff2"
      $filePath = Join-Path $FontsDir $fileName
      if (-not (Test-Path $filePath)) {
        Invoke-WebRequest -Uri $fUrl -OutFile $filePath -UseBasicParsing
      }
      $cssText = $cssText.Replace($fUrl, "./$fileName")
    }
    Set-Content -Path (Join-Path $FontsDir $fb.CssOut) -Value $cssText -Encoding UTF8
    Write-Host "  - Tersimpan vendor/fonts/$($fb.CssOut)"
  }
}

if (-not $SkipRewrite) {
  Write-Host "Mengganti URL CDN ke path lokal ./vendor/..." -ForegroundColor Cyan
  $Replacements = [ordered]@{
    'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js' = 'vendor/xlsx-0.20.3.full.min.js'
    'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js' = 'vendor/xlsx-0.18.5.full.min.js'
    'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js' = 'vendor/jszip.min.js'
    'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js' = 'vendor/jszip.min.js'
    'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js' = 'vendor/html2canvas.min.js'
    'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js' = 'vendor/jspdf-2.5.1.umd.min.js'
    'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js' = 'vendor/jspdf-2.5.2.umd.min.js'
    'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js' = 'vendor/pptxgen.bundle.js'
    'https://cdnjs.cloudflare.com/ajax/libs/pptxgenjs/3.12.0/pptxgen.bundle.js' = 'vendor/pptxgen.bundle.js'
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js' = 'vendor/pdf.min.js'
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js' = 'vendor/pdf.min.js'
    'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js' = 'vendor/pdf.worker.min.js'
    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js' = 'vendor/pdf.worker.min.js'
    'https://cdn.jsdelivr.net/npm/docx-preview@0.4.1/dist/docx-preview.min.js' = 'vendor/docx-preview-0.4.1.min.js'
    'https://cdn.jsdelivr.net/npm/docx-preview@0.1.20/dist/docx-preview.min.js' = 'vendor/docx-preview-0.1.20.min.js'
    'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js' = 'vendor/mammoth.browser.min.js'
    'https://cdn.jsdelivr.net/npm/chart.js@4.4.4/dist/chart.umd.min.js' = 'vendor/chart-4.4.4.umd.min.js'
    'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js' = 'vendor/chart-4.4.1.umd.min.js'
    'https://cdn.jsdelivr.net/npm/chartjs-plugin-datalabels@2.2.0/dist/chartjs-plugin-datalabels.min.js' = 'vendor/chartjs-plugin-datalabels.min.js'
    'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js' = 'vendor/exceljs.min.js'
    'https://cdn.jsdelivr.net/npm/dayjs@1.11.10/dayjs.min.js' = 'vendor/dayjs.min.js'
    'https://cdn.jsdelivr.net/npm/dayjs@1.11.10/locale/id.js' = 'vendor/dayjs-locale-id.js'
    'https://cdn.jsdelivr.net/npm/lz-string@1.5.0/libs/lz-string.min.js' = 'vendor/lz-string.min.js'
    'https://cdn.jsdelivr.net/npm/qrcodejs@1.0.0/qrcode.min.js' = 'vendor/qrcode.min.js'
    'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js' = 'vendor/tesseract.min.js'
    'https://fonts.googleapis.com/css2?family=Nunito+Sans:opsz,wght@6..12,400;6..12,600;6..12,700;6..12,800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600;700&display=swap' = 'vendor/fonts/fonts-main.css'
    'https://fonts.googleapis.com/css2?family=Nunito+Sans:opsz,wght@6..12,400;6..12,600;6..12,700;6..12,800&family=JetBrains+Mono:wght@500;700&display=swap' = 'vendor/fonts/fonts-main.css'
    'https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&display=swap' = 'vendor/fonts/fonts-barlow.css'
    'https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap' = 'vendor/fonts/fonts-cm.css'
  }

  $TargetFiles = Get-ChildItem -Path $Root -File | Where-Object { $_.Extension -in '.html', '.js' }
  $changedCount = 0
  foreach ($f in $TargetFiles) {
    $content = [IO.File]::ReadAllText($f.FullName, [Text.UTF8Encoding]::new($false))
    $updated = $content
    foreach ($key in $Replacements.Keys) {
      if ($updated.Contains($key)) {
        $updated = $updated.Replace($key, $Replacements[$key])
      }
    }
    # Remove Google Fonts preconnect tags so offline browsers don't stall on DNS lookup
    $updated = $updated.Replace('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>', '')
    $updated = $updated.Replace('<link rel="preconnect" href="https://fonts.googleapis.com">', '')
    $updated = $updated.Replace('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>', '')

    if ($updated -ne $content) {
      [IO.File]::WriteAllText($f.FullName, $updated, [Text.UTF8Encoding]::new($false))
      $changedCount++
      Write-Host "  - Diperbarui: $($f.Name)"
    }
  }
  Write-Host "Selesai! $changedCount file diperbarui ke aset lokal." -ForegroundColor Green
}
