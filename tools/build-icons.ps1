$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

# Rebuilds the extension icons from the supplied Sarvam Enhancer artwork.
#
# The source is a 1600x1600 canvas holding a ~1011x1014 rounded tile with the
# rest transparent. This crops a centred square around the tile, then does an
# area-average (box-filter) downscale weighted by alpha, which keeps the
# gradient smooth and avoids the dark halos that a straight average gives
# around transparent pixels. Bicubic over a ~60x reduction produces mush.

# Regenerates icons/ from the supplied artwork. Pass -Source to use a different file.
#   powershell -File tools/build-icons.ps1 -Source C:\path\to\app-icon.png
param(
  [string]$Source = 'C:\Users\alok8\Downloads\sarvam_ai_enhancer_app_icon.png',
  [string]$OutDir = (Join-Path (Split-Path (Split-Path $MyInvocation.MyCommand.Path)) 'icons')
)
if (-not (Test-Path $Source)) { throw "Artwork not found: $Source (pass -Source <path>)" }
$src = $Source
$outDir = (Resolve-Path $OutDir).Path
$sizes = @(16, 32, 48, 128)

$img = [System.Drawing.Image]::FromFile($src)
$srcBmp = New-Object System.Drawing.Bitmap($img)
$img.Dispose()
$w = $srcBmp.Width
$h = $srcBmp.Height
$srcData = $srcBmp.LockBits((New-Object System.Drawing.Rectangle 0, 0, $w, $h), [System.Drawing.Imaging.ImageLockMode]::ReadOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
$srcBytes = New-Object byte[] ($srcData.Stride * $h)
[System.Runtime.InteropServices.Marshal]::Copy($srcData.Scan0, $srcBytes, 0, $srcBytes.Length)

# bbox of every non-transparent pixel -> the tile
$bx = $w; $by = $h; $bxx = -1; $byy = -1
for ($y = 0; $y -lt $h; $y++) {
  $rowBase = $y * $srcData.Stride
  for ($x = 0; $x -lt $w; $x++) {
    if ($srcBytes[$rowBase + $x * 4 + 3] -gt 0) {
      if ($x -lt $bx) { $bx = $x }
      if ($x -gt $bxx) { $bxx = $x }
      if ($y -lt $by) { $by = $y }
      if ($y -gt $byy) { $byy = $y }
    }
  }
}
$bw = $bxx - $bx + 1
$bh = $byy - $by + 1
$S = [Math]::Max($bw, $bh)
$x0 = ($bx + [int]($bw / 2)) - [int]($S / 2)
$y0 = ($by + [int]($bh / 2)) - [int]($S / 2)
if ($x0 -lt 0) { $x0 = 0 }
if ($y0 -lt 0) { $y0 = 0 }
if ($x0 + $S -gt $w) { $x0 = $w - $S }
if ($y0 + $S -gt $h) { $y0 = $h - $S }
Write-Host ("source {0}x{1} -> tile {2},{3} {4}x{5} -> square crop {6}@({7},{8})" -f $w, $h, $bx, $by, $bw, $bh, $S, $x0, $y0)

foreach ($target in $sizes) {
  $out = New-Object System.Drawing.Bitmap($target, $target, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $oData = $out.LockBits((New-Object System.Drawing.Rectangle 0, 0, $target, $target), [System.Drawing.Imaging.ImageLockMode]::WriteOnly, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $outBytes = New-Object byte[] ($oData.Stride * $target)
  $scale = [double]$S / [double]$target

  for ($ty = 0; $ty -lt $target; $ty++) {
    $sy0 = [int]($ty * $scale)
    $sy1 = [int](($ty + 1) * $scale)
    if ($sy1 -le $sy0) { $sy1 = $sy0 + 1 }
    if ($sy1 -gt $S) { $sy1 = $S }
    for ($tx = 0; $tx -lt $target; $tx++) {
      $sx0 = [int]($tx * $scale)
      $sx1 = [int](($tx + 1) * $scale)
      if ($sx1 -le $sx0) { $sx1 = $sx0 + 1 }
      if ($sx1 -gt $S) { $sx1 = $S }
      $sumR = 0; $sumG = 0; $sumB = 0; $sumA = 0
      for ($sy = $sy0; $sy -lt $sy1; $sy++) {
        $yy = $y0 + $sy
        if ($yy -ge $h) { break }
        $rbase = $yy * $srcData.Stride
        for ($sx = $sx0; $sx -lt $sx1; $sx++) {
          $xx = $x0 + $sx
          if ($xx -ge $w) { break }
          $i = $rbase + $xx * 4
          $pxB = $srcBytes[$i]
          $pxG = $srcBytes[$i + 1]
          $pxR = $srcBytes[$i + 2]
          $pxA = $srcBytes[$i + 3]
          $sumA += $pxA
          $sumR += $pxR * $pxA
          $sumG += $pxG * $pxA
          $sumB += $pxB * $pxA
        }
      }
      $count = ($sy1 - $sy0) * ($sx1 - $sx0)
      if ($count -le 0) { $count = 1 }
      if ($sumA -gt 0) {
        $pr = [int]($sumR / $sumA); $pg = [int]($sumG / $sumA); $pb = [int]($sumB / $sumA)
        $pa = [int]($sumA / $count)
      } else {
        $pr = 0; $pg = 0; $pb = 0; $pa = 0
      }
      if ($pr -gt 255) { $pr = 255 }
      if ($pg -gt 255) { $pg = 255 }
      if ($pb -gt 255) { $pb = 255 }
      if ($pa -gt 255) { $pa = 255 }
      $oi = $ty * $oData.Stride + $tx * 4
      $outBytes[$oi] = $pb
      $outBytes[$oi + 1] = $pg
      $outBytes[$oi + 2] = $pr
      $outBytes[$oi + 3] = $pa
    }
  }

  $opaque = 0
  for ($k = 3; $k -lt $outBytes.Length; $k += 4) { if ($outBytes[$k] -ge 250) { $opaque++ } }
  if ($opaque -eq 0) { throw "resize to $target produced an empty image" }

  [System.Runtime.InteropServices.Marshal]::Copy($outBytes, 0, $oData.Scan0, $outBytes.Length)
  $out.UnlockBits($oData)
  $path = Join-Path $outDir ("icon{0}.png" -f $target)
  $out.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $out.Dispose()
  Write-Host ("wrote icon{0}.png  {1} bytes  {2}/{3} px opaque" -f $target, (Get-Item $path).Length, $opaque, $target * $target)
}

$srcBmp.UnlockBits($srcData)
$srcBmp.Dispose()