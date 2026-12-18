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
