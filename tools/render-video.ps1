<#
.SYNOPSIS
Regenerates both invitation MP4s after invitation-data.js or the artwork changes.
.DESCRIPTION
Requires Windows, Node.js, Python, Pillow and imageio-ffmpeg. Rendering stays local.
The work directory holds temporary frames; only media\invitation-*.mp4 is hosted.
.EXAMPLE
.\tools\render-video.ps1 -WorkDirectory "$env:TEMP\invitation-video"
#>
param([Parameter(Mandatory = $true)][string]$WorkDirectory)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$work = [IO.Path]::GetFullPath($WorkDirectory)
New-Item -ItemType Directory -Force -Path $work | Out-Null
$dataPath = Join-Path $work 'slides.json'
& node (Join-Path $PSScriptRoot 'video-data.cjs') $dataPath
if ($LASTEXITCODE -ne 0) { throw 'Video data export failed.' }
$data = Get-Content -LiteralPath $dataPath -Raw -Encoding utf8 | ConvertFrom-Json
$ffmpeg = & python -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())'
if ($LASTEXITCODE -ne 0) { throw 'Install imageio-ffmpeg before rendering.' }
$media = Join-Path $root 'media'
New-Item -ItemType Directory -Force -Path $media | Out-Null

function Write-Text {
  param($Graphics, [string]$Text, [float]$Y, [float]$Size, [string]$Color = '#30221d', [switch]$Bold, [switch]$Centered)
  $style = if ($Bold) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
  $font = [Drawing.Font]::new('Nirmala UI', $Size, $style, [Drawing.GraphicsUnit]::Pixel)
  $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($Color))
  $format = [Drawing.StringFormat]::new()
  if ($Centered) { $format.Alignment = [Drawing.StringAlignment]::Center }
  try {
    $sizeNeeded = $Graphics.MeasureString($Text, $font, 592, $format)
    $rectangle = [Drawing.RectangleF]::new(64, $Y, 592, $sizeNeeded.Height + 4)
    $Graphics.DrawString($Text, $font, $brush, $rectangle, $format)
    return $sizeNeeded.Height
  } finally {
    $format.Dispose()
    $brush.Dispose()
    $font.Dispose()
  }
}

foreach ($language in @('en', 'hi')) {
  $clips = @()
  $index = 0
  foreach ($slide in $data.$language) {
    $frame = Join-Path $work "$language-$index.png"
    $clip = Join-Path $work "$language-$index.mp4"
    $bitmap = [Drawing.Bitmap]::new(720, 1280)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $pen = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#b99258'), 2)
    try {
      $graphics.Clear([Drawing.ColorTranslator]::FromHtml('#fffcf6'))
      $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
      $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.DrawRectangle($pen, 24, 24, 671, 1231)
      $graphics.DrawRectangle($pen, 32, 32, 655, 1215)
      $y = 64 + (Write-Text $graphics $slide.kicker 64 22 '#7c2036' -Centered) + 22
      if ($slide.image) {
        $sourceImage = Join-Path $root ($slide.image.Replace('/', '\'))
        $imagePath = Join-Path $work "$language-source-$index.png"
        & python -c 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2])' $sourceImage $imagePath
        if ($LASTEXITCODE -ne 0) { throw "Artwork decoding failed: $sourceImage" }
        $image = [Drawing.Image]::FromFile($imagePath)
        try {
          $scale = [Math]::Min(592 / $image.Width, 300 / $image.Height)
          $width = [float]($image.Width * $scale)
          $height = [float]($image.Height * $scale)
          $graphics.DrawImage($image, [Drawing.RectangleF]::new((720 - $width) / 2, $y, $width, $height))
        } finally { $image.Dispose() }
        $y += 324
      }
      $y += (Write-Text $graphics $slide.title $y 40 '#7c2036' -Bold -Centered) + 26
      foreach ($block in $slide.blocks) {
        if ($block.label) { $y += (Write-Text $graphics $block.label $y 23 '#966b35' -Bold) + 6 }
        $y += (Write-Text $graphics $block.text $y 26) + 22
      }
      if ($y -gt 1160) { throw "Video text exceeds frame: $language slide $index, bottom $y" }
      Write-Text $graphics $slide.footer 1182 18 '#68584c' -Centered | Out-Null
      $bitmap.Save($frame, [Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $pen.Dispose()
      $graphics.Dispose()
      $bitmap.Dispose()
    }
    $fadeOut = $slide.seconds - 0.6
    & $ffmpeg -hide_banner -loglevel error -y -loop 1 -framerate 24 -i $frame -t $slide.seconds -vf "fade=t=in:st=0:d=0.6:c=0xfffcf6,fade=t=out:st=${fadeOut}:d=0.6:c=0xfffcf6" -c:v libx264 -preset fast -crf 24 -profile:v main -level:v 3.1 -pix_fmt yuv420p -an $clip
    if ($LASTEXITCODE -ne 0) { throw "Video encoding failed: $language slide $index" }
    $clips += "file '$clip'"
    Write-Output "Rendered $language slide $($index + 1)/$($data.$language.Count) ($($slide.seconds)s)"
    $index++
  }
  $list = Join-Path $work "$language-clips.txt"
  [IO.File]::WriteAllLines($list, $clips, [Text.UTF8Encoding]::new($false))
  $output = Join-Path $media "invitation-$language.mp4"
  & $ffmpeg -hide_banner -loglevel error -y -f concat -safe 0 -i $list -c copy -movflags +faststart $output
  if ($LASTEXITCODE -ne 0) { throw "Video assembly failed: $language" }
  Write-Output "Created $output"
}
