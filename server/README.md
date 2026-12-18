# 오늘 제주 Agent 중계 서버 (Cloud Run)

앱이 보낸 실시간 날씨·물때 데이터와 질문을 받아 Google Gemini(Vertex AI)에 물어보고, 답을 돌려줍니다.

- **API 키 없음:** Cloud Run 서비스 계정 권한으로 Gemini를 부릅니다. 저장소에 비밀 값이 없습니다.
- **허용 주소:** `ALLOW_ORIGINS`에 있는 주소(기본: GitHub Pages)와 localhost에서 온 요청만 받습니다.
- **제한:** 방문자당 1분에 10번, 답 길이 최대 3,000토큰, 서버 인스턴스 최대 2개.
- **규칙 고정:** Agent 지시문(지어내지 않기, 목록 안에서만 고르기, 필요할 때만 되묻기)은 서버에 있어 사용자가 바꿀 수 없습니다.

## 배포 (Cloud Shell)

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com aiplatform.googleapis.com
git clone https://github.com/jaejae0001000-debug/jeju-mwo-heolko.git && cd jeju-mwo-heolko/server
gcloud run deploy jeju-agent --source . --function agent --base-image nodejs22 \
  --region asia-northeast3 --allow-unauthenticated --max-instances 2 --memory 256Mi
PN=$(gcloud projects describe $(gcloud config get-value project) --format='value(projectNumber)')
gcloud projects add-iam-policy-binding $(gcloud config get-value project) \
  --member="serviceAccount:${PN}-compute@developer.gserviceaccount.com" --role=roles/aiplatform.user
```

배포 후 나온 서비스 주소를 앱(`docs/날씨배경-데모.html`의 `RELAY`)에 넣습니다.

## 나중에 배포할 때

- 기상청·국립해양조사원 API 키는 Secret Manager에 넣고 이 서버에서 조회합니다.
- 모델은 환경 변수 `MODEL`로 바꿉니다(기본 gemini-3-flash-preview). `models.sh`로 이 프로젝트에서 쓸 수 있는 모델을 확인합니다.

## AI Studio 무료 키로 쓰기 (결제 계정 없이)

1. https://aistudio.google.com/apikey 에서 키를 만듭니다. 결제가 연결되지 않은 **새 프로젝트**에 만들면 무료 사용량으로만 동작합니다.
2. Cloud Shell에서 아래 명령을 입력하고, 키를 붙여 넣은 뒤 Enter, Ctrl+D를 누릅니다. 키는 화면과 저장소에 남지 않고 Secret Manager에만 저장됩니다.
   ```bash
   gcloud secrets create gemini-key --data-file=-
   ```
3. `bash jeju-mwo-heolko/server/deploy.sh`를 다시 실행하면 서버가 키를 읽어 AI Studio로 Gemini를 부릅니다. 키를 바꿀 때는 `gcloud secrets versions add gemini-key --data-file=-` 후 다시 배포합니다.

## 구글 검색

장소 목록과 실시간 데이터로 답할 수 없는 제주 질문(예: "제주대학교에 카페 있어?")은 Agent가 검색어를 정하고, 서버가 Gemini의 구글 검색으로 찾아봅니다. Gemini는 검색 결과에 있는 내용만으로 다시 답하고, 앱은 답 아래에 출처 링크를 보여 줍니다.

구글 검색은 **무료 사용량에 포함되지 않습니다**(무료 키로는 429). 키를 만든 AI Studio 프로젝트에 결제를 연결하거나, 결제 계정을 유료로 업그레이드해 Vertex AI로 쓰면 동작합니다. 검색을 못 하면 Agent가 검색하지 못했다고 안내합니다.

## 구글 지도 장소 검색 (키 없음)

카페·식당 같은 장소 질문은 Google Maps Places API(New) Text Search로 찾습니다. Cloud Run 자체 권한으로 부르므로 키가 없습니다. 이름·주소·영업 상태·지도 링크(Pro 등급, 매달 5,000건 무료)만 요청합니다.

Maps 이용약관에 맞춰:
- 검색 결과는 **Gemini가 다시 쓰지 않고** 받은 그대로 목록으로 보여 줍니다(지도 콘텐츠로 새 글을 만드는 것은 금지). 답 문장은 고정 문구입니다.
- 결과 아래에 **Google Maps** 표시를 붙이고, 이름·주소는 저장하지 않습니다.
- 다른 회사 지도 위에는 표시하지 않습니다.

## 행사·전시 질문 (한국관광공사 TourAPI + 구글 지도 대체)

- 축제·행사·전시·공연 질문은 Agent가 kind "event"로 정하고, 서버가 한국관광공사 TourAPI 행사정보(제주, 진행 중이거나 60일 안에 시작)를 조회해 Gemini가 그 목록 안에서만 답해요. 앱은 행사 이름·기간·장소와 "출처: 한국관광공사 행사 정보"를 보여 줘요.
- 키는 공공데이터포털(data.go.kr)의 "한국관광공사_국문 관광정보 서비스" 인증키(Decoding 키)를 Secret Manager `tour-key`에 넣어요. 저장소에는 넣지 않아요.
  ```bash
  gcloud secrets create tour-key --data-file=-
  ```
- 키가 없거나 조회가 안 되면 구글 지도 장소 검색(예: "제주 전시")으로 대신 찾아요. 구글 검색이 막힌 일반 질문도 지도 검색으로 대신해요.
