#!/usr/bin/env bash
# Deploy the 오늘 제주 Agent relay to Cloud Run (run in Cloud Shell from the repo's server folder or anywhere).
set -u
cd "$(dirname "$0")"
P=$(gcloud config get-value project 2>/dev/null)
R=asia-northeast3
echo "== project: $P"

echo "== 1/5 enable APIs"
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com billingbudgets.googleapis.com places.googleapis.com --quiet || exit 1

echo "== 2/5 let the server's account call Gemini (Vertex AI user)"
PN=$(gcloud projects describe "$P" --format='value(projectNumber)')
SA="${PN}-compute@developer.gserviceaccount.com"
for ROLE in roles/aiplatform.user roles/run.builder roles/logging.logWriter roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$P" --member="serviceAccount:$SA" --role=$ROLE --condition=None --quiet >/dev/null && echo "ok: $ROLE"
done
SECRET_FLAG=()
gcloud services enable secretmanager.googleapis.com --quiet
if gcloud secrets describe gemini-key >/dev/null 2>&1; then
  gcloud secrets add-iam-policy-binding gemini-key --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null && echo "ok: AI Studio key (secret gemini-key) will be used"
  SECRETS="GEMINI_API_KEY=gemini-key:latest"
else echo "no secret gemini-key: using Vertex AI (needs a paid billing account)"; fi
if gcloud secrets describe tour-key >/dev/null 2>&1; then
  gcloud secrets add-iam-policy-binding tour-key --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor --quiet >/dev/null && echo "ok: 한국관광공사 TourAPI key (secret tour-key) will be used"
  SECRETS="${SECRETS:+$SECRETS,}TOUR_API_KEY=tour-key:latest"
else echo "no secret tour-key: event questions fall back to Google Maps"; fi
[ -n "${SECRETS:-}" ] && SECRET_FLAG=(--set-secrets "$SECRETS")
sleep 20 # let the new roles reach the build

echo "== 3/5 deploy"
gcloud run deploy jeju-agent --source . --function agent --base-image nodejs22 \
  --region "$R" --allow-unauthenticated --max-instances 2 --memory 256Mi "${SECRET_FLAG[@]}" --quiet || exit 1
URL=$(gcloud run services describe jeju-agent --region "$R" --format='value(status.url)')

echo "== 4/5 budget alert (30,000 KRW, mail at 50% / 90% / 100%)"
BA=$(gcloud billing projects describe "$P" --format='value(billingAccountName)' | sed 's#billingAccounts/##')
if [ -n "$BA" ] && ! gcloud billing budgets list --billing-account="$BA" --format='value(displayName)' 2>/dev/null | grep -q '^jeju-agent$'; then
  gcloud billing budgets create --billing-account="$BA" --display-name=jeju-agent --budget-amount=30000KRW \
    --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0 --quiet >/dev/null && echo "ok: budget" || echo "budget: skipped (set it in Billing > Budgets)"
else echo "budget: already there or no billing account"; fi

echo "== 5/5 test"
curl -s -X POST "$URL" -H 'Origin: https://jaejae0001000-debug.github.io' -H 'Content-Type: application/json' \
  -d '{"messages":[{"role":"user","content":"[장소 목록]\n사려니숲길 | 조천 | 숲\n[사용자 질문]\n비 오는데 갈 곳?"}]}' | head -c 600; echo
echo "RELAY_URL=$URL"
