$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$RustDir = Join-Path $ProjectRoot "rust-core"
$AndroidDir = Join-Path $ProjectRoot "android"
$JniLibs = Join-Path $AndroidDir "app\src\main\jniLibs"

# Load persistent local release signing credentials if present (kept outside the git repo).
$LocalSigningEnv = "C:\Users\Miguel Perez\Desktop\CODEX\rustify-signing.env"
if (-not $env:RUSTIFY_KEYSTORE_PATH -and (Test-Path $LocalSigningEnv)) {
    Get-Content $LocalSigningEnv | ForEach-Object {
        if ($_ -match '^([A-Z0-9_]+)=(.*)$') {
            Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2]
        }
    }
}

$SdkDir = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA "Android\Sdk" }
$NdkDir = Get-ChildItem (Join-Path $SdkDir "ndk") -Directory -ErrorAction SilentlyContinue |
    Sort-Object Name -Descending |
    Select-Object -First 1 -ExpandProperty FullName

if (-not $NdkDir) {
    throw "No se encontró Android NDK en $SdkDir\ndk"
}

$ToolchainBin = Join-Path $NdkDir "toolchains\llvm\prebuilt\windows-x86_64\bin"
$ArPath = Join-Path $ToolchainBin "llvm-ar.exe"

Write-Host "==> Usando NDK: $NdkDir" -ForegroundColor Cyan

$Targets = @(
    @{ Triple = "aarch64-linux-android"; Abi = "arm64-v8a"; Clang = "aarch64-linux-android24-clang.cmd"; EnvKey = "AARCH64_LINUX_ANDROID" }
)

Push-Location $RustDir
try {
    foreach ($t in $Targets) {
        $clangPath = Join-Path $ToolchainBin $t.Clang
        $env:PATH = "$ToolchainBin;$env:PATH"
        Set-Item -Path "Env:CC_$($t.Triple.Replace('-', '_'))" -Value $clangPath
        Set-Item -Path "Env:AR_$($t.Triple.Replace('-', '_'))" -Value $ArPath
        Set-Item -Path "Env:CARGO_TARGET_$($t.EnvKey)_LINKER" -Value $clangPath
        Set-Item -Path "Env:CARGO_TARGET_$($t.EnvKey)_AR" -Value $ArPath

        Write-Host "==> Compilando Rust core para $($t.Triple) ($($t.Abi))..." -ForegroundColor Green
        cargo build --release --target $t.Triple
        if ($LASTEXITCODE -ne 0) { throw "Error compilando Rust para $($t.Triple)" }

        $abiOut = Join-Path $JniLibs $t.Abi
        New-Item -ItemType Directory -Force -Path $abiOut | Out-Null
        Copy-Item -Force (Join-Path $RustDir "target\$($t.Triple)\release\librustify_core.so") (Join-Path $abiOut "librustify_core.so")
    }
} finally {
    Pop-Location
}

Remove-Item -Recurse -Force (Join-Path $JniLibs "armeabi-v7a") -ErrorAction SilentlyContinue

$JavaHome = if (Test-Path "C:\Program Files\Android\Android Studio\jbr") {
    "C:\Program Files\Android\Android Studio\jbr"
} elseif (Test-Path "C:\Program Files\Java\jdk-25") {
    "C:\Program Files\Java\jdk-25"
} else {
    $env:JAVA_HOME
}
$env:JAVA_HOME = $JavaHome
$env:ANDROID_HOME = $SdkDir

$GradleBin = Join-Path $AndroidDir "gradlew.bat"
if (-not (Test-Path $GradleBin)) {
    $GradleBin = Get-ChildItem "$env:USERPROFILE\.gradle\wrapper\dists" -Recurse -Filter "gradle.bat" -ErrorAction SilentlyContinue |
        Select-Object -First 1 -ExpandProperty FullName
}
if (-not $GradleBin) {
    $GradleBin = (Get-Command gradle -ErrorAction Stop).Source
}

Write-Host "==> Compilando APK Release (GeckoView + Rust + Spicetify)..." -ForegroundColor Green
Push-Location $AndroidDir
try {
    & $GradleBin assembleRelease --no-daemon
    if ($LASTEXITCODE -ne 0) { throw "Error compilando APK Release" }
} finally {
    Pop-Location
}

$ApkSrc = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release.apk"
$ApkOut = Join-Path $ProjectRoot "RustifyVanced-v3.4.1-arm64.apk"
Copy-Item -Force $ApkSrc $ApkOut
$Hash = (Get-FileHash -Algorithm SHA256 $ApkOut).Hash.ToLower()
$SizeMb = [math]::Round((Get-Item $ApkOut).Length / 1MB, 2)
Write-Host "==> APK generado: $ApkOut ($SizeMb MB)" -ForegroundColor Cyan
Write-Host "==> SHA-256: $Hash" -ForegroundColor DarkCyan
