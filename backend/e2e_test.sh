#!/bin/bash
set -e
BASE="http://localhost:4000/api/v1"
PASS=0; FAIL=0

check() {
  local desc="$1" expected="$2" actual="$3"
  if [ "$actual" == "$expected" ]; then
    PASS=$((PASS+1)); echo "OK   $desc"
  else
    FAIL=$((FAIL+1)); echo "FAIL $desc (expected $expected, got $actual)"
  fi
}

jq_get() { (python -c "import json,sys; d=json.load(sys.stdin); print(d$1)" 2>/dev/null || python3 -c "import json,sys; d=json.load(sys.stdin); print(d$1)"); }

EMAIL="e2e-$(date +%s)@studio.com"

echo "== AUTH =="
SIGNUP=$(curl -s -w "\n%{http_code}" -X POST $BASE/auth/signup -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"SuperSecret123\",\"displayName\":\"E2E Tester\",\"organizationName\":\"E2E Studio\"}")
SIGNUP_BODY=$(echo "$SIGNUP" | head -n -1); SIGNUP_CODE=$(echo "$SIGNUP" | tail -1)
check "signup" 201 "$SIGNUP_CODE"

LOGIN=$(curl -s -X POST $BASE/auth/login -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL\",\"password\":\"SuperSecret123\"}")
ACCESS=$(echo "$LOGIN" | jq_get "['accessToken']")
AUTH="Authorization: Bearer $ACCESS"

ME_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/auth/me -H "$AUTH")
check "GET /auth/me" 200 "$ME_CODE"

echo "== ORGANIZATIONS =="
ORGS=$(curl -s $BASE/organizations -H "$AUTH")
ORG_ID=$(echo "$ORGS" | jq_get "[0]['id']")
ORGH="X-Org-Id: $ORG_ID"

ORG_GET_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/organizations/$ORG_ID -H "$AUTH")
check "GET org" 200 "$ORG_GET_CODE"

MEMBERS_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/organizations/$ORG_ID/members -H "$AUTH")
check "GET members" 200 "$MEMBERS_CODE"

APIKEY=$(curl -s -X POST $BASE/organizations/$ORG_ID/api-keys -H "$AUTH" -H "Content-Type: application/json" -d '{"name":"CI key"}')
APIKEY_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/organizations/$ORG_ID/api-keys -H "$AUTH" -H "Content-Type: application/json" -d '{"name":"CI key 2"}')
check "POST api-key" 201 "$APIKEY_CODE"

WEBHOOK_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/organizations/$ORG_ID/webhooks -H "$AUTH" -H "Content-Type: application/json" -d '{"url":"https://example.com/hook","eventTypes":["export.completed"]}')
check "POST webhook" 201 "$WEBHOOK_CODE"

SSO_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/organizations/$ORG_ID/sso -H "$AUTH" -H "Content-Type: application/json" -d '{"provider":"okta","domain":"e2e-studio.com"}')
check "POST sso" 201 "$SSO_CODE"

SCIM_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/organizations/$ORG_ID/scim-tokens -H "$AUTH")
check "POST scim-token" 201 "$SCIM_CODE"

echo "== BILLING / USAGE =="
PLANS_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/plans)
check "GET plans (public)" 200 "$PLANS_CODE"

SUB_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/organizations/$ORG_ID/subscription -H "$AUTH")
check "GET subscription" 200 "$SUB_CODE"

USAGE_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/organizations/$ORG_ID/usage -H "$AUTH")
check "GET usage" 200 "$USAGE_CODE"

INVOICES_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/organizations/$ORG_ID/invoices -H "$AUTH")
check "GET invoices" 200 "$INVOICES_CODE"

echo "== ASSETS =="
ASSETS_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/assets?category=character" -H "$AUTH" -H "$ORGH")
check "GET assets" 200 "$ASSETS_CODE"

