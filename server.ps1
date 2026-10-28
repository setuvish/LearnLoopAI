$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$studentsPath = Join-Path $root 'students.json'
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add('http://localhost:4173/')
$script:sessions = @{}
$script:defaultMastery = [ordered]@{ standard = 92; factoring = 54; roots = 35; formula = 20 }
$script:allowedSubjects = @('Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'History')
$script:allowedGrades = @('Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12')

function Read-Database {
  if (-not (Test-Path -LiteralPath $studentsPath)) { return @{ students = @() } }
  $database = Get-Content -LiteralPath $studentsPath -Raw -Encoding UTF8 | ConvertFrom-Json
  if ($null -eq $database.students) { $database.students = @() }
  return $database
}

function Write-Database($database) {
  $json = ConvertTo-Json -InputObject $database -Depth 14
  $temporaryPath = "$studentsPath.tmp"
  [System.IO.File]::WriteAllText($temporaryPath, $json, [System.Text.UTF8Encoding]::new($false))
  Move-Item -LiteralPath $temporaryPath -Destination $studentsPath -Force
}

function Send-Response($response, [int]$status, [string]$contentType, [byte[]]$bytes) {
  $response.StatusCode = $status
  $response.ContentType = $contentType
  $response.ContentLength64 = $bytes.Length
  $response.OutputStream.Write($bytes, 0, $bytes.Length)
  $response.Close()
}

function Send-Json($response, [int]$status, $value) {
  $json = ConvertTo-Json -InputObject $value -Depth 14 -Compress
  Send-Response $response $status 'application/json; charset=utf-8' ([System.Text.Encoding]::UTF8.GetBytes($json))
}

function Read-JsonBody($request) {
  $reader = [System.IO.StreamReader]::new($request.InputStream, $request.ContentEncoding)
  try { return ($reader.ReadToEnd() | ConvertFrom-Json) } finally { $reader.Dispose() }
}

function Get-SessionToken($request) {
  $cookieHeader = $request.Headers['Cookie']
  if ($cookieHeader -match '(?:^|;\s*)learnloop_session=([A-Za-z0-9_-]+)') { return $Matches[1] }
  return $null
}

function Get-AuthenticatedStudent($request) {
  $token = Get-SessionToken $request
  if ([string]::IsNullOrWhiteSpace($token) -or -not $script:sessions.ContainsKey($token)) { return $null }
  $session = $script:sessions[$token]
  if ($session.expiresAt -le [DateTime]::UtcNow) { $script:sessions.Remove($token); return $null }
  $database = Read-Database
  return @($database.students | Where-Object { $_.id -eq $session.studentId } | Select-Object -First 1)[0]
}

function Set-Session($response, [string]$studentId) {
  $random = New-Object byte[] 32
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($random)
  $token = [Convert]::ToBase64String($random).TrimEnd('=').Replace('+', '-').Replace('/', '_')
  $expires = [DateTime]::UtcNow.AddHours(12)
  $script:sessions[$token] = @{ studentId = $studentId; expiresAt = $expires }
  $response.Headers.Add('Set-Cookie', "learnloop_session=$token; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200")
}

function Clear-Session($request, $response) {
  $token = Get-SessionToken $request
  if ($token -and $script:sessions.ContainsKey($token)) { $script:sessions.Remove($token) }
  $response.Headers.Add('Set-Cookie', 'learnloop_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0')
}

function Get-PublicStudent($student) {
  return [ordered]@{ id = $student.id; name = $student.name; email = $student.email; grade = $student.grade; subjects = @($student.subjects) }
}

function Get-PasswordHash([string]$password, [byte[]]$salt) {
  $derive = [System.Security.Cryptography.Rfc2898DeriveBytes]::new($password, $salt, 120000, [System.Security.Cryptography.HashAlgorithmName]::SHA256)
  try { return $derive.GetBytes(32) } finally { $derive.Dispose() }
}

function Test-Password([string]$password, [string]$saltText, [string]$hashText) {
  $salt = [Convert]::FromBase64String($saltText)
  $expected = [Convert]::FromBase64String($hashText)
  $actual = Get-PasswordHash $password $salt
  if ($actual.Length -ne $expected.Length) { return $false }
  $difference = 0
  for ($index = 0; $index -lt $actual.Length; $index++) { $difference = $difference -bor ($actual[$index] -bxor $expected[$index]) }
  return $difference -eq 0
}

$listener.Start()
Write-Host 'Learnloop is running at http://localhost:4173/'
Write-Host 'Student accounts and progress are stored in students.json.'
Write-Host 'Press Ctrl+C to stop the server.'

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $request = $context.Request
  $response = $context.Response
  try {
    $path = $request.Url.AbsolutePath

    if ($path -eq '/api/status' -and $request.HttpMethod -eq 'GET') {
      $apiKey = [Environment]::GetEnvironmentVariable('OPENAI_API_KEY')
      $model = [Environment]::GetEnvironmentVariable('OPENAI_MODEL')
      if ([string]::IsNullOrWhiteSpace($model)) { $model = 'gpt-6-astra' }
      Send-Json $response 200 @{ llmReady = -not [string]::IsNullOrWhiteSpace($apiKey); model = $model }
      continue
    }

    if ($path -eq '/api/auth/register' -and $request.HttpMethod -eq 'POST') {
      $payload = Read-JsonBody $request
      $email = ([string]$payload.email).Trim().ToLowerInvariant()
      $name = ([string]$payload.name).Trim()
      $grade = [string]$payload.grade
      $password = [string]$payload.password
      $subjects = @($payload.subjects | Where-Object { $script:allowedSubjects -contains [string]$_ } | Select-Object -Unique)
      if ($email -notmatch '^[^\s@]+@[^\s@]+\.[^\s@]+$' -or $name.Length -lt 2 -or $name.Length -gt 50 -or $script:allowedGrades -notcontains $grade -or $password.Length -lt 8 -or $password.Length -gt 128 -or $subjects.Count -lt 1) {
        Send-Json $response 400 @{ error = 'Enter a valid email, name, grade, password (8-128 characters), and at least one subject.' }
        continue
      }
      $database = Read-Database
      if (@($database.students | Where-Object { $_.email -eq $email }).Count -gt 0) {
        Send-Json $response 409 @{ error = 'An account with that email already exists. Sign in instead.' }
        continue
      }
      $salt = New-Object byte[] 16
      [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($salt)
      $hash = Get-PasswordHash $password $salt
      $student = [ordered]@{
        id = [Guid]::NewGuid().ToString('N'); email = $email; name = $name; grade = $grade; subjects = $subjects
        passwordSalt = [Convert]::ToBase64String($salt); passwordHash = [Convert]::ToBase64String($hash)
        progress = [ordered]@{ mastery = $script:defaultMastery; sessions = 0; updatedAt = [DateTime]::UtcNow.ToString('o') }
        createdAt = [DateTime]::UtcNow.ToString('o')
      }
      $database.students = @($database.students) + @($student)
      Write-Database $database
      Set-Session $response $student.id
      Send-Json $response 201 @{ student = (Get-PublicStudent $student); progress = $student.progress }
      continue
    }

    if ($path -eq '/api/auth/login' -and $request.HttpMethod -eq 'POST') {
      $payload = Read-JsonBody $request
      $email = ([string]$payload.email).Trim().ToLowerInvariant()
      $password = [string]$payload.password
      $database = Read-Database
      $student = @($database.students | Where-Object { $_.email -eq $email } | Select-Object -First 1)[0]
      if ($null -eq $student -or -not (Test-Password $password $student.passwordSalt $student.passwordHash)) {
        Send-Json $response 401 @{ error = 'Email or password is incorrect.' }
        continue
      }
      Set-Session $response $student.id
      Send-Json $response 200 @{ student = (Get-PublicStudent $student); progress = $student.progress }
      continue
    }

    if ($path -eq '/api/auth/logout' -and $request.HttpMethod -eq 'POST') {
      Clear-Session $request $response
      Send-Json $response 200 @{ signedOut = $true }
      continue
    }

    if ($path -eq '/api/me' -and $request.HttpMethod -eq 'GET') {
      $student = Get-AuthenticatedStudent $request
      if ($null -eq $student) { Send-Json $response 401 @{ error = 'Sign in required.' }; continue }
      Send-Json $response 200 @{ student = (Get-PublicStudent $student); progress = $student.progress }
      continue
    }

    if ($path -like '/api/auth/*') { Send-Json $response 404 @{ error = 'Not found.' }; continue }

    if ($path -eq '/api/progress' -and $request.HttpMethod -eq 'GET') {
      $student = Get-AuthenticatedStudent $request
      if ($null -eq $student) { Send-Json $response 401 @{ error = 'Sign in required.' }; continue }
      Send-Json $response 200 @{ progress = $student.progress }
      continue
    }

    if ($path -eq '/api/progress' -and $request.HttpMethod -eq 'PUT') {
      $student = Get-AuthenticatedStudent $request
      if ($null -eq $student) { Send-Json $response 401 @{ error = 'Sign in required.' }; continue }
      $payload = Read-JsonBody $request
      if ($null -eq $payload.mastery -or $null -eq $payload.sessions) { Send-Json $response 400 @{ error = 'Expected mastery and sessions.' }; continue }
      $mastery = [ordered]@{}
      foreach ($concept in @('standard', 'factoring', 'roots', 'formula')) {
        $value = [double]$payload.mastery.$concept
        if ($value -lt 0 -or $value -gt 100) { throw 'Mastery values must be between 0 and 100.' }
        $mastery[$concept] = [int][Math]::Round($value)
      }
      $sessionCount = [int]$payload.sessions
      if ($sessionCount -lt 0) { throw 'Sessions cannot be negative.' }
      $record = [ordered]@{ mastery = $mastery; sessions = $sessionCount; updatedAt = [DateTime]::UtcNow.ToString('o') }
      $database = Read-Database
      $storedStudent = @($database.students | Where-Object { $_.id -eq $student.id } | Select-Object -First 1)[0]
      if ($null -eq $storedStudent) { Send-Json $response 401 @{ error = 'Sign in required.' }; continue }
      $storedStudent.progress = $record
      Write-Database $database
      Send-Json $response 200 @{ progress = $record }
      continue
    }

    if ($path -eq '/api/tutor' -and $request.HttpMethod -eq 'POST') {
      $student = Get-AuthenticatedStudent $request
      if ($null -eq $student) { Send-Json $response 401 @{ error = 'Sign in required.' }; continue }
      $apiKey = [Environment]::GetEnvironmentVariable('OPENAI_API_KEY')
      if ([string]::IsNullOrWhiteSpace($apiKey)) { Send-Json $response 503 @{ error = 'Set OPENAI_API_KEY in the server environment to enable AI feedback.' }; continue }
      $payload = Read-JsonBody $request
      if ([string]::IsNullOrWhiteSpace($payload.prompt) -or [string]::IsNullOrWhiteSpace($payload.correctAnswer) -or $null -eq $payload.isCorrect) {
        Send-Json $response 400 @{ error = 'Expected topic, prompt, selectedAnswer, correctAnswer, and isCorrect.' }
        continue
      }
      $model = [Environment]::GetEnvironmentVariable('OPENAI_MODEL')
      if ([string]::IsNullOrWhiteSpace($model)) { $model = 'gpt-6-astra' }
      $inputText = @"
Topic: $($payload.topic)
Question: $($payload.prompt)
Student's answer: $($payload.selectedAnswer)
Correct answer: $($payload.correctAnswer)
Was the student's answer correct: $($payload.isCorrect)
"@
      $apiRequest = @{
        model = $model
        instructions = 'You are a kind, precise Grade 10 tutor. Explain this answer in 2 to 4 short sentences. If the learner is wrong, identify the likely misconception gently, show the key reasoning step, and finish with one brief check-for-understanding question. If the learner is right, reinforce the reasoning and offer one useful next thought. Use plain text, no markdown headings.'
        input = $inputText
        max_output_tokens = 180
        store = $false
      } | ConvertTo-Json -Depth 6 -Compress
      try {
        $upstream = Invoke-RestMethod -Uri 'https://api.openai.com/v1/responses' -Method Post -Headers @{ Authorization = "Bearer $apiKey" } -ContentType 'application/json; charset=utf-8' -Body $apiRequest -TimeoutSec 35
        $feedback = @($upstream.output | Where-Object { $_.type -eq 'message' } | ForEach-Object { $_.content | Where-Object { $_.type -eq 'output_text' } | ForEach-Object { $_.text } }) -join "`n"
        if ([string]::IsNullOrWhiteSpace($feedback)) { throw 'The model returned no text.' }
        Send-Json $response 200 @{ feedback = $feedback; model = $model }
      } catch {
        $upstreamStatus = 0
        try { $upstreamStatus = [int]$_.Exception.Response.StatusCode } catch { }
        if ($upstreamStatus -eq 401) { Send-Json $response 502 @{ error = 'OpenAI rejected the API key. Check OPENAI_API_KEY and restart the server.'; code = 'invalid_api_key' } }
        else { Send-Json $response 502 @{ error = 'AI feedback is unavailable right now. The built-in explanation is still available.'; code = 'upstream_error' } }
      }
      continue
    }

    if ($request.HttpMethod -eq 'GET') {
      $relative = if ($path -eq '/') { 'index.html' } else { $path.TrimStart('/') }
      if ($relative -notin @('index.html', 'app.js', 'styles.css')) { Send-Json $response 404 @{ error = 'Not found.' }; continue }
      $filePath = Join-Path $root $relative
      $contentType = switch ([System.IO.Path]::GetExtension($filePath)) { '.html' { 'text/html; charset=utf-8' } '.js' { 'text/javascript; charset=utf-8' } '.css' { 'text/css; charset=utf-8' } }
      Send-Response $response 200 $contentType ([System.IO.File]::ReadAllBytes($filePath))
      continue
    }

    Send-Json $response 405 @{ error = 'Method not allowed.' }
  } catch {
    Write-Host ("Request failure: " + $_.Exception.ToString() + "`n" + $_.InvocationInfo.PositionMessage)
    try { Send-Json $response 500 @{ error = 'The local server could not process this request.' } } catch { }
  }
}
