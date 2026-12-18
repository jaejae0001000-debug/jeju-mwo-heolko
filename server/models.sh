#!/usr/bin/env bash
# Try a few Gemini model names on Vertex AI (global) and print which ones answer.
P=$(gcloud config get-value project 2>/dev/null); T=$(gcloud auth print-access-token)
for M in ${@:-gemini-3-flash gemini-3-flash-preview gemini-3.0-flash gemini-2.5-flash gemini-2.5-flash-lite gemini-flash-latest gemini-3-pro gemini-2.5-pro}; do
  C=$(curl -s -o /tmp/m.json -w '%{http_code}' -X POST "https://aiplatform.googleapis.com/v1/projects/$P/locations/global/publishers/google/models/$M:generateContent" \
    -H "Authorization: Bearer $T" -H 'Content-Type: application/json' -d '{"contents":[{"role":"user","parts":[{"text":"hi"}]}],"generationConfig":{"maxOutputTokens":5}}')
  echo "$C $M $(head -c 160 /tmp/m.json | tr '\n' ' ')"
done
