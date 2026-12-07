<#
.SYNOPSIS
Regenerates both invitation MP4s after invitation-data.js or the artwork changes.
.DESCRIPTION
Requires Windows, Node.js, Python, Pillow, resvg-py and imageio-ffmpeg.
Rendering stays local. Six scenes total 60 seconds, with five straight cuts.
Text stays still; illustrations slowly move and the two diya flames flicker.
The work directory holds temporary frames. The MP4s and WebP posters are hosted.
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
$canopy = Join-Path $work 'canopy.png'
$flame = Join-Path $work 'flame.png'
& python -c 'import sys,resvg_py; from pathlib import Path; Path(sys.argv[2]).write_bytes(resvg_py.svg_to_bytes(svg_path=sys.argv[1],width=720))' (Join-Path $root 'images\wedding-canopy.svg') $canopy
if ($LASTEXITCODE -ne 0) { throw 'Wedding canopy rasterization failed. Install resvg-py.' }
& python -c 'import sys; from PIL import Image,ImageDraw; im=Image.new("RGBA",(72,132)); d=ImageDraw.Draw(im); d.polygon([(36,0),(63,69),(68,95),(54,125),(20,131),(4,105),(9,75)],fill="#efab37"); d.ellipse((20,65,56,126),fill="#ffe9a1"); im.resize((24,44),Image.Resampling.LANCZOS).save(sys.argv[1])' $flame
if ($LASTEXITCODE -ne 0) { throw 'Diya flame rendering failed.' }

