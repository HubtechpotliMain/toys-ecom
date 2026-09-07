# Push admin collections/join-crash fix to BOTH production remotes (main).
# Run in PowerShell from repo root:  .\scripts\push-admin-collections-fix.ps1

$ErrorActionPreference = "Stop"
Set-Location "C:\Toy E com"

git status --short
git branch --show-current

git add `
  "apps/admin/app/(dashboard)/catalog/rules/page.tsx" `
  "apps/admin/app/(dashboard)/collections/[id]/page.tsx" `
  "apps/admin/app/(dashboard)/homepage/sections/choose-your-adventure/page.tsx" `
  "apps/admin/app/(dashboard)/search-platform/page.tsx" `
  "apps/admin/app/(dashboard)/search-platform/synonyms/page.tsx" `
  "apps/admin/components/banners/banner-slot-form.tsx" `
  "apps/admin/components/products/wizard/ChipMultiSelect.tsx" `
  "apps/admin/components/products/wizard/EnterpriseProductWizard.tsx" `
  "apps/admin/components/products/wizard/wizard-seo.test.ts" `
  "apps/admin/components/products/wizard/wizard-seo.ts" `
  "apps/admin/components/products/wizard/wizard-gifting.ts" `
  "apps/admin/components/products/wizard/wizard-gifting.test.ts" `
  "apps/admin/lib/api-client.ts" `
  "apps/admin/lib/api/index.ts" `
  "apps/admin/lib/__tests__/admin-catalog-list.test.ts" `
  "apps/admin/lib/admin-catalog-list.ts" `
  "apps/admin/lib/normalize-string-array.ts" `
  "apps/admin/package.json" `
  "apps/api/src/modules/catalog/catalog.controller.ts" `
  "apps/api/src/modules/pim/product-view.assembler.ts" `
  "apps/api/test/admin-collections-limit.spec.ts" `
  "packages/utils/src/index.ts" `
  "packages/utils/src/normalize-string-array.test.ts" `
  "packages/utils/src/normalize-string-array.ts" `
  "scripts/verify-admin-collections-fix.mjs" `
  "scripts/push-admin-collections-fix.ps1"

$msg = @"
fix(admin): resolve collections limit 400 and join crash on edit

Align admin collections list with clampLimit(max 200), normalize string-array JSONB at ProductView and form boundaries, and harden the API client so validation errors cannot crash the edit route.
"@

git commit -m $msg
if ($LASTEXITCODE -ne 0) { throw "commit failed" }

git push toys-ecom main
if ($LASTEXITCODE -ne 0) { throw "push toys-ecom failed" }

git push origin main
if ($LASTEXITCODE -ne 0) { throw "push origin failed" }

git status
git log -1 --oneline
Write-Host "Pushed main to toys-ecom and origin."
