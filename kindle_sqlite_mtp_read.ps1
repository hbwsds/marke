# Märke v0.18.0 — Windows Shell MTP, READ ONLY. NEVER writes to or removes any file on the Kindle.
# Two passes, so only books that matter are copied:
#   -Mode list  copy the KSDK annotation database to a fresh PC TEMP folder and write
#               books.json: every sideloaded MOBI/PRC/AZW3 under documents (path, size, date).
#   -Mode copy  copy only the books named in -CopyList (a JSON array of those paths).
param([Parameter(Mandatory=$true,Position=0)][string]$Destination,
      [ValidateSet('list','copy')][string]$Mode='list',
      [string]$CopyList='')
$ErrorActionPreference = 'Stop'

function Emit([string]$Status, [string]$Device='', [string]$Detail='', [int]$Books=0,
              [int]$Found=0, [int]$Attempted=0, [int]$Failed=0,
              [int]$UnknownSize=0, [int]$TooLarge=0, [string[]]$CopiedNames=@()) {
  @{status=$Status;device=$Device;detail=$Detail;books=$Books;
    mobiFound=$Found;mobiAttempted=$Attempted;mobiFailed=$Failed;
    mobiUnknownSize=$UnknownSize;mobiTooLarge=$TooLarge;mobiCopiedNames=@($CopiedNames)} | ConvertTo-Json -Compress -Depth 4
}
function Children($Item) {
  $result=New-Object System.Collections.ArrayList
  if($null -eq $Item){return ,$result}
  try {
    $folder=$Item.GetFolder()
    if($null -eq $folder){return ,$result}
    $items=$folder.Items()
    if($null -eq $items){return ,$result}
    for($i=0;$i -lt $items.Count;$i++) {
      try{$child=$items.Item($i);if($null -ne $child){[void]$result.Add($child)}}catch{}
    }
  }catch{}
  return ,$result
}
function ChildNamed($Item,[string]$Name){
  foreach($child in (Children $Item)) {
    if(([string]$child.Name).Trim() -ieq $Name){return $child}
  }
  return $null
}
function FindStorage($Dev){
  if($null -ne (ChildNamed $Dev 'system')){return $Dev}
  foreach($child in (Children $Dev)) {
    if($child.IsFolder -and $null -ne (ChildNamed $child 'system')){return $child}
  }
  return $null
}
function MtpSize($Item){
  # MTP Shell FolderItem.Size is frequently 0 for real files. Do NOT treat 0 as empty.
  $size=0L
  try {$size=[long]$Item.Size} catch {}
  if($size -le 0) {
    try {
      $extended=$Item.ExtendedProperty('System.Size')
      if($null -ne $extended -and [long]$extended -gt 0){$size=[long]$extended}
    }catch{}
  }
  return $size
}
function HasMobiHeader([string]$Path) {
  # Verify only the PC copy. A corrupt/partial file must not be passed to the parser.
  $handle=$null
  try {
    $handle=[System.IO.File]::Open($Path,[System.IO.FileMode]::Open,[System.IO.FileAccess]::Read,[System.IO.FileShare]::ReadWrite)
    if($handle.Length -lt 100){return $false}
    [void]$handle.Seek(60,[System.IO.SeekOrigin]::Begin)
    $buf=New-Object byte[] 8
    if($handle.Read($buf,0,8) -ne 8){return $false}
    return ([System.Text.Encoding]::ASCII.GetString($buf) -ceq 'BOOKMOBI')
  }catch{return $false}
  finally{if($null -ne $handle){$handle.Dispose()}}
}
function CopyFile($Shell,$Item,[string]$Dest,[string]$Name,[long]$MaxBytes,[bool]$CheckMobi=$false) {
  if($null -eq $Item){return $false}
  $expected=MtpSize $Item
  # A zero/unknown MTP size is not evidence of an empty file.
  if($expected -gt $MaxBytes){return $false}
  $folder=$Shell.Namespace($Dest)
  if($null -eq $folder){return $false}
  $filename=[System.IO.Path]::GetFileName($Name)
  if(!$filename -or $filename -ne $Name){return $false}
  $target=Join-Path $Dest $filename
  try {
    # Destination is always a unique PC-only temporary folder.
    $folder.CopyHere($Item,1044)
    # CopyHere is asynchronous; wait for a stable size, even when source MTP size = 0.
    $stable=0;$previous=-1L
    $requiredStable=5
    if($expected -le 0){$requiredStable=25} # 5 seconds of stable size for unknown-size MTP copies
    for($i=0;$i -lt 150;$i++) {
      Start-Sleep -Milliseconds 200
      if(Test-Path -LiteralPath $target -PathType Leaf) {
        $current=(Get-Item -LiteralPath $target).Length
        if($current -gt $MaxBytes){return $false}
        if($current -gt 0 -and $current -eq $previous){$stable++}else{$stable=0}
        $previous=$current
        if($stable -ge $requiredStable -and ($expected -le 0 -or $current -eq $expected)) {
          if(!$CheckMobi -or (HasMobiHeader $target)){return $true}
          return $false
        }
      }
    }
  }catch{}
  return $false
}
function ModTime($Item){
  try {
    $d=$Item.ModifyDate
    if($null -ne $d){return ([datetime]$d).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm:ssZ')}
  }catch{}
  return ''
}
function FindBooks($Root) {
  # Returns @{item;rel} for each book; rel is the path below documents, e.g. 'Author/Title.azw3'.
  $result=New-Object System.Collections.ArrayList
  $docs=ChildNamed $Root 'documents'
  if($null -eq $docs){return ,$result}
  $queue=New-Object System.Collections.Queue
  $queue.Enqueue(@{item=$docs;depth=0;prefix=''})
  $scanned=0
  while($queue.Count -gt 0 -and $scanned -lt 5000) {
    $current=$queue.Dequeue()
    foreach($child in (Children $current.item)) {
      if($null -eq $child){continue}
      $scanned++
      $name=[string]$child.Name
      if($child.IsFolder -and $current.depth -lt 2 -and $name -notmatch '(?i)\.sdr$') {
        $queue.Enqueue(@{item=$child;depth=$current.depth+1;prefix=($current.prefix+$name+'/')})
      }elseif(!$child.IsFolder -and $name -match '(?i)\.(mobi|prc|azw3)$') {
        [void]$result.Add(@{item=$child;rel=($current.prefix+$name)})
      }
      if($scanned -ge 5000){break}
    }
  }
  return ,$result
}
try {
  $shell=New-Object -ComObject Shell.Application
  $pc=$shell.Namespace(17)
  if($null -eq $pc){Emit 'shell_error';exit 0}
  $devices=Children $pc.Self
  if($devices.Count -eq 0){
    try {
      $items=$pc.Items()
      for($i=0;$i -lt $items.Count;$i++){
        $one=$items.Item($i)
        if($null -ne $one){[void]$devices.Add($one)}
      }
    }catch{}
  }
  $seen=$false;$seenStorage=$false;$seenAnnotations=$false
  foreach($dev in $devices) {
    $deviceName=[string]$dev.Name
    if($deviceName -notmatch '(?i)kindle|paperwhite|colorsoft|scribe'){continue}
    $seen=$true
    $storage=FindStorage $dev
    if($null -eq $storage){continue}
    $seenStorage=$true
    $system=ChildNamed $storage 'system'
    $ksdk=ChildNamed $system 'ksdk'
    $annotations=ChildNamed $ksdk '.annotations'
    if($null -eq $annotations){continue}
    $seenAnnotations=$true
    foreach($account in (Children $annotations)) {
      if(!$account.IsFolder){continue}
      $db=ChildNamed $account 'ksdk_annotation_v1.db'
      if($null -eq $db){continue}
      $books=FindBooks $storage
      if($Mode -eq 'list') {
        if(!(CopyFile $shell $db $Destination 'ksdk_annotation_v1.db' 52428800)) {
          Emit 'copy_error' $deviceName '註記資料庫複製失敗';exit 0
        }
        foreach($sidecar in @('ksdk_annotation_v1.db-wal','ksdk_annotation_v1.db-shm')) {
          $item=ChildNamed $account $sidecar
          if($null -ne $item){[void](CopyFile $shell $item $Destination $sidecar 52428800)}
        }
        $list=New-Object System.Collections.ArrayList
        foreach($book in $books) {
          [void]$list.Add([ordered]@{rel=$book.rel;name=[string]$book.item.Name;size=(MtpSize $book.item);modified=(ModTime $book.item)})
        }
        $json=ConvertTo-Json -InputObject @($list.ToArray()) -Compress -Depth 3
        [System.IO.File]::WriteAllText((Join-Path $Destination 'books.json'),$json,(New-Object System.Text.UTF8Encoding($false)))
        Emit 'listed' $deviceName '' 0 $books.Count
        exit 0
      }
      # -Mode copy: only the requested books, each into its own numbered folder.
      $wanted=@()
      # No pipeline here: Windows PowerShell 5.1 would pass a JSON array through as one item.
      try{$parsed=ConvertFrom-Json -InputObject ([System.IO.File]::ReadAllText($CopyList,[System.Text.Encoding]::UTF8));$wanted=@($parsed)}catch{}
      $byRel=@{}
      foreach($book in $books){$byRel[[string]$book.rel]=$book}
      $bookDir=Join-Path $Destination 'books'
      New-Item -ItemType Directory -Force -Path $bookDir | Out-Null
      $copied=0;$attempted=0;$failed=0;$unknown=0;$large=0;$total=0L
      $successfulNames=New-Object System.Collections.ArrayList
      for($i=0;$i -lt $wanted.Count -and $i -lt 400;$i++) {
        # Cap temporary disk use per pass; the caller copies in batches.
        if($total -ge 1073741824){break}
        $rel=[string]$wanted[$i]
        $book=$byRel[$rel]
        if($null -eq $book){$failed++;continue}
        $size=MtpSize $book.item
        if($size -le 0){$unknown++}
        if($size -gt 25165824){$large++;continue}
        $attempted++
        $name=[string]$book.item.Name
        $slot=Join-Path $bookDir ([string]$i)
        New-Item -ItemType Directory -Force -Path $slot | Out-Null
        if((CopyFile $shell $book.item $slot $name 25165824 $true)) {
          $copied++
          [void]$successfulNames.Add($rel)
          $total+=(Get-Item -LiteralPath (Join-Path $slot $name)).Length
        }else{$failed++}
      }
      Emit 'copied' $deviceName '' $copied $books.Count $attempted $failed $unknown $large $successfulNames.ToArray()
      exit 0
    }
  }
  if($seen -and !$seenStorage){Emit 'storage_missing';exit 0}
  if($seen -and !$seenAnnotations){Emit 'file_missing' '' 'Windows Shell 無法列出 system/ksdk/.annotations';exit 0}
  if($seen){Emit 'file_missing' '' '找不到 ksdk_annotation_v1.db';exit 0}
  Emit 'no_device'
}catch{Emit 'shell_error' '' $_.Exception.Message;exit 0}
