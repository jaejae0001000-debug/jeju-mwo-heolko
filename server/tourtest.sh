#!/usr/bin/env bash
# Check the 한국관광공사 TourAPI key from Cloud Shell (prints only the API's answer, never the key).
K=$(gcloud secrets versions access latest --secret tour-key | tr -d '\r\n ')
U="https://apis.data.go.kr/B551011/KorService2/searchFestival2?serviceKey=$K&MobileOS=ETC&MobileApp=JejuMwoHeolko&_type=json&numOfRows=3&pageNo=1&arrange=A&eventStartDate=$(date +%Y%m01)&areaCode=39"
echo "== curl"; curl -sS -m 20 "$U" | head -c 600; echo
echo "== node fetch"; U="$U" node -e 'fetch(process.env.U).then(r=>r.text()).then(t=>console.log(t.slice(0,300))).catch(e=>console.log("ERR", e.message, e.cause && (e.cause.code||e.cause.message)))'
