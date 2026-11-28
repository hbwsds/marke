# Marke Kindle MTP reader. Read-only on Kindle, copies one text file to local temp.
param([Parameter(Mandatory=$true)][string]$Destination)
$ErrorActionPreference='Stop'
function Emit([string]$Status,[string]$Device='', [string]$Detail='') {
  @{status=$Status;device=$Device;detail=$Detail} | ConvertTo-Json -Compress -Depth 4
}
function Children($Item){
  $result=New-Object System.Collections.ArrayList
  if($null -eq $Item){return ,$result}
  try {
    $folder=$Item.GetFolder()
    if($null -eq $folder){return ,$result}
    $items=$folder.Items()
    if($null -eq $items){return ,$result}
    # Explicit COM indexing avoids PowerShell's inconsistent collection enumerator.
    for($i=0;$i -lt $items.Count;$i++){
      try{$child=$items.Item($i);if($null -ne $child){[void]$result.Add($child)}}catch{}
    }
  }catch{}
  return ,$result
}
function FindClippings($Device){
  $queue=New-Object System.Collections.Queue
  $queue.Enqueue(@{item=$Device;depth=0})
  $visited=0
  while($queue.Count -gt 0 -and $visited -lt 12000){
    $current=$queue.Dequeue()
    if($current.depth -gt 7){continue}
    $children=Children $current.item
    foreach($child in $children){
      if($null -eq $child){continue}
      $visited++
      $name=[string]$child.Name
      if($name.Trim() -ieq 'My Clippings.txt'){return $child}
      if($child.IsFolder -and $current.depth -lt 7){
        # Traverse the device storage roots, documents, and a few common folders.
        if($current.depth -le 2 -or $name -match '^(documents|document|storage|internal storage|kindle|books|shared storage|data)$'){
          $queue.Enqueue(@{item=$child;depth=$current.depth+1})
        }
      }
      if($visited -ge 12000){break}
    }
  }
  return $null
}
try {
  $shell=New-Object -ComObject Shell.Application
  $thispc=$shell.Namespace(17)
  if($null -eq $thispc){Emit 'shell_error';exit 0}
  $devices=Children $thispc.Self
  # Alternate Windows Shell enumeration for machines whose This PC Self is not navigable.
  if($devices.Count -eq 0){
    try{
      $items=$thispc.Items()
      for($i=0;$i -lt $items.Count;$i++){
        $item=$items.Item($i)
        if($null -ne $item){[void]$devices.Add($item)}
      }
    }catch{}
  }
  $seen=$false
  foreach($device in $devices){
    $name=[string]$device.Name
    if($name -notmatch '(?i)kindle|paperwhite|colorsoft|scribe') {continue}
    $seen=$true
    $file=FindClippings $device
    if($null -eq $file){continue}
    try{
      $size=0L; try{$size=[long]$file.Size}catch{}
      if($size -gt 36700160){Emit 'too_large' $name;exit 0}
      $folder=$shell.Namespace($Destination)
      if($null -eq $folder){Emit 'temp_error' $name;exit 0}
      $target=Join-Path $Destination 'My Clippings.txt'
      $folder.CopyHere($file,1044)
      $stable=0;$previous=-1L
      for($i=0;$i -lt 160;$i++){
        Start-Sleep -Milliseconds 250
        if(Test-Path -LiteralPath $target -PathType Leaf){
          $now=(Get-Item -LiteralPath $target).Length
          if($now -gt 36700160){Emit 'too_large' $name;exit 0}
          if($now -gt 0 -and $now -eq $previous){$stable++}else{$stable=0}
          $previous=$now
          if($stable -ge 5){Emit 'copied' $name;exit 0}
        }
      }
      Emit 'copy_timeout' $name;exit 0
    }catch{Emit 'copy_error' $name;exit 0}
  }
  if($seen){Emit 'file_missing';exit 0}
  Emit 'no_device'
}catch{Emit 'shell_error';exit 0}
