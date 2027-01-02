#!/usr/bin/env bash
# Tests that hooks/config-protection stops shell writes to linter and compiler settings, and nothing else.
set -euo pipefail
HOOK="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)/hooks/config-protection"
unset ULTRAPOWERS_HOOK_PROFILE
PASS=0; FAIL=0
check() { # expected exit code, command
    local code=0
    jq -nc --arg c "$2" '{tool_name:"Bash",tool_input:{command:$c}}' | bash "$HOOK" 2>/dev/null || code=$?
    if [ "$code" = "$1" ]; then PASS=$((PASS + 1)); else FAIL=$((FAIL + 1)); echo "  FAIL: expected $1, got $code: $2"; fi
}

while IFS= read -r c; do check 0 "$c"; done <<'PASSING'
sed -n 1,5p tsconfig.json
npx tsc -p tsconfig.json 2>&1
npx tsc -p tsconfig.json > build.log
git add platform.ts tsconfig.json
cat tsconfig.json | tee copy.txt
cp tsconfig.json /tmp/backup.json
sed -i '' s/a/b/ app.ts && npx tsc -p tsconfig.json
rm old.ts; cat biome.json
docker run --rm app cat .eslintrc
npx stylelint src > report.txt
awk '{print}' .prettierrc
git commit -m 'format' -- tsconfig.json
git commit -m "format" -- tsconfig.json
sed -i '' 's/tsconfig.json/x/' app.ts
rm "old file.ts" && npx eslint -c eslint.config.mjs .
cp "My App/tsconfig.json" backup.json 2>/dev/null
PASSING
check 0 $'rm old.ts\ncat tsconfig.json'

while IFS= read -r c; do check 2 "$c"; done <<'BLOCKED'
echo {} > tsconfig.json
echo root >> ./config/.editorconfig
echo {} >tsconfig.json
cat package.json | tee biome.json
sed -i s/true/false/ tsconfig.json
sed -i '' 's|a|b|' packages/app/tsconfig.json
perl -pi -e s/a/b/ .eslintrc.json
rm -f .eslintrc.json
mv .prettierrc old.txt
cp other.json tsconfig.json
cd app && rm tsconfig.json
git rm .flake8
echo "{}" > tsconfig.json
printf '%s' "{\"a\": 1}" > "tsconfig.json"
rm "app/tsconfig.json"
echo {} > 'My App/tsconfig.json'
cp new.json tsconfig.json 2>/dev/null
sed -i '' 's/true/false/;s/always/never/' tsconfig.json
echo {} > eslint.config.mjs
echo {} > tsconfig.build.json
BLOCKED

echo "config-protection: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]
