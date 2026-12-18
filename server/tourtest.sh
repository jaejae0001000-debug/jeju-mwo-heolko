#!/usr/bin/env bash
# Check the 한국관광공사 TourAPI key from Cloud Shell (prints only the API's answer, never the key).
K=$(gcloud secrets versions access latest --secret tour-key | tr -d '\r\n ')
B="https://apis.data.go.kr/B551011/KorService2/searchFestival2?serviceKey=$K&MobileOS=ETC&MobileApp=JejuMwoHeolko&_type=json&numOfRows=3&pageNo=1&arrange=A&eventStartDate=$(date -d '-120 days' +%Y%m%d)"
for A in "&areaCode=39" "&lDongRegnCd=50" ""; do
  echo "== area [$A]"; curl -sS -m 20 "$B$A" | head -c 500; echo
done
