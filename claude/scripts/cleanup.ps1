Write-Host "Cleaning project..."

Remove-Item -Recurse -Force node_modules
Remove-Item -Force package-lock.json

npm install