function Write-Text {
  param($Graphics, [string]$Text, [float]$Y, [float]$Size, [string]$Color = '#30221d', [switch]$Bold, [switch]$Centered, [float]$X = 64, [float]$Width = 592)
  $style = if ($Bold) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
  $font = [Drawing.Font]::new('Nirmala UI', $Size, $style, [Drawing.GraphicsUnit]::Pixel)
  $brush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($Color))
  $format = [Drawing.StringFormat]::new()
  if ($Centered) { $format.Alignment = [Drawing.StringAlignment]::Center }
  try {
    $sizeNeeded = $Graphics.MeasureString($Text, $font, $Width, $format)
    $rectangle = [Drawing.RectangleF]::new($X, $Y, $Width, $sizeNeeded.Height + 4)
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
    $art = Join-Path $work "$language-art-$index.png"
    $clip = Join-Path $work "$language-$index.mp4"
    $bitmap = [Drawing.Bitmap]::new(720, 1280)
    $graphics = [Drawing.Graphics]::FromImage($bitmap)
    $pen = [Drawing.Pen]::new([Drawing.ColorTranslator]::FromHtml('#b99258'), 2)
    $goldBrush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#e6c997'))
    $silkBrush = [Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml('#7c2036'))
    try {
      $graphics.Clear([Drawing.ColorTranslator]::FromHtml('#fff8eb'))
      $graphics.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
      $graphics.InterpolationMode = [Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $graphics.DrawRectangle($pen, 24, 24, 671, 1231)
      $graphics.DrawRectangle($pen, 32, 32, 655, 1215)
      $graphics.DrawArc($pen, 46, 205, 628, 220, 180, 180)
      $graphics.DrawLine($pen, 46, 315, 46, 1140)
      $graphics.DrawLine($pen, 674, 315, 674, 1140)
      $graphics.FillRectangle($goldBrush, 24, 1140, 671, 15)
      $graphics.FillRectangle($silkBrush, 32, 1155, 655, 5)
      $graphics.FillPie($silkBrush, 24, 1128, 44, 18, 0, 180)
      $graphics.FillPie($silkBrush, 652, 1128, 44, 18, 0, 180)
      $canopyImage = [Drawing.Image]::FromFile($canopy)
      try { $graphics.DrawImage($canopyImage, [Drawing.RectangleF]::new(0, 36, 720, 187.2)) }
      finally { $canopyImage.Dispose() }
      Write-Text $graphics $slide.kicker 222 20 '#966b35' -Centered | Out-Null
      $y = 260 + (Write-Text $graphics $slide.title 260 38 '#7c2036' -Bold -Centered) + 16
      $artHeight = if ($index -eq 0) { 330 } else { 260 }
      if ($index -eq 0) {
        $y += (Write-Text $graphics $slide.date $y 24 '#966b35' -Centered) + 12
      }
      $artY = [int][Math]::Ceiling($y)
      $graphics.DrawRectangle($pen, 63, $artY - 1, 594, $artHeight + 2)
      $y = $artY + $artHeight + 24
      if ($index -eq 0) {
        for ($person = 0; $person -lt 2; $person++) {
          $family = $slide.families[$person]
          $x = 66 + $person * 310
          $familyY = $y + (Write-Text $graphics $family.role $y 22 '#966b35' -Bold -Centered -X $x -Width 280) + 12
          $familyY += (Write-Text $graphics $family.name $familyY 30 '#7c2036' -Bold -Centered -X $x -Width 280) + 12
          $familyY += Write-Text $graphics $family.parents $familyY 25 -Centered -X $x -Width 280
          if ($familyY -gt 1110) { throw "Family text exceeds frame: $language, bottom $familyY" }
        }
      } else {
        foreach ($block in $slide.blocks) {
          $y += (Write-Text $graphics $block.label $y 23 '#966b35' -Bold) + 5
          $y += (Write-Text $graphics $block.text $y 26) + 18
        }
        if ($y -gt 1120) { throw "Video text exceeds frame: $language slide $index, bottom $y" }
      }
      Write-Text $graphics $slide.footer 1184 17 '#68584c' -Centered | Out-Null
      $bitmap.Save($frame, [Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $silkBrush.Dispose()
      $goldBrush.Dispose()
      $pen.Dispose()
      $graphics.Dispose()
      $bitmap.Dispose()
    }
    $sourceImage = Join-Path $root ($slide.image.Replace('/', '\'))
    & python -c 'import sys; from PIL import Image,ImageOps; im=ImageOps.contain(Image.open(sys.argv[1]).convert("RGB"),(592,int(sys.argv[3])),Image.Resampling.LANCZOS); canvas=Image.new("RGB",(592,int(sys.argv[3])),"#fff8eb"); canvas.paste(im,((592-im.width)//2,(canvas.height-im.height)//2)); canvas.save(sys.argv[2])' $sourceImage $art $artHeight
    if ($LASTEXITCODE -ne 0) { throw "Illustration rendering failed: $sourceImage" }
    if ($index -eq 0) {
      $poster = Join-Path $root "images\invitation-film-$language.webp"
      & python -c 'import sys; from PIL import Image; im=Image.open(sys.argv[1]); im.paste(Image.open(sys.argv[2]),(64,int(sys.argv[3]))); im.save(sys.argv[4],quality=84)' $frame $art $artY $poster
      if ($LASTEXITCODE -ne 0) { throw "Film poster rendering failed: $language" }
    }
    $frames = $slide.seconds * 24 - 1
    $finish = if ($index -eq 0) { 'fade=t=in:st=0:d=0.25:c=0xfff8eb' } elseif ($index -eq 5) { 'fade=t=out:st=7.65:d=0.35:c=0xfff8eb' } else { 'null' }
    $filters = "[1:v]zoompan=z='1+0.035*on/$frames':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=592x${artHeight}:fps=24[art];[0:v][art]overlay=64:${artY}[stage];[2:v]split=2[left][right];[stage][left]overlay=x='34+sin(t*5)':y='1086+2*sin(t*4)'[lit];[lit][right]overlay=x='662+sin(t*5+1)':y='1086+2*sin(t*4+1)'[scene];[scene]$finish[out]"
    & $ffmpeg -hide_banner -loglevel error -y -loop 1 -framerate 24 -i $frame -loop 1 -framerate 24 -i $art -loop 1 -framerate 24 -i $flame -filter_complex_threads 1 -filter_complex $filters -map '[out]' -t $slide.seconds -c:v libx264 -preset medium -crf 26 -maxrate 240k -bufsize 480k -profile:v main -level:v 3.1 -pix_fmt yuv420p -an $clip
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
