# Adds links, animations and transitions to slides_raw.pptx with PowerPoint and saves the finished file.
# Other presentations that are open in PowerPoint are not touched.
param([string]$Out = 'GraphSentinel.pptx', [string]$Pictures = '', [int]$PictureWidth = 1280)
$ErrorActionPreference = 'Stop'
$plan = Get-Content -Raw -Encoding UTF8 (Join-Path $PSScriptRoot 'slides_plan.json') | ConvertFrom-Json
$app = New-Object -ComObject PowerPoint.Application
$others = $app.Presentations.Count
$deck = $app.Presentations.Open((Join-Path $PSScriptRoot 'slides_raw.pptx'), 0, 0, 0)
try {
    $trigger = @{ click = 1; with = 2; after = 3 }
    $kind = @{ fade = 10; wipe = 22 }
    $from = @{ top = 1; right = 2; bottom = 3; left = 4 }
    for ($i = 0; $i -lt $plan.Count; $i++) {
        $slide = $deck.Slides.Item($i + 1)
        $change = $slide.SlideShowTransition
        $change.EntryEffect = 3849; $change.Duration = 0.4
        if ($slide.SlideShowTransition.Hidden) { $change.AdvanceOnClick = 0 }   # Only its buttons lead on; a stray click must not end the show.
        foreach ($link in $plan[$i].links) {
            $target = $slide.Shapes.Item($link.name).ActionSettings.Item(1).Hyperlink
            if ("$($link.to)" -like 'http*') { $target.Address = $link.to }
            else { $goal = $deck.Slides.Item([int]$link.to); $target.SubAddress = "$($goal.SlideID),$($goal.SlideIndex),Slide $($goal.SlideIndex)" }
        }
        foreach ($step in $plan[$i].steps) {
            $first = $true
            foreach ($name in $step.names) {
                $when = if ($first) { $trigger[$step.on] } else { 2 }
                $effect = $slide.TimeLine.MainSequence.AddEffect($slide.Shapes.Item($name), $kind[$step.effect], 0, $when)
                if ($step.effect -eq 'wipe') { $effect.EffectParameters.Direction = $from[$step.from] }
                $effect.Timing.Duration = $step.ms / 1000
                $first = $false
            }
        }
    }
    $file = Join-Path $PSScriptRoot $Out
    $deck.SaveAs($file, 24)
    if ($Pictures) {
        New-Item -ItemType Directory -Force $Pictures | Out-Null
        foreach ($slide in $deck.Slides) { $slide.Export((Join-Path $Pictures ('{0:d2}.png' -f $slide.SlideIndex)), 'PNG', $PictureWidth, [int]($PictureWidth * 9 / 16)) }
    }
    "saved $file, $($deck.Slides.Count) slides"
}
finally {
    $deck.Close()
    if ($others -eq 0) { $app.Quit() }
}

# Morph lets the three transfers move from the list into the trail and then into the graph. PowerPoint 2016 cannot
# set it, so it is written into the file: 2019 and Microsoft 365 play it, older versions show the fade.
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$morph = '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159"><p:transition spd="slow" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" p14:dur="1400"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>'
$zip = [System.IO.Compression.ZipFile]::Open($file, 'Update')
try {
    for ($i = 0; $i -lt $plan.Count; $i++) {
        if ($plan[$i].move -ne 'morph') { continue }
        $entry = $zip.GetEntry("ppt/slides/slide$($i + 1).xml")
        $reader = New-Object System.IO.StreamReader($entry.Open(), [Text.Encoding]::UTF8); $xml = $reader.ReadToEnd(); $reader.Close()
        $new = [regex]::Replace($xml, '(?s)<mc:AlternateContent(?:(?!</mc:AlternateContent>).)*<p:transition.*?</mc:AlternateContent>|<p:transition.*?</p:transition>', $morph)
        if ($new -eq $xml) { throw "Slide $($i + 1) has no transition to replace" }
        $entry.Delete()
        $writer = New-Object System.IO.StreamWriter($zip.CreateEntry("ppt/slides/slide$($i + 1).xml").Open(), (New-Object Text.UTF8Encoding $false)); $writer.Write($new); $writer.Close()
    }
}
finally { $zip.Dispose() }
