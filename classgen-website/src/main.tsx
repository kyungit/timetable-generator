import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import * as XLSX from "xlsx";
import "./styles.css";

const features = [
  ["조건 기반 자동 생성", "교사, 담임학급, 교실의 중복과 불가 시간, 학급 공강, 담임교사의 점심 공강, 과목별 2시간 연속수업을 확인하며 시간표를 배정합니다."],
  ["엑셀 일괄 등록", "제공 양식에 학교 데이터를 입력하고 한 번에 수업계로 등록합니다."],
  ["합반 수업 지원", "수준별 수업처럼 여러 학급이 함께 듣는 수업을 같은 시간에 배정합니다."],
  ["내 컴퓨터에만 저장", "계정이나 서버 없이 모든 데이터를 사용자의 기기에 보관합니다."],
];

function downloadTemplate() {
  const book = XLSX.utils.book_new();
  const sheets: Record<string, Record<string, string | number>[]> = {
    "교사": [{ "교사명": "김국어", "담당과목": "국어,진로", "주당최대": 20, "하루최대": 5, "수업불가시간": "금7", "필수수업시간": "화2", "선호시간대": "오전 선호", "메모": "담당과목이 여러 개면 쉼표로 구분" }],
    "담임학급": [{ "학급명": "1학년 1반", "학년": 1, "기본교실": "1-1 교실", "담임교사": "김국어" }],
    "과목": [{ "과목명": "미술", "학년": 1, "기본주당시수": 2, "주요과목": "N", "2시간연속수업": "Y", "필요교실": "" }],
    "교실": [{ "교실명": "과학실", "교실유형": "특별실" }],
    "수업배정": [{ "학급명": "1학년 1반", "과목명": "국어", "교사명": "김국어", "교실명": "", "주당시수": 4, "고정시간": "" }],
  };
  Object.entries(sheets).forEach(([name, rows]) => XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(rows), name));
  XLSX.writeFile(book, "수업계-일괄등록-양식.xlsx");
}

function App() {
  return <><header><b>수업계</b><nav><a href="#features">주요 기능</a><a href="#guide">사용 방법</a><a href="#faq">FAQ</a></nav><button onClick={downloadTemplate}>엑셀 양식 다운로드</button></header>
  <main><section className="hero"><div><span>학교 시간표를 더 가볍게</span><h1>복잡한 시간표,<br/><em>수업계</em>로 정리하세요.</h1><p>엑셀 양식에 교사와 담임학급, 과목 정보를 입력하면 충돌 없는 시간표 초안을 빠르게 만듭니다. 모든 작업은 내 컴퓨터에서 안전하게 처리됩니다.</p><div className="buttons"><button onClick={downloadTemplate}>엑셀 양식 다운로드</button><a href="#guide">사용 방법 보기</a></div></div><div className="preview"><div className="window"><i/><i/><i/></div><h3>1학년 1반 시간표</h3>{["월 1교시 · 국어 · 김국어","화 2교시 · 수학 · 박수학","수 3교시 · 영어 · 이영어"].map((item) => <p key={item}>{item}</p>)}</div></section>
  <section id="features"><small>FEATURES</small><h2>시간표 작성에 필요한 핵심 기능</h2><div className="features">{features.map(([title, text], index) => <article key={title}><b>0{index + 1}</b><h3>{title}</h3><p>{text}</p></article>)}</div></section>
  <section id="guide" className="guide"><small>HOW IT WORKS</small><h2>세 단계면 충분합니다</h2><div>{["홈페이지에서 엑셀 양식을 내려받아 학교 정보를 입력합니다.","수업계에서 엑셀 일괄 등록 후 수업 조건을 확인합니다.","자동 생성 후 필요한 부분을 직접 수정합니다."].map((item, index) => <article key={item}><b>{index + 1}</b><p>{item}</p></article>)}</div><p>합반 수업은 각 학급의 수업을 먼저 등록한 뒤 프로그램의 합반 관리 탭에서 함께 묶으세요.</p></section>
  <section id="faq"><small>FAQ</small><h2>자주 묻는 질문</h2><details open><summary>인터넷 연결이 필요한가요?</summary><p>아니요. 설치 후 모든 핵심 기능은 로컬에서 동작합니다.</p></details><details><summary>교실 칸을 비우면 어떻게 되나요?</summary><p>해당 담임학급의 기본 교실을 사용합니다. 일부 차시만 과학실을 사용한다면 그 차시를 별도 수업 배정으로 등록하세요.</p></details><details><summary>교사 수업 불가 시간은 어떻게 입력하나요?</summary><p>월1은 월요일 1교시, 월은 월요일 전체를 제외합니다. 필수 수업 시간은 반드시 월1처럼 교시까지 입력하며, 여러 조건은 쉼표로 구분합니다.</p></details></section></main>
  <footer><b>수업계</b><p>문의: sueopgye@example.com · 업데이트 내역: v0.2 엑셀 및 합반 지원</p></footer></>;
}
createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>);
