param(
  [Parameter(Mandatory=$true)][string]$Version
)

$ErrorActionPreference = 'Stop'

if ($Version -notmatch '^v\d+\.\d+\.\d+$') {
  throw "Version must look like v1.2.3"
}

git fetch --tags origin
$existing = git tag --list $Version
if ($existing) { throw "Tag already exists: $Version" }

git tag $Version
git push origin $Version
Write-Host "Tag pushed: $Version"
Write-Host "GitHub Actions will publish images. Then run: ./deploy/update-all.ps1 $Version"
