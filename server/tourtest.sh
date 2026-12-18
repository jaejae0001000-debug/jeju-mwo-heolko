#!/usr/bin/env bash
# Check the 한국관광공사 TourAPI key from Cloud Shell (prints only event titles and dates, never the key).
K=$(gcloud secrets versions access latest --secret tour-key | tr -d '\r\n ')
U="https://apis.data.go.kr/B551011/KorService2/searchFestival2?serviceKey=$K&MobileOS=ETC&MobileApp=JejuMwoHeolko&_type=json&numOfRows=300&pageNo=1&arrange=A&eventStartDate=$(date -d '-120 days' +%Y%m%d)&lDongRegnCd=50"
curl -sS -m 30 "$U" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const j=JSON.parse(s),b=j.response.body,it=[].concat((b.items||{}).item||[]);const t=new Date(Date.now()+9*36e5).toISOString().slice(0,10).replace(/-/g,"");console.log("total",b.totalCount,"got",it.length,"today",t);it.sort((a,c)=>a.eventenddate.localeCompare(c.eventenddate)).slice(-15).forEach(x=>console.log(x.eventstartdate,x.eventenddate,x.title))})'
