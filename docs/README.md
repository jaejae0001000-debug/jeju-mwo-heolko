# 오늘 제주 뭐 헐코?

날씨·물때·제철을 AI Agent가 한 번에 따져, 오늘 제주에서 갈 만한 자연 경험 3곳과 동선, 작은 자연 미션을 추천하는 서비스 기획입니다.

제주대 청년도약 부트캠프 BOOT UP 3기 · ZPT 기업과제

## 폴더 구성

| 파일 | 내용 |
|---|---|
| `docs/기획서.md` | 기획서 본문 (1~12번 항목) |
| `docs/plan.html` | 기획서 웹페이지. 맨 위에 앱 첫 화면 데모가 들어 있습니다 |
| `docs/app.html` | 기획서 첫 화면(제목 + 앱 미니 데모)을 그대로 실행하는 페이지. 인터넷 주소: https://jaejae0001000-debug.github.io/jeju-mwo-heolko/docs/app.html |
| `docs/demo.html` | 앱 본체. 날씨별 배경, 지역 선택, 시간·휴관일에 맞춘 추천, Agent 대화창, 미션 기록 |
| `docs/발표자료/` | 데모데이 발표 자료 14장 (슬라이드별 html, 발표 멘트 포함, 설문 슬라이드 포함). 원본은 Claude 발표 자료 페이지 |
| `docs/midterm.html` | 중간평가 발표 자료 20장 (HTML). ← → 키로 넘기고, 앱 데모를 슬라이드 안에서 바로 써 볼 수 있습니다. 인터넷 주소: https://jaejae0001000-debug.github.io/jeju-mwo-heolko/docs/midterm.html |
| `docs/설문지.md` | 사용자 필요 조사 설문 10문항 (같은 내용을 구글 폼으로도 만듦) |
| `docs/survey.html` | 휴대폰용 설문 페이지 (한 화면에 한 문항, 진행 바, 제출·감사 화면) |
| `docs/설문결과.xlsx` | 구글 폼 응답을 내려받은 엑셀. **지금은 동작 확인용 테스트 응답 50개뿐**(10번 답이 "[테스트]"로 시작)이라 실제 조사 결과가 아닙니다 |
| `docs/report.html` | 설문 리포트 웹페이지. 문항별 그래프와 분석, 주관식 묶음. **지금은 테스트 응답 50개로 만든 것**. 인터넷 주소: https://jaejae0001000-debug.github.io/jeju-mwo-heolko/docs/report.html |
| `docs/report.xlsx` | 리포트 집계 엑셀. 문항마다 시트와 연결 차트(숫자를 고치면 차트도 바뀜). **테스트 응답 기준** |
| `docs/report.docx` | 리포트 워드 문서. 분석·인사이트·대표 그룹·페르소나와 결과 표. **테스트 응답 기준** |
| `오늘_제주_뭐_헐코_ZPT_기업과제_최종기획서 (1).pdf` | 최종 기획서 PDF |

## 데모 보기

| 화면 | 주소 |
| --- | --- |
| 앱 (실시간 날씨·물때 + AI Agent) | https://jeju-mwo-heolko.vercel.app/ |
| 기획서 | https://jeju-mwo-heolko.vercel.app/plan |
| 중간평가 발표 자료 | https://jeju-mwo-heolko.vercel.app/midterm |
| 설문 리포트 (AI를 사용한 가상의 응답 50건) | https://jeju-mwo-heolko.vercel.app/report |

Vercel이 GitHub `main` 브랜치에 푸시할 때마다 `docs` 폴더를 자동으로 다시 배포합니다. 같은 파일은 GitHub Pages(https://jaejae0001000-debug.github.io/jeju-mwo-heolko/docs/demo.html)에서도 열립니다.

- 날씨·물때는 Open-Meteo 실시간 데이터, Agent 답변은 Gemini(중계 서버 `server/`)입니다. 장소 검색은 구글 지도, 행사는 한국관광공사 정보를 씁니다.
- 운영 시간·요금·배 시간은 예시이거나 "확인 필요"로 안내합니다.
- 대화와 미션 기록은 회원가입 없이 이 기기의 브라우저에만 저장됩니다.
