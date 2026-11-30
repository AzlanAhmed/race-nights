Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = 'Stop'
$res = Join-Path $PSScriptRoot '..\android\app\src\main\res'

$bgColor    = [System.Drawing.Color]::FromArgb(255, 14, 15, 20)
$redColor   = [System.Drawing.Color]::FromArgb(255, 255, 56, 78)
$whiteColor = [System.Drawing.Color]::White

function New-RoundedRect([single]$x, [single]$y, [single]$w, [single]$h, [single]$r) {
  $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function Set-Quality($g) {
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
}

function Draw-R($g, [single]$x, [single]$y, [single]$w, [single]$h, $color) {
  $font = [System.Drawing.Font]::new('Arial', [single]($h * 0.86), [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $brush = [System.Drawing.SolidBrush]::new($color)
  $sf = [System.Drawing.StringFormat]::new()
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $rect = [System.Drawing.RectangleF]::new($x, $y, $w, $h)
  $g.DrawString('R', $font, $brush, $rect, $sf)
  $sf.Dispose(); $brush.Dispose(); $font.Dispose()
}

function New-FullIcon([int]$size, [string]$path, [bool]$round) {
  $bmp = [System.Drawing.Bitmap]::new($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  Set-Quality $g
  $g.Clear($bgColor)

  if ($round) {
    $clip = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $clip.AddEllipse(0, 0, $size, $size)
    $g.SetClip($clip)
    $clip.Dispose()
  }

  $stripe = [System.Drawing.SolidBrush]::new($redColor)
  $g.FillRectangle($stripe, 0, [int]($size * 0.80), $size, [int]($size * 0.20))
  $stripe.Dispose()
  Draw-R $g 0 0 $size ([single]($size * 0.78)) $whiteColor

  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

function New-ForegroundIcon([int]$size, [string]$path) {
  $bmp = [System.Drawing.Bitmap]::new($size, $size)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  Set-Quality $g
  $g.Clear([System.Drawing.Color]::Transparent)

  $pad = [single]($size * 0.19)
  $w = [single]($size - ($pad * 2))
  $path2 = New-RoundedRect $pad $pad $w $w ([single]($size * 0.16))
  $red = [System.Drawing.SolidBrush]::new($redColor)
  $g.FillPath($red, $path2)
  $red.Dispose(); $path2.Dispose()

  Draw-R $g $pad $pad $w $w $whiteColor

  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

function New-Splash([int]$w, [int]$h, [string]$path) {
  $bmp = [System.Drawing.Bitmap]::new($w, $h)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  Set-Quality $g
  $g.Clear($bgColor)

  $mark = [int]([Math]::Min($w, $h) * 0.18)
  $x = [int](($w - $mark) / 2)
  $y = [int](($h - $mark) / 2 - ($mark * 0.35))
  $rp = New-RoundedRect $x $y $mark $mark ([single]($mark * 0.24))
  $red = [System.Drawing.SolidBrush]::new($redColor)
  $g.FillPath($red, $rp)
  $red.Dispose(); $rp.Dispose()
  Draw-R $g $x $y $mark $mark $whiteColor

  $fontSize = [single]([Math]::Min($w, $h) * 0.052)
  $font = [System.Drawing.Font]::new('Arial', $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $white = [System.Drawing.SolidBrush]::new($whiteColor)
  $sf = [System.Drawing.StringFormat]::new()
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $ty = [single]($y + $mark + ($fontSize * 0.7))
  $rect = [System.Drawing.RectangleF]::new(0, $ty, $w, ($fontSize * 1.8))
  $g.DrawString('RACE NIGHTS', $font, $white, $rect, $sf)
  $sf.Dispose(); $white.Dispose(); $font.Dispose()

  $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}

$dpis = @{
  'mdpi'    = 48
  'hdpi'    = 72
  'xhdpi'   = 96
  'xxhdpi'  = 144
  'xxxhdpi' = 192
}

foreach ($dpi in $dpis.Keys) {
  $size = $dpis[$dpi]
  $dir = Join-Path $res "mipmap-$dpi"
  New-FullIcon $size (Join-Path $dir 'ic_launcher.png') $false
  New-FullIcon $size (Join-Path $dir 'ic_launcher_round.png') $true
  New-ForegroundIcon ([int]($size * 2.25)) (Join-Path $dir 'ic_launcher_foreground.png')
}

$splashes = @(
  @{ dir = 'drawable';                w = 480;  h = 320  },
  @{ dir = 'drawable-land-hdpi';      w = 800;  h = 480  },
  @{ dir = 'drawable-land-mdpi';      w = 480;  h = 320  },
  @{ dir = 'drawable-land-xhdpi';     w = 1280; h = 720  },
  @{ dir = 'drawable-land-xxhdpi';    w = 1600; h = 960  },
  @{ dir = 'drawable-land-xxxhdpi';   w = 1920; h = 1280 },
  @{ dir = 'drawable-port-hdpi';      w = 480;  h = 800  },
  @{ dir = 'drawable-port-mdpi';      w = 320;  h = 480  },
  @{ dir = 'drawable-port-xhdpi';     w = 720;  h = 1280 },
  @{ dir = 'drawable-port-xxhdpi';    w = 960;  h = 1600 },
  @{ dir = 'drawable-port-xxxhdpi';   w = 1280; h = 1920 }
)

foreach ($s in $splashes) {
  New-Splash $s.w $s.h (Join-Path $res ($s.dir + '\splash.png'))
}

# Adaptive icon background colour
$colorsFile = Join-Path $res 'values\ic_launcher_background.xml'
@"
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0E0F14</color>
</resources>
"@ | Set-Content -LiteralPath $colorsFile -Encoding UTF8

Write-Output 'Icons and splash screens generated.'
