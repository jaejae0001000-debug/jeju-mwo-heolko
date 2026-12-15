/**
 * 오늘 제주 뭐 헐코? 사용자 설문 — 테스트 응답 50개 자동 제출
 *
 * 주의: 실제 사용자 응답이 아닙니다. 응답 탭·요약 차트가 어떻게 보이는지 확인하려는 테스트용입니다.
 *  - 모든 응답의 10번 주관식이 "[테스트]"로 시작합니다.
 *  - 확인이 끝나면 deleteTestResponses() 를 실행하거나, 응답 탭 ⋮ > "모든 응답 삭제"로 지워 주세요.
 *  - 기획서·발표의 조사 결과로 쓰지 마세요.
 *
 * 사용법: script.google.com 새 프로젝트에 붙여 넣고 submitTestResponses 실행
 */

const FORM_ID = "1HV2QXv2LiV3KNUyF5tVod3VDwVcpsCDeQ4HoH87A2i8"; // 오늘 제주 뭐 헐코? 사용자 설문
const N = 50;

const Q1 = ["아직 안 가 봤어요 (계획 중)", "1번", "2~3번", "4번 이상", "제주에 살아요"];
const Q2 = ["혼자", "친구", "연인·배우자", "아이와 함께 가족", "부모님과 함께"];
const Q3 = ["자주 있어요", "가끔 있어요", "거의 없어요"];
const Q4 = ["날씨가 바뀌면 갈 곳을 처음부터 다시 찾아야 해요", "정보가 여러 앱·블로그에 흩어져 있어요",
  "관광객 많은 곳 말고 현지 느낌 나는 곳을 몰라요", "운영 시간·요금을 따로 확인해야 해요",
  "지금 있는 곳에서 얼마나 먼지 판단하기 어려워요"];
const Q5 = ["네이버·카카오 지도", "인스타그램", "블로그·유튜브", "여행 앱", "지인 추천"];
const Q6 = ["오늘 날씨", "지금 위치에서 거리", "지금 시간에 문 연 곳", "물때 (바닷길·해루질·스노클링)",
  "제철 음식·꽃", "유료·무료", "아이·반려동물 동반 가능 여부"];
const Q8 = ["꼭 해 보고 싶어요", "보상이 좋으면 해 볼래요", "별로 관심 없어요"];
const Q9 = ["앱 화면의 추천 카드", "카카오톡 메시지", "지도 위 표시", "하루 일정표"];

// 여행자 유형: 각 유형마다 고를 가능성이 높은 보기(번호)를 정해 둡니다.
const PERSONAS = [
  { name: "20대 커플", n: 10, q1: [1, 2], q2: [2], q3: [0, 1], q4: [0, 2, 1], q5: [1, 0, 2], q6: [0, 4, 1, 3], q7: [4, 5], q8: [0, 1], q9: [0, 2],
    notes: ["노을 예쁜 시간에 맞춰 갈 곳 알려 주면 좋겠어요", "커플 사진 찍기 좋은 곳 추천", "비 오는 날 데이트 코스가 필요해요", ""] },
  { name: "아이 동반 가족", n: 10, q1: [2, 3], q2: [3], q3: [0, 1], q4: [3, 4, 0], q5: [0, 2, 4], q6: [6, 0, 2, 5], q7: [4, 5], q8: [0, 1], q9: [3, 0],
    notes: ["아이 낮잠 시간 고려한 일정", "유모차 갈 수 있는지 표시해 주세요", "실내 놀이 공간 정보", ""] },
  { name: "혼자 여행", n: 9, q1: [1, 2, 3], q2: [0], q3: [1, 2], q4: [2, 1, 4], q5: [2, 1, 3], q6: [1, 3, 4, 5], q7: [3, 4, 5], q8: [1, 0, 2], q9: [2, 0],
    notes: ["버스로 갈 수 있는지 알려 주면 좋겠어요", "혼밥하기 좋은 곳", "사람 적은 오름 추천", ""] },
  { name: "친구 여행", n: 7, q1: [1, 2], q2: [1], q3: [1, 0], q4: [1, 0, 3], q5: [1, 0], q6: [0, 3, 4, 1], q7: [4, 5], q8: [0, 1], q9: [1, 0],
    notes: ["단톡방에 공유하기 쉬웠으면", "액티비티 위주 추천", ""] },
  { name: "부모님과 여행", n: 5, q1: [2, 3], q2: [4], q3: [1, 2], q4: [4, 3, 0], q5: [0, 4], q6: [1, 2, 4, 5], q7: [3, 4], q8: [1, 2], q9: [3, 1],
    notes: ["많이 안 걷는 곳 위주로", "글씨가 컸으면 좋겠어요", ""] },
  { name: "외국인 여행자", n: 5, q1: [0, 1], q2: [1, 2, 0], q3: [1, 0], q4: [1, 2, 3], q5: [3, 2], q6: [0, 2, 5, 1], q7: [4, 5], q8: [0, 1], q9: [0, 2],
    notes: ["English support please", "영어·중국어 안내가 있으면 좋겠어요", "Need info about bus routes", ""] },
  { name: "제주 도민", n: 4, q1: [4], q2: [3, 1, 2], q3: [2, 1], q4: [2, 0], q5: [0, 4], q6: [3, 4, 0], q7: [2, 3, 4], q8: [1, 2], q9: [0, 1],
    notes: ["물때 정보가 정확했으면", "주말 동네 나들이용으로 쓰고 싶어요", ""] },
];

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
// 선호 보기 앞쪽을 더 자주, 가끔은 전체 보기에서 고르기
function prefer(pref, total) { return Math.random() < 0.8 ? pick(pref) : Math.floor(Math.random() * total); }
function preferMany(pref, total, count) {
  const set = new Set();
  let guard = 0;
  while (set.size < count && guard++ < 50) set.add(prefer(pref, total));
  return [...set];
}