echo "test svg" > ./tmp-test-asset.svg
UPLOAD=$(curl -s -X POST $BASE/assets/upload -H "$AUTH" -H "$ORGH" -F "file=@./tmp-test-asset.svg" -F "category=prop" -F "name=Test Prop")
UPLOAD_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/assets/upload -H "$AUTH" -H "$ORGH" -F "file=@./tmp-test-asset.svg" -F "category=prop" -F "name=Test Prop 2")
check "POST asset upload" 201 "$UPLOAD_CODE"
ASSET_ID=$(echo "$UPLOAD" | jq_get "['id']")

MYUP_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/assets/my-uploads -H "$AUTH" -H "$ORGH")
check "GET my-uploads" 200 "$MYUP_CODE"

echo "== PROJECTS / SCENES / OBJECTS =="
PROJECT=$(curl -s -X POST $BASE/projects -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"name":"E2E Project","canvasWidth":1080,"canvasHeight":1920}')
PROJECT_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/projects -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"name":"E2E Project 2"}')
check "POST project" 201 "$PROJECT_CODE"
PROJECT_ID=$(echo "$PROJECT" | jq_get "['id']")

PROJECT_GET_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/projects/$PROJECT_ID -H "$AUTH" -H "$ORGH")
check "GET project" 200 "$PROJECT_GET_CODE"

SCENES=$(curl -s $BASE/projects/$PROJECT_ID/scenes -H "$AUTH" -H "$ORGH")
SCENE_ID=$(echo "$SCENES" | jq_get "[0]['id']")
check "auto-created scene exists" "0" "$([ -n "$SCENE_ID" ] && [ "$SCENE_ID" != "None" ] && echo 0 || echo 1)"

OBJECT=$(curl -s -X POST $BASE/scenes/$SCENE_ID/objects -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" \
  -d '{"objectType":"character_part","name":"Body","positionX":100,"positionY":300}')
OBJECT_ID=$(echo "$OBJECT" | jq_get "['id']")
OBJECT_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/scenes/$SCENE_ID/objects -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"objectType":"character_part","name":"Body2"}')
check "POST object" 201 "$OBJECT_CODE"

CHILD=$(curl -s -X POST $BASE/scenes/$SCENE_ID/objects -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" \
  -d "{\"objectType\":\"character_part\",\"name\":\"Left Arm\",\"parentObjectId\":\"$OBJECT_ID\"}")
CHILD_ID=$(echo "$CHILD" | jq_get "['id']")

CHILDREN_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/objects/$OBJECT_ID/children -H "$AUTH" -H "$ORGH")
check "GET object children" 200 "$CHILDREN_CODE"

echo "== ANIMATION (tracks/keyframes) =="
TRACK=$(curl -s -X POST $BASE/objects/$OBJECT_ID/tracks -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"property":"position_x"}')
TRACK_ID=$(echo "$TRACK" | jq_get "['id']")
TRACK_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/objects/$OBJECT_ID/tracks -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"property":"opacity"}')
check "POST track" 201 "$TRACK_CODE"

KF_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/tracks/$TRACK_ID/keyframes -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"timeMs":0,"valueNumeric":0,"easing":"ease_in_out"}')
check "POST keyframe #1" 201 "$KF_CODE"
KF_CODE2=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/tracks/$TRACK_ID/keyframes -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"timeMs":5000,"valueNumeric":800,"easing":"ease_in_out"}')
check "POST keyframe #2" 201 "$KF_CODE2"

KFLIST_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/tracks/$TRACK_ID/keyframes -H "$AUTH" -H "$ORGH")
check "GET keyframes" 200 "$KFLIST_CODE"

echo "== EFFECTS =="
EFFECT_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/objects/$OBJECT_ID/effects -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"effectType":"glow","params":{"intensity":50}}')
check "POST effect" 201 "$EFFECT_CODE"

echo "== AI ANIMATE =="
AI_RESP=$(curl -s -w "\n%{http_code}" -X POST $BASE/projects/$PROJECT_ID/ai-animate -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" \
  -d "{\"prompt\":\"Make the character walk forward\",\"objectId\":\"$OBJECT_ID\",\"animationType\":\"character_motion\",\"motionStyle\":\"natural\",\"durationMs\":5000}")
AI_CODE=$(echo "$AI_RESP" | tail -1)
check "POST ai-animate" 201 "$AI_CODE"

AI_HISTORY_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/projects/$PROJECT_ID/ai-animate -H "$AUTH" -H "$ORGH")
check "GET ai-animate history" 200 "$AI_HISTORY_CODE"