function submitTestResponses() {
  const form = FormApp.openById(FORM_ID);
  const items = form.getItems();
  if (items.length !== 10) throw new Error("문항이 10개가 아닙니다: " + items.length);

  const list = [];
  PERSONAS.forEach(p => { for (let i = 0; i < p.n; i++) list.push(p); });
  if (list.length !== N) throw new Error("유형 인원 합이 50이 아닙니다: " + list.length);

  list.forEach((p, idx) => {
    const r = form.createResponse();
    r.withItemResponse(items[0].asMultipleChoiceItem().createResponse(Q1[prefer(p.q1, Q1.length)]));
    r.withItemResponse(items[1].asMultipleChoiceItem().createResponse(Q2[Math.random() < 0.9 ? pick(p.q2) : pick([0, 1, 2, 3, 4])]));
    r.withItemResponse(items[2].asMultipleChoiceItem().createResponse(Q3[prefer(p.q3, Q3.length)]));
    r.withItemResponse(items[3].asCheckboxItem().createResponse(preferMany(p.q4, Q4.length, 1 + Math.floor(Math.random() * 2)).map(k => Q4[k])));
    r.withItemResponse(items[4].asCheckboxItem().createResponse(preferMany(p.q5, Q5.length, 1 + Math.floor(Math.random() * 3)).map(k => Q5[k])));
    r.withItemResponse(items[5].asCheckboxItem().createResponse(preferMany(p.q6, Q6.length, 1 + Math.floor(Math.random() * 3)).map(k => Q6[k])));
    r.withItemResponse(items[6].asScaleItem().createResponse(pick(p.q7)));
    r.withItemResponse(items[7].asMultipleChoiceItem().createResponse(Q8[prefer(p.q8, Q8.length)]));
    r.withItemResponse(items[8].asMultipleChoiceItem().createResponse(Q9[prefer(p.q9, Q9.length)]));
    const note = pick(p.notes);
    r.withItemResponse(items[9].asParagraphTextItem().createResponse(`[테스트] ${p.name}${note ? " · " + note : ""}`));
    r.submit();
    if ((idx + 1) % 10 === 0) Logger.log(`${idx + 1}개 제출`);
  });
  Logger.log(`테스트 응답 ${N}개 제출 완료. 지금 응답 수: ${form.getResponses().length}`);
}

// 10번 답이 "[테스트]"로 시작하는 응답만 지웁니다.
function deleteTestResponses() {
  const form = FormApp.openById(FORM_ID);
  const last = form.getItems()[9];
  let n = 0;
  form.getResponses().forEach(res => {
    const ir = res.getResponseForItem(last);
    if (ir && String(ir.getResponse()).startsWith("[테스트]")) { form.deleteResponse(res.getId()); n++; }
  });
  Logger.log(`테스트 응답 ${n}개 삭제`);
}