echo "== EXPORT =="
EXPORT_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/projects/$PROJECT_ID/export -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"format":"mp4","quality":"high"}')
check "POST export job" 201 "$EXPORT_CODE"

echo "== USAGE AFTER AI+EXPORT (should be >0) =="
USAGE_AFTER=$(curl -s $BASE/organizations/$ORG_ID/usage -H "$AUTH")
AI_USED=$(echo "$USAGE_AFTER" | jq_get "['ai_generations_used']")
check "usage.ai_generations_used incremented" "1" "$AI_USED"

echo "== COMMENTS =="
COMMENT_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/projects/$PROJECT_ID/comments -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"body":"Looks great!"}')
check "POST comment" 201 "$COMMENT_CODE"

echo "== TEMPLATES =="
PUBLISH_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/projects/$PROJECT_ID/publish-template -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"category":"social","isPublic":true}')
check "POST publish-template" 201 "$PUBLISH_CODE"

TEMPLATES_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/projects/templates -H "$AUTH")
check "GET public templates" 200 "$TEMPLATES_CODE"

DUP_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/projects/$PROJECT_ID/duplicate -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{}')
check "POST duplicate project (deep copy)" 201 "$DUP_CODE"

VERSION_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/projects/$PROJECT_ID/versions -H "$AUTH" -H "$ORGH" -H "Content-Type: application/json" -d '{"label":"v1"}')
check "POST project version" 201 "$VERSION_CODE"

echo "== NOTIFICATIONS =="
NOTIF_PREF_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/notification-preferences -H "$AUTH")
check "GET notification-preferences" 200 "$NOTIF_PREF_CODE"

NOTIF_TOGGLE_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X PATCH $BASE/notification-preferences/product_updates -H "$AUTH" -H "Content-Type: application/json" -d '{"isEnabled":true}')
check "PATCH notification-preference" 200 "$NOTIF_TOGGLE_CODE"

echo "== ADMIN (with bootstrap token) =="
ADMIN_DASH_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/admin/dashboard -H "$AUTH" -H "X-Admin-Token: e2e-admin-token")
check "GET admin dashboard" 200 "$ADMIN_DASH_CODE"

FLAG_CODE=$(curl -s -o /dev/null -w "%{http_code}" -X POST $BASE/admin/feature-flags -H "$AUTH" -H "X-Admin-Token: e2e-admin-token" -H "Content-Type: application/json" -d '{"key":"e2e-test-flag","environment":"development","isEnabled":true,"rolloutPercentage":50}')
check "POST feature flag" 201 "$FLAG_CODE"

AUDIT_CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE/admin/audit-logs?orgId=$ORG_ID" -H "$AUTH" -H "X-Admin-Token: e2e-admin-token")
check "GET audit-logs" 200 "$AUDIT_CODE"

echo "== CROSS-TENANT ISOLATION CHECK =="
EMAIL2="e2e2-$(date +%s)@studio.com"
curl -s -X POST $BASE/auth/signup -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL2\",\"password\":\"SuperSecret123\",\"displayName\":\"Other Tester\"}" > /dev/null
LOGIN2=$(curl -s -X POST $BASE/auth/login -H "Content-Type: application/json" -d "{\"email\":\"$EMAIL2\",\"password\":\"SuperSecret123\"}")
ACCESS2=$(echo "$LOGIN2" | jq_get "['accessToken']")
CROSS_CODE=$(curl -s -o /dev/null -w "%{http_code}" $BASE/projects/$PROJECT_ID -H "Authorization: Bearer $ACCESS2" -H "$ORGH")
check "Other user blocked from foreign org (membership check)" 403 "$CROSS_CODE"

echo ""
echo "===================================="
echo "PASSED: $PASS   FAILED: $FAIL"
echo "===================================="
