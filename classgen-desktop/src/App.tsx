import { useEffect, useMemo, useRef, useState } from "react";
import { className, collisionTestData, days, grades, initialData, lessonRoomName, normalizeData, periods, periodsForDay, timetablePeriods, uid } from "./data";
import { exportTimetableExcel, importExcel } from "./excel";
import { conflicts, generate, placementCandidates, slotHasConflict } from "./scheduler";
import type { AppData, Entity, Lesson, Room, SchoolClass, Slot, Subject, Teacher } from "./types";
import logo from "./assets/sueopgye-icon.png";
import "./period-settings.css";
import "./management-grid.css";

type Tab = "시간표" | "교사" | "과목" | "교실" | "수업 배정" | "합반 관리";
const tabs: Tab[] = ["시간표", "교사", "과목", "교실", "수업 배정", "합반 관리"];
const storeKey = "classgen-data-v1";
const blank = {
  teachers: { name: "", subject: "", homeroomClassId: "", maxWeekly: 20, maxDaily: 5, unavailable: "", required: "", preference: "상관없음", memo: "" },
  classes: { name: "", grade: 1, room: "", homeroomTeacher: "" },
  subjects: { name: "", grade: 1, weekly: 3, major: false, consecutive: false, roomId: "" },
  rooms: { name: "", type: "특별실" },
};

function load(): AppData {
  try { return normalizeData(JSON.parse(localStorage.getItem(storeKey) || "")); } catch { return initialData; }
}
const display = (value: unknown) => value === undefined || value === null || value === "" || value === false ? "" : String(value);

export default function App() {
  const [data, setData] = useState(load);
  const [tab, setTab] = useState<Tab>("시간표");
  const [view, setView] = useState<"classId" | "teacherId" | "roomId" | "all">("all");
  const [viewId, setViewId] = useState("c11");
  const [notice, setNotice] = useState("샘플 데이터가 준비되어 있습니다.");
  const excelRef = useRef<HTMLInputElement>(null);
  useEffect(() => localStorage.setItem(storeKey, JSON.stringify(data)), [data]);
  const issues = useMemo(() => conflicts(data), [data]);
  const update = (next: Partial<AppData>) => setData((current) => ({ ...current, ...next }));
  const roomOptions = data.rooms.map((room) => ({ id: room.name, name: room.name }));
  const options = view === "classId" ? data.classes : view === "teacherId" ? data.teachers : view === "roomId" ? roomOptions : [];

  const runGenerator = () => {
    const result = generate(data);
    update({ slots: result.slots });
    const generatedIssues = conflicts({ ...data, slots: result.slots });
    setNotice(result.missed.length
      ? `${result.slots.length}차시 배정, ${result.missed.length}차시 미배정 · 가장 충돌이 적은 추천안을 표시했습니다.`
      : generatedIssues.length
        ? `${result.slots.length}차시를 배정했습니다. 해결이 필요한 조건 ${generatedIssues.length}건이 남아 있습니다.`
        : `${result.slots.length}차시의 완성 추천 시간표를 생성했습니다.`);
  };
  const move = (lessonId: string, day: number, period: number, targetDay: number, targetPeriod: number, targetLessonId?: string) => {
    const index = data.slots.findIndex((slot) => slot.lessonId === lessonId && slot.day === day && slot.period === period);
    if (index < 0) return;
    const targetIndex = targetLessonId ? data.slots.findIndex((slot) => slot.lessonId === targetLessonId && slot.day === targetDay && slot.period === targetPeriod) : -1;
    update({ slots: data.slots.map((slot, slotIndex) => slotIndex === index ? { ...slot, day: targetDay, period: targetPeriod, recommended: false } : slotIndex === targetIndex ? { ...slot, day, period, recommended: false } : slot) });
  };
  const resetTimetable = () => { update({ slots: [] }); setNotice("생성된 시간표를 초기화했습니다."); };
  const confirmTimetable = () => {
    update({ slots: data.slots.map((slot) => ({ ...slot, recommended: false })) });
    setNotice("추천 시간표를 확정했습니다. 이후 직접 변경한 내용은 일반 시간표로 저장됩니다.");
  };
  const loadTestData = () => { setData(normalizeData(structuredClone(collisionTestData))); setNotice("충돌 확인용 테스트 데이터를 불러왔습니다."); };

  return <div className="app">
    <aside>
      <div className="brand"><img src={logo} alt="" /><div><b>수업계</b><small>시간표 생성기</small></div></div>
      <nav>{tabs.map((item) => <button className={tab === item ? "active" : ""} onClick={() => setTab(item)} key={item}>{item}</button>)}</nav>
      <div className="storage"><b>로컬 자동 저장</b><small>변경 사항이 이 컴퓨터에 저장됩니다.</small></div>
    </aside>
    <main>
      <header><div><small>수업계 DESKTOP</small><h1>{tab}</h1></div><div className="actions">
        <button onClick={() => excelRef.current?.click()}>엑셀 일괄 등록</button>
        <button onClick={loadTestData}>테스트 데이터 불러오기</button>
        <input ref={excelRef} hidden type="file" accept=".xlsx,.xls" onChange={async (event) => {
          const file = event.target.files?.[0]; if (!file) return;
          try {
            const imported = await importExcel(file);
            setData(imported);
            setNotice(`엑셀에서 교사 ${imported.teachers.length}명, 담임학급 ${imported.classes.length}개, 수업 ${imported.lessons.length}개를 등록했습니다.`);
          } catch { setNotice("엑셀 파일을 읽지 못했습니다. 홈페이지의 수업계 양식을 사용해 주세요."); }
          event.target.value = "";
        }} />
        <button className="primary" onClick={runGenerator}>시간표 자동 생성</button>
        {data.slots.some((slot) => slot.recommended) && <button className="confirm" onClick={confirmTimetable}>시간표 확정</button>}
        <button onClick={resetTimetable}>초기화</button>
      </div></header>
      <div className="notice">{notice}</div>
      {tab === "시간표" ? <Timetable data={data} issues={issues} options={options} view={view} viewId={viewId} setView={setView} setViewId={setViewId} move={move} update={update} />
        : tab === "수업 배정" ? <Lessons data={data} update={update} />
        : tab === "합반 관리" ? <CombinedLessons data={data} update={update} />
        : tab === "교사" ? <TeacherAndClasses data={data} update={update} />
        : <Manager kind={tab} data={data} update={update} />}
    </main>
  </div>;
}

function Timetable({ data, issues, options, view, viewId, setView, setViewId, move, update }: {
  data: AppData; issues: string[]; options: Entity[]; view: "classId" | "teacherId" | "roomId" | "all"; viewId: string;
  setView: (v: "classId" | "teacherId" | "roomId" | "all") => void; setViewId: (v: string) => void;
  move: (id: string, day: number, period: number, targetDay: number, targetPeriod: number, targetLessonId?: string) => void;
  update: (next: Partial<AppData>) => void;
}) {
  const [gap, setGap] = useState<{ day: number; period: number; classId?: string; teacherId?: string } | null>(null);
  const shown = data.slots.filter((slot) => {
    const lesson = data.lessons.find((item) => item.id === slot.lessonId);
    return view === "classId" ? lesson?.classIds.includes(viewId) : view === "teacherId" ? lesson?.teacherId === viewId : view === "roomId" ? Boolean(lesson && lessonRoomName(data, lesson) === viewId) : true;
  });
  return <><section className="period-settings"><b>요일별 운영 교시</b>{days.map((day, index) => <label key={day}>{day}<select value={data.periodCounts[index]} onChange={(event) => {
    const periodCounts = [...data.periodCounts];
    periodCounts[index] = Number(event.target.value);
    update({ periodCounts, slots: data.slots.filter((slot) => slot.period <= periodCounts[slot.day]) });
  }}>{periods.map((period) => <option value={period} key={period}>{period}교시</option>)}</select></label>)}</section>
  <section className="toolbar">
    <div className="segmented">{(["all", "classId", "teacherId", "roomId"] as const).map((key) => <button key={key} className={view === key ? "active" : ""} onClick={() => { setView(key); const next = key === "classId" ? data.classes : key === "teacherId" ? data.teachers : key === "roomId" ? data.rooms.map((room) => ({ id: room.name, name: room.name })) : []; setViewId(next[0]?.id || ""); }}>{key === "classId" ? "담임학급별" : key === "teacherId" ? "교사별" : key === "roomId" ? "특별실별" : "전체보기"}</button>)}</div>
    {view !== "all" && <select value={viewId} onChange={(event) => setViewId(event.target.value)}>{options.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>}
    <button onClick={() => exportTimetableExcel(data)}>엑셀 다운로드</button>
  </section>
  {view === "all" ? <OverallTimetable data={data} move={move} issues={issues} openGap={(day, period, teacherId) => setGap({ day, period, teacherId })} /> :
  <div className="dashboard">
    <section className="card timetable"><div className="grid head"><b>교시</b>{days.map((day) => <b key={day}>{day}</b>)}</div>
      {timetablePeriods(data).map((period) => <div className="grid" key={period}><b>{period}</b>{days.map((_, day) => {
        const slot = shown.find((item) => item.day === day && item.period === period);
        const lesson = data.lessons.find((item) => item.id === slot?.lessonId);
        const active = periodsForDay(data, day).includes(period);
        return <div className={`cell ${active ? "" : "inactive"} ${active && !lesson ? "open-gap" : ""}`} key={day} onClick={() => {
          if (active && !lesson) setGap({ day, period, classId: view === "classId" ? viewId : undefined, teacherId: view === "teacherId" ? viewId : undefined });
        }} onDragOver={(event) => active && event.preventDefault()} onDrop={(event) => {
          if (!active) return;
          const [id, sourceDay, sourcePeriod] = event.dataTransfer.getData("lesson").split("|");
          move(id, Number(sourceDay), Number(sourcePeriod), day, period, slot?.lessonId);
        }}>
          {lesson && <div className={`lesson ${slot?.recommended ? "recommended-slot" : ""}`} draggable onDragStart={(event) => event.dataTransfer.setData("lesson", `${lesson.id}|${slot!.day}|${slot!.period}`)}>
            <b>{view === "teacherId" ? lesson.classIds.map((id) => data.classes.find((item) => item.id === id)?.name).filter(Boolean).join(" + ") : data.subjects.find((item) => item.id === lesson.subjectId)?.name || ""}{lesson.classIds.length > 1 && " · 합반"}</b>
            <small>{view === "teacherId" ? data.subjects.find((item) => item.id === lesson.subjectId)?.name || "" : data.teachers.find((item) => item.id === lesson.teacherId)?.name || ""}</small>
            <small>{lessonRoomName(data, lesson)}</small>
          </div>}
        </div>;
      })}</div>)}
    </section>
    <aside className="card report"><h3>생성 결과</h3><div className="metric"><b>{data.slots.length}</b><span>배정 차시</span></div><div className="metric danger"><b>{issues.length}</b><span>충돌 건수</span></div><h4>충돌 및 조건</h4>{issues.length ? <ul>{issues.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="success">현재 충돌이 없습니다.</p>}</aside>
  </div>}{gap && <GapEditor data={data} gap={gap} close={() => setGap(null)} update={update} />}</>;
}

function OverallTimetable({ data, move, issues, openGap }: { data: AppData; move: (id: string, day: number, period: number, targetDay: number, targetPeriod: number, targetLessonId?: string) => void; issues: string[]; openGap: (day: number, period: number, teacherId: string) => void }) {
  const [grade, setGrade] = useState(0);
  const teachers = data.teachers.filter((teacher) => !grade || data.lessons.some((lesson) => lesson.teacherId === teacher.id && lesson.classIds.some((id) => data.classes.find((item) => item.id === id)?.grade === grade)));
  const timeCells = days.flatMap((day, dayIndex) => periodsForDay(data, dayIndex).map((period) => ({ day, dayIndex, period })));
  const gridStyle = { gridTemplateColumns: `190px repeat(${timeCells.length}, 85px)` };
  return <div className="overall-dashboard"><section className="card overall-wrap"><div className="overall-title"><p>모든 교사의 수업을 한 화면에서 확인하고, 충돌 수업은 빨간색으로 표시됩니다.</p><select value={grade} onChange={(event) => setGrade(Number(event.target.value))}><option value={0}>전체 학년</option>{grades.map((item) => <option value={item} key={item}>{item}학년 담당 교사</option>)}</select></div>
    <div className="overall-table">
      <div className="overall-row overall-head" style={gridStyle}><b>교사</b>{timeCells.map(({ day, period }) => <b key={`${day}-${period}`}>{day}{period}</b>)}</div>
      {teachers.map((teacher) => <div className="overall-row" style={gridStyle} key={teacher.id}><b>{teacher.name}</b>{timeCells.map(({ dayIndex: day, period }) => {
        const slot = data.slots.find((item) => item.day === day && item.period === period && data.lessons.find((lesson) => lesson.id === item.lessonId)?.teacherId === teacher.id);
        const lesson = data.lessons.find((item) => item.id === slot?.lessonId);
        return <div className={`overall-cell ${lesson ? "" : "open-gap"}`} key={`${day}-${period}`} onClick={() => !lesson && openGap(day, period, teacher.id)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
          const [id, sourceDay, sourcePeriod] = event.dataTransfer.getData("lesson").split("|");
          move(id, Number(sourceDay), Number(sourcePeriod), day, period, slot?.lessonId);
        }}>{lesson && <div className={`overall-lesson ${slot?.recommended ? "recommended-slot" : ""} ${slotHasConflict(data, slot!) ? "conflict" : ""}`} draggable onDragStart={(event) => event.dataTransfer.setData("lesson", `${lesson.id}|${slot!.day}|${slot!.period}`)}>{data.subjects.find((item) => item.id === lesson.subjectId)?.name || ""}<small>{lesson.classIds.map((id) => data.classes.find((item) => item.id === id)?.name).filter(Boolean).join("+")}</small></div>}</div>;
      })}</div>)}
    </div>
  </section><aside className="card report overall-report"><h3>생성 결과</h3><div className="metric"><b>{data.slots.length}</b><span>배정 차시</span></div><div className="metric danger"><b>{issues.length}</b><span>충돌 건수</span></div><h4>충돌 및 조건</h4>{issues.length ? <ul>{issues.map((item) => <li key={item}>{item}</li>)}</ul> : <p className="success">현재 충돌이 없습니다.</p>}</aside></div>;
}

function GapEditor({ data, gap, close, update }: { data: AppData; gap: { day: number; period: number; classId?: string; teacherId?: string }; close: () => void; update: (next: Partial<AppData>) => void }) {
  const initialClass = data.classes.find((item) => item.id === gap.classId) || data.classes.find((item) => !gap.teacherId || data.lessons.some((lesson) => lesson.teacherId === gap.teacherId && lesson.classIds.includes(item.id))) || data.classes[0];
  const [grade, setGrade] = useState(initialClass?.grade || 1);
  const [classId, setClassId] = useState(initialClass?.id || "");
  const classes = data.classes.filter((item) => item.grade === grade && (!gap.teacherId || data.lessons.some((lesson) => lesson.teacherId === gap.teacherId && lesson.classIds.includes(item.id))));
  const candidates = placementCandidates(data, classId, gap.day, gap.period).filter((candidate) => !gap.teacherId || candidate.lesson.teacherId === gap.teacherId);
  const add = (slots: Slot[]) => {
    update({ slots: [...data.slots, ...slots] });
    close();
  };
  return <div className="gap-backdrop" onClick={close}><section className="gap-editor card" onClick={(event) => event.stopPropagation()}>
    <div className="gap-title"><div><small>공강 수업 추가</small><h3>{days[gap.day]}요일 {gap.period}교시</h3></div><button onClick={close}>닫기</button></div>
    <div className="gap-selectors"><label>학년<select value={grade} onChange={(event) => {
      const nextGrade = Number(event.target.value);
      setGrade(nextGrade);
      setClassId(data.classes.find((item) => item.grade === nextGrade)?.id || "");
    }}>{grades.map((item) => <option value={item} key={item}>{item}학년</option>)}</select></label><label>반<select value={classId} onChange={(event) => setClassId(event.target.value)}>{classes.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label></div>
    <p className="recommend-guide">시수 부족과 각종 충돌 가능성을 확인한 뒤 수업을 직접 추가할 수 있습니다. 자동 생성기가 배치한 추천 시간표는 표 안에서 초록색으로 표시됩니다.</p>
    <div className="gap-candidates">{candidates.map((candidate) => <article key={candidate.lesson.id}><div><b>{candidate.subject?.name || candidate.lesson.name}</b><small>{candidate.teacher?.name || ""} · {candidate.shortage > 0 ? `${candidate.shortage}차시 부족` : "주당 시수 충족"}</small>{candidate.notes.length > 0 && <small>{candidate.notes.join(" · ")}</small>}</div><button onClick={() => add(candidate.slotsToAdd.map((slot) => ({ ...slot, recommended: false })))}>추가</button></article>)}</div>
  </section></div>;
}

function Help({ text }: { text: string }) {
  return <span className="help" tabIndex={0}>?<span>{text}</span></span>;
}

function TeacherAndClasses({ data, update }: { data: AppData; update: (next: Partial<AppData>) => void }) {
  const classes = [...data.classes].sort((a, b) => a.grade - b.grade || a.name.localeCompare(b.name));
  return <div className="teacher-class-layout"><Manager kind="교사" data={data} update={update} embedded /><section className="card manager embedded-manager homeroom-overview"><div className="section-title"><div><h2>담임 현황</h2><p>교사 설정에서 지정한 담임학급을 학년별로 확인합니다.</p></div><b>{classes.length}개</b></div><div className="homeroom-grade-tables">{grades.map((grade) => {
    const gradeClasses = classes.filter((schoolClass) => schoolClass.grade === grade);
    if (!gradeClasses.length) return null;
    return <section className="homeroom-grade" key={grade}><h3>{grade}학년</h3><div className="data-grid-wrap"><table className="data-grid"><thead><tr><th>반</th><th>담임교사</th></tr></thead><tbody>{gradeClasses.map((schoolClass) => {
      const homeroomTeacher = data.teachers.find((teacher) => teacher.homeroomClassId === schoolClass.id)?.name;
      return <tr className={homeroomTeacher ? "" : "homeroom-missing"} key={schoolClass.id}><td>{schoolClass.name}</td><td>{homeroomTeacher || "미지정"}</td></tr>;
    })}</tbody></table></div></section>;
  })}</div></section></div>;
}

function Manager({ kind, data, update, embedded = false }: { kind: "교사" | "담임학급" | "과목" | "교실"; data: AppData; update: (next: Partial<AppData>) => void; embedded?: boolean }) {
  const key = kind === "교사" ? "teachers" : kind === "담임학급" ? "classes" : kind === "과목" ? "subjects" : "rooms";
  const items = data[key] as (Teacher | SchoolClass | Subject | Room)[];
  const [form, setForm] = useState<Record<string, string | number | boolean>>(blank[key]);
  const [editingId, setEditingId] = useState("");
  const [search, setSearch] = useState("");
  const [formError, setFormError] = useState("");
  const [cellEdit, setCellEdit] = useState<{ id: string; field: string; value: string | number | boolean } | null>(null);
  const fields = Object.keys(blank[key]).filter((field) => field !== "name");
  const labels: Record<string, string> = { subject: "담당 과목 (쉼표 구분)", homeroomClassId: "담임학급", maxWeekly: "주당 최대", maxDaily: "하루 최대", unavailable: "수업 불가 (월1 / 월)", required: "필수 수업 시간 (예: 화2,목3)", preference: "선호 시간대", memo: "메모", grade: "학년", room: "기본 교실", homeroomTeacher: "담임교사", weekly: "주당 시수", major: "주요 과목", consecutive: "2시간 연속수업", roomId: "필요 특별실", type: "교실 구분" };
  const nameLabel = kind === "과목" ? "과목명" : kind === "담임학급" ? "학급명 (선택)" : "이름";
  const add = (event: React.FormEvent) => {
    event.preventDefault();
    if (key === "teachers") {
      const unavailable = String(form.unavailable || "").split(",").map((item) => item.trim());
      const required = String(form.required || "").split(",").map((item) => item.trim()).filter(Boolean);
      const overlap = required.find((requiredTime) => unavailable.includes(requiredTime) || unavailable.includes(requiredTime[0]));
      if (overlap) {
        setFormError(`${overlap}은 필수 수업 시간과 수업 불가 시간에 동시에 등록할 수 없습니다.`);
        return;
      }
    }
    setFormError("");
    const value = { id: editingId || uid(), ...form } as Record<string, unknown>;
    if (key === "classes" && !String(value.name || "").trim()) value.name = className(Number(value.grade), String(value.room || ""));
    if (key === "teachers") {
      const teacherName = String(value.name || "");
      const previousTeacherName = data.teachers.find((item) => item.id === editingId)?.name || teacherName;
      const homeroomClassId = String(value.homeroomClassId || "");
      const teacherId = String(value.id);
      update({
        teachers: (editingId ? data.teachers.map((item) => item.id === editingId ? value as Teacher : item) : [...data.teachers, value as Teacher]).map((teacher) =>
          teacher.id !== teacherId && homeroomClassId && teacher.homeroomClassId === homeroomClassId ? { ...teacher, homeroomClassId: "" } : teacher
        ),
        classes: data.classes.map((schoolClass) => ({
          ...schoolClass,
          homeroomTeacher: schoolClass.id === homeroomClassId ? teacherName : schoolClass.homeroomTeacher === previousTeacherName ? "" : schoolClass.homeroomTeacher,
        })),
      });
    } else {
      update({ [key]: editingId ? items.map((item) => item.id === editingId ? value : item) : [...items, value] } as Partial<AppData>);
    }
    setForm(blank[key]);
    setEditingId("");
  };
  const fieldControl = (field: string) => {
    if (field === "grade") return <select value={String(form[field])} onChange={(event) => setForm({ ...form, grade: Number(event.target.value) })}>{key === "subjects" && <option value={0}>전체 학년</option>}{grades.map((grade) => <option value={grade} key={grade}>{grade}학년</option>)}</select>;
    if (field === "homeroomClassId") return <select value={String(form[field] || "")} onChange={(event) => setForm({ ...form, homeroomClassId: event.target.value })}><option value="">담임 없음</option>{data.classes.map((schoolClass) => <option value={schoolClass.id} key={schoolClass.id}>{schoolClass.name}</option>)}</select>;
    if (field === "preference") return <select value={String(form[field] || "상관없음")} onChange={(event) => setForm({ ...form, preference: event.target.value })}>{["상관없음", "오전 선호", "오후 선호"].map((item) => <option value={item} key={item}>{item}</option>)}</select>;
    if (field === "roomId") return <select value={String(form[field] || "")} onChange={(event) => setForm({ ...form, roomId: event.target.value })}><option value="">기본 담임학급 교실 사용</option>{data.rooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}</select>;
    if (typeof form[field] === "boolean") return <select value={String(Boolean(form[field]))} onChange={(event) => setForm({ ...form, [field]: event.target.value === "true" })}><option value="false">X</option><option value="true">O</option></select>;
    return <input type={typeof form[field] === "number" ? "number" : "text"} value={String(form[field] ?? "")} onChange={(event) => setForm({ ...form, [field]: typeof form[field] === "number" ? Number(event.target.value) : event.target.value })} />;
  };
  const details = (item: Teacher | SchoolClass | Subject | Room) => {
    if (key === "classes") return (item as SchoolClass).homeroomTeacher;
    if (key === "teachers") {
      const teacher = item as Teacher;
      return [teacher.subject, teacher.maxWeekly, teacher.maxDaily, teacher.preference !== "상관없음" && teacher.preference, teacher.unavailable && `제외:${teacher.unavailable}`, teacher.required && `필수:${teacher.required}`, teacher.memo].filter(Boolean).join(" · ");
    }
    return Object.entries(item).filter(([field]) => field !== "id" && field !== "name").map(([field, value]) => field === "roomId" ? data.rooms.find((room) => room.id === value)?.name : display(value)).filter(Boolean).join(" · ");
  };
  const tableFields = ["name", ...fields];
  const tableValue = (item: Teacher | SchoolClass | Subject | Room, field: string) => {
    const value = (item as unknown as Record<string, unknown>)[field];
    if (field === "grade" && Number(value) === 0) return "전체 학년";
    if (field === "homeroomClassId") return data.classes.find((schoolClass) => schoolClass.id === value)?.name || "";
    if (field === "roomId") return data.rooms.find((room) => room.id === value)?.name || "기본 교실";
    if (typeof value === "boolean") return value ? "O" : "X";
    return display(value);
  };
  const saveCell = (item: Teacher | SchoolClass | Subject | Room, field: string, raw: string | boolean) => {
    const original = (item as unknown as Record<string, unknown>)[field];
    const value = typeof original === "number" ? Number(raw) : typeof original === "boolean" ? Boolean(raw) : raw;
    const next = { ...item, [field]: value } as Teacher | SchoolClass | Subject | Room;
    if (key === "classes" && field !== "name" && !next.name.trim()) next.name = className(Number((next as SchoolClass).grade), String((next as SchoolClass).room));
    if (key === "teachers") {
      const teacher = next as Teacher;
      const previousTeacherName = (item as Teacher).name;
      update({
        teachers: data.teachers.map((entry) => entry.id === teacher.id ? teacher : teacher.homeroomClassId && entry.homeroomClassId === teacher.homeroomClassId ? { ...entry, homeroomClassId: "" } : entry),
        classes: data.classes.map((schoolClass) => ({
          ...schoolClass,
          homeroomTeacher: schoolClass.id === teacher.homeroomClassId ? teacher.name : schoolClass.homeroomTeacher === previousTeacherName ? "" : schoolClass.homeroomTeacher,
        })),
      });
    } else update({ [key]: items.map((entry) => entry.id === item.id ? next : entry) } as Partial<AppData>);
    setCellEdit(null);
  };
  const inlineCell = (item: Teacher | SchoolClass | Subject | Room, field: string) => {
    const editing = cellEdit?.id === item.id && cellEdit.field === field;
    const value = (item as unknown as Record<string, unknown>)[field];
    if (!editing) return <span>{tableValue(item, field)}</span>;
    if (typeof value === "boolean") return <select autoFocus value={String(cellEdit.value)} onBlur={() => setCellEdit(null)} onChange={(event) => saveCell(item, field, event.target.value === "true")}><option value="true">O</option><option value="false">X</option></select>;
    if (field === "grade") return <select autoFocus value={String(cellEdit.value)} onBlur={() => setCellEdit(null)} onChange={(event) => saveCell(item, field, event.target.value)}>{key === "subjects" && <option value={0}>전체 학년</option>}{grades.map((grade) => <option value={grade} key={grade}>{grade}학년</option>)}</select>;
    if (field === "homeroomClassId") return <select autoFocus value={String(cellEdit.value)} onBlur={() => setCellEdit(null)} onChange={(event) => saveCell(item, field, event.target.value)}><option value="">담임 없음</option>{data.classes.map((schoolClass) => <option value={schoolClass.id} key={schoolClass.id}>{schoolClass.name}</option>)}</select>;
    if (field === "preference") return <select autoFocus value={String(cellEdit.value)} onBlur={() => setCellEdit(null)} onChange={(event) => saveCell(item, field, event.target.value)}>{["상관없음", "오전 선호", "오후 선호"].map((option) => <option value={option} key={option}>{option}</option>)}</select>;
    if (field === "roomId") return <select autoFocus value={String(cellEdit.value)} onBlur={() => setCellEdit(null)} onChange={(event) => saveCell(item, field, event.target.value)}><option value="">기본 교실</option>{data.rooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}</select>;
    return <input autoFocus type={typeof value === "number" ? "number" : "text"} value={String(cellEdit.value ?? "")} onChange={(event) => setCellEdit({ ...cellEdit, value: event.target.value })} onBlur={() => saveCell(item, field, String(cellEdit.value))} onKeyDown={(event) => { if (event.key === "Enter") saveCell(item, field, String(cellEdit.value)); if (event.key === "Escape") setCellEdit(null); }} />;
  };
  const shownItems = items.filter((item) => `${item.name} ${details(item)}`.toLowerCase().includes(search.toLowerCase()));
  return <section className={`card manager ${embedded ? "embedded-manager" : ""}`} onMouseDown={(event) => { if (cellEdit && !(event.target as HTMLElement).closest("input,select")) setCellEdit(null); }}><div className="section-title"><div><h2>{kind} 관리</h2><p>{kind === "담임학급" ? "학년, 기본 교실, 담임교사를 묶어 관리합니다." : kind === "교실" ? "과학실, 음악실처럼 기본 학급 교실이 아닌 특별실만 등록하세요." : "필요한 정보를 입력하고 목록을 관리하세요."}</p></div><b>{items.length}개</b></div>
    <form onSubmit={add}>
      <label>{nameLabel}<input required={kind !== "담임학급"} value={String(form.name ?? "")} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
      {fields.map((field) => <label key={field}>{labels[field]}{fieldControl(field)}</label>)}
      <button className="primary">{editingId ? "수정 저장" : "추가"}</button>{editingId && <button type="button" onClick={() => { setEditingId(""); setForm(blank[key]); }}>취소</button>}
    </form>
    {formError && <p className="form-error">{formError}</p>}
    <div className="searchbar"><input placeholder={`${kind} 검색`} value={search} onChange={(event) => setSearch(event.target.value)} /><button onClick={() => setSearch(search.trim())}>검색</button></div>
    <div className="data-grid-wrap"><table className="data-grid editable-grid"><thead><tr>{tableFields.map((field) => <th key={field}>{field === "name" ? nameLabel.replace(" (선택)", "") : labels[field]}</th>)}<th>관리</th></tr></thead><tbody>{shownItems.map((item) => <tr key={item.id}>{tableFields.map((field) => <td key={field} onDoubleClick={() => setCellEdit({ id: item.id, field, value: (item as unknown as Record<string, string | number | boolean>)[field] ?? "" })}>{inlineCell(item, field)}</td>)}<td><button onClick={() => update({ [key]: items.filter((entry) => entry.id !== item.id) } as Partial<AppData>)}>삭제</button></td></tr>)}</tbody></table></div>
  </section>;
}

function Lessons({ data, update }: { data: AppData; update: (next: Partial<AppData>) => void }) {
  const [form, setForm] = useState({ primaryClassId: data.classes[0]?.id || "", subjectId: data.subjects[0]?.id || "", teacherId: data.teachers[0]?.id || "", roomId: "", weekly: 3, fixed: "" });
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState(0);
  const [editingId, setEditingId] = useState("");
  const [cellEdit, setCellEdit] = useState<{ id: string; field: string } | null>(null);
  const select = (label: string, key: "subjectId" | "teacherId", items: Entity[]) => <label>{label}<select value={form[key]} onChange={(event) => setForm({ ...form, [key]: event.target.value })}>{items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>;
  const selectedGrade = data.classes.find((item) => item.id === form.primaryClassId)?.grade;
  const subjectOptions = data.subjects.filter((subject) => !subject.grade || subject.grade === selectedGrade);
  const matchesSubject = (subjectId: string, teacherId: string) => {
    const subject = data.subjects.find((item) => item.id === subjectId)?.name.trim();
    const teacherSubjects = (data.teachers.find((item) => item.id === teacherId)?.subject || "").split(",").map((item) => item.trim()).filter(Boolean);
    return !subject || !teacherSubjects.length || teacherSubjects.includes(subject);
  };
  const add = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.primaryClassId) return;
    if (!matchesSubject(form.subjectId, form.teacherId)) {
      window.alert(`선택한 과목과 교사의 담당 과목이 다릅니다.\n과목: ${data.subjects.find((item) => item.id === form.subjectId)?.name || ""}\n교사 담당 과목: ${data.teachers.find((item) => item.id === form.teacherId)?.subject || ""}`);
      return;
    }
    const classIds = [form.primaryClassId];
    const classNames = classIds.map((id) => data.classes.find((item) => item.id === id)?.name || "").join("+");
    const subject = data.subjects.find((item) => item.id === form.subjectId)?.name || "";
    const value = { id: editingId || uid(), name: `${classNames} ${subject}`, classIds, subjectId: form.subjectId, teacherId: form.teacherId, roomId: form.roomId, weekly: form.weekly, fixed: form.fixed };
    update({ lessons: editingId ? data.lessons.map((lesson) => lesson.id === editingId ? value : lesson) : [...data.lessons, value] });
    setEditingId("");
  };
  const shownLessons = data.lessons.filter((lesson) => {
    const grade = data.classes.find((item) => item.id === lesson.classIds[0])?.grade;
    return (!gradeFilter || grade === gradeFilter) && `${lesson.name} ${data.teachers.find((item) => item.id === lesson.teacherId)?.name || ""}`.toLowerCase().includes(search.toLowerCase());
  }).sort((a, b) => {
    const aClass = data.classes.find((item) => item.id === a.classIds[0]);
    const bClass = data.classes.find((item) => item.id === b.classIds[0]);
    return (aClass?.grade || 0) - (bClass?.grade || 0) || (aClass?.name || "").localeCompare(bClass?.name || "") || a.name.localeCompare(b.name);
  });
  const saveLessonCell = (lesson: Lesson, field: "primaryClassId" | "subjectId" | "teacherId" | "roomId" | "weekly" | "fixed", raw: string) => {
    const subjectId = field === "subjectId" ? raw : lesson.subjectId;
    const teacherId = field === "teacherId" ? raw : lesson.teacherId;
    const classIds = field === "primaryClassId" ? [raw] : lesson.classIds;
    const grade = data.classes.find((item) => item.id === classIds[0])?.grade;
    const subjectGrade = data.subjects.find((item) => item.id === subjectId)?.grade;
    if (subjectGrade && grade !== subjectGrade) {
      window.alert(`선택한 학급은 ${grade}학년이지만 과목은 ${subjectGrade}학년 과목입니다.`);
      setCellEdit(null);
      return;
    }
    if (!matchesSubject(subjectId, teacherId)) {
      window.alert("선택한 과목과 교사의 담당 과목이 다릅니다.");
      setCellEdit(null);
      return;
    }
    const subject = data.subjects.find((item) => item.id === subjectId)?.name || "";
    const classNames = classIds.map((id) => data.classes.find((item) => item.id === id)?.name).filter(Boolean).join("+");
    const next: Lesson = { ...lesson, classIds, subjectId, teacherId, roomId: field === "roomId" ? raw : lesson.roomId, weekly: field === "weekly" ? Number(raw) : lesson.weekly, fixed: field === "fixed" ? raw : lesson.fixed, name: `${classNames} ${subject}` };
    update({ lessons: data.lessons.map((item) => item.id === lesson.id ? next : item), slots: [] });
    setCellEdit(null);
  };
  const lessonCell = (lesson: Lesson, field: "primaryClassId" | "subjectId" | "teacherId" | "roomId" | "weekly" | "fixed") => {
    const editing = cellEdit?.id === lesson.id && cellEdit.field === field;
    if (!editing) {
      if (field === "primaryClassId") return lesson.classIds.map((id) => data.classes.find((item) => item.id === id)?.name).filter(Boolean).join(" + ");
      if (field === "subjectId") return data.subjects.find((item) => item.id === lesson.subjectId)?.name || "";
      if (field === "teacherId") return data.teachers.find((item) => item.id === lesson.teacherId)?.name || "";
      if (field === "roomId") return lesson.roomId ? data.rooms.find((item) => item.id === lesson.roomId)?.name || "" : "";
      return String(lesson[field]);
    }
    const lessonGrade = data.classes.find((item) => item.id === lesson.classIds[0])?.grade;
    if (field === "primaryClassId") return <select autoFocus value={lesson.classIds[0] || ""} onBlur={() => setCellEdit(null)} onChange={(event) => saveLessonCell(lesson, field, event.target.value)}>{data.classes.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>;
    if (field === "subjectId") return <select autoFocus value={lesson.subjectId} onBlur={() => setCellEdit(null)} onChange={(event) => saveLessonCell(lesson, field, event.target.value)}>{data.subjects.filter((item) => !item.grade || item.grade === lessonGrade).map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>;
    if (field === "teacherId") return <select autoFocus value={lesson.teacherId} onBlur={() => setCellEdit(null)} onChange={(event) => saveLessonCell(lesson, field, event.target.value)}>{data.teachers.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>;
    if (field === "roomId") return <select autoFocus value={lesson.roomId} onBlur={() => setCellEdit(null)} onChange={(event) => saveLessonCell(lesson, field, event.target.value)}><option value="">기본 교실</option>{data.rooms.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select>;
    return <input autoFocus type={field === "weekly" ? "number" : "text"} defaultValue={String(lesson[field])} onBlur={(event) => saveLessonCell(lesson, field, event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") saveLessonCell(lesson, field, event.currentTarget.value); if (event.key === "Escape") setCellEdit(null); }} />;
  };
  return <section className="card manager" onMouseDown={(event) => { if (cellEdit && !(event.target as HTMLElement).closest("input,select")) setCellEdit(null); }}><div className="section-title"><div><h2>수업 배정 관리</h2><p>대부분은 기본 교실을 사용하고, 실험 차시처럼 특별실을 쓰는 수업 배정에만 과학실 등을 선택하세요. 같은 특별실은 같은 시간에 중복 배정되지 않습니다.</p></div><b>{data.lessons.length}개</b></div>
    <form onSubmit={add}>
      <label><span>기본 담임학급 <Help text="이 수업을 기본적으로 듣는 학급입니다. 일반적인 단독 수업은 여기에서 학급 하나만 선택하면 됩니다. 교실을 따로 고르지 않으면 이 학급의 기본 교실을 사용합니다." /></span><select required value={form.primaryClassId} onChange={(event) => { const primaryClassId = event.target.value; const grade = data.classes.find((item) => item.id === primaryClassId)?.grade; const subjectId = data.subjects.find((item) => !item.grade || item.grade === grade)?.id || ""; setForm({ ...form, primaryClassId, subjectId }); }}><option value="">학급 선택</option>{data.classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {select("과목", "subjectId", subjectOptions)}{select("교사", "teacherId", data.teachers)}
      <label><span>수업 교실 <Help text="일반 수업은 기본 담임학급 교실로 두세요. 과학실 실험처럼 이 수업 배정 전체가 특별실에서 진행될 때만 특별실을 선택합니다. 일부 차시만 특별실을 쓰려면 그 차시는 별도 수업 배정으로 등록하세요." /></span><select value={form.roomId} onChange={(event) => setForm({ ...form, roomId: event.target.value })}><option value="">기본 담임학급 교실</option>{data.rooms.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label>주당 시수<input type="number" value={form.weekly} onChange={(event) => setForm({ ...form, weekly: Number(event.target.value) })} /></label>
      <label>고정 시간<input placeholder="예: 월1" value={form.fixed} onChange={(event) => setForm({ ...form, fixed: event.target.value })} /></label><button className="primary">{editingId ? "수정 저장" : "추가"}</button>{editingId && <button type="button" onClick={() => setEditingId("")}>취소</button>}
    </form>
    <div className="searchbar"><input placeholder="수업 배정 검색" value={search} onChange={(event) => setSearch(event.target.value)} /><button onClick={() => setSearch(search.trim())}>검색</button><GradeFilter value={gradeFilter} onChange={setGradeFilter} /></div>
    <div className="data-grid-wrap"><table className="data-grid editable-grid lesson-assignment-grid"><thead><tr><th>학급</th><th>과목</th><th>교사</th><th>특별실</th><th>주당 시수</th><th>고정 시간</th><th>관리</th></tr></thead><tbody>{shownLessons.map((lesson: Lesson, index) => {
      const grade = data.classes.find((item) => item.id === lesson.classIds[0])?.grade;
      const previousGrade = index > 0 ? data.classes.find((item) => item.id === shownLessons[index - 1].classIds[0])?.grade : grade;
      return <tr className={index > 0 && grade !== previousGrade ? "grade-start" : ""} key={lesson.id}>{(["primaryClassId", "subjectId", "teacherId", "roomId", "weekly", "fixed"] as const).map((field) => <td key={field} onDoubleClick={() => lesson.classIds.length === 1 && setCellEdit({ id: lesson.id, field })}>{lessonCell(lesson, field)}</td>)}<td>{lesson.classIds.length > 1 && <small>합반 관리에서 해제 · </small>}<button onClick={() => update({ lessons: data.lessons.filter((item) => item.id !== lesson.id), slots: data.slots.filter((item) => item.lessonId !== lesson.id) })}>삭제</button></td></tr>;
    })}</tbody></table></div>
  </section>;
}

function CombinedLessons({ data, update }: { data: AppData; update: (next: Partial<AppData>) => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState(0);
  const [error, setError] = useState("");
  const lessonGrade = (lesson: Lesson) => Math.min(...lesson.classIds.map((id) => data.classes.find((item) => item.id === id)?.grade || 99));
  const matchesGrade = (lesson: Lesson) => !gradeFilter || lesson.classIds.some((id) => data.classes.find((item) => item.id === id)?.grade === gradeFilter);
  const individual = data.lessons.filter((lesson) => lesson.classIds.length === 1 && matchesGrade(lesson) && `${lesson.name} ${data.teachers.find((item) => item.id === lesson.teacherId)?.name || ""}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => lessonGrade(a) - lessonGrade(b) || a.name.localeCompare(b.name));
  const combined = data.lessons.filter((lesson) => lesson.classIds.length > 1 && matchesGrade(lesson)).sort((a, b) => lessonGrade(a) - lessonGrade(b) || a.name.localeCompare(b.name));
  const combine = () => {
    const lessons = data.lessons.filter((lesson) => selected.includes(lesson.id));
    if (lessons.length < 2) {
      setError("같이 수업할 수업 배정을 두 개 이상 체크해 주세요.");
      return;
    }
    const first = lessons[0];
    const compatible = lessons.every((lesson) => lesson.subjectId === first.subjectId && lesson.teacherId === first.teacherId && lesson.weekly === first.weekly && lesson.roomId === first.roomId && lesson.fixed === first.fixed);
    if (!compatible) {
      setError("과목, 교사, 주당 시수, 교실, 고정 시간이 같은 수업끼리만 합반할 수 있습니다.");
      return;
    }
    const classIds = [...new Set(lessons.flatMap((lesson) => lesson.classIds))];
    const classNames = classIds.map((id) => data.classes.find((item) => item.id === id)?.name).filter(Boolean).join("+");
    const subject = data.subjects.find((item) => item.id === first.subjectId)?.name || "";
    const merged: Lesson = { ...first, id: uid(), classIds, name: `${classNames} ${subject}` };
    update({ lessons: [...data.lessons.filter((lesson) => !selected.includes(lesson.id)), merged], slots: [] });
    setSelected([]);
    setError("");
  };
  const split = (lesson: Lesson) => {
    const subject = data.subjects.find((item) => item.id === lesson.subjectId)?.name || "";
    const splitLessons = lesson.classIds.map((classId) => {
      const schoolClass = data.classes.find((item) => item.id === classId);
      return { ...lesson, id: uid(), classIds: [classId], name: `${schoolClass?.name || ""} ${subject}` };
    });
    update({ lessons: [...data.lessons.filter((item) => item.id !== lesson.id), ...splitLessons], slots: [] });
  };
  return <section className="card manager"><div className="section-title"><div><h2>합반 관리</h2><p>같이 수업할 개별 수업들을 체크한 뒤 합반 수업 버튼을 누르세요. 합반 변경 시 기존 시간표는 초기화됩니다.</p></div><b>{combined.length}개 그룹</b></div>
    <div className="searchbar"><input placeholder="학급, 과목, 교사 검색" value={search} onChange={(event) => setSearch(event.target.value)} /><button onClick={() => setSearch(search.trim())}>검색</button><GradeFilter value={gradeFilter} onChange={(grade) => { setGradeFilter(grade); setSelected([]); }} /><button className="primary" onClick={combine}>선택한 수업 합반</button></div>
    {error && <p className="form-error">{error}</p>}
    <div className="combined-layout"><section><h3 className="subheading">합반할 개별 수업</h3><div className="data-grid-wrap combined-grid"><table className="data-grid"><thead><tr><th>선택</th><th>학급</th><th>과목</th><th>교사</th><th>주당 시수</th><th>특별실</th></tr></thead><tbody>{individual.map((lesson, index) => <tr className={index > 0 && lessonGrade(lesson) !== lessonGrade(individual[index - 1]) ? "grade-start" : ""} key={lesson.id}><td><input type="checkbox" checked={selected.includes(lesson.id)} onChange={(event) => setSelected(event.target.checked ? [...selected, lesson.id] : selected.filter((id) => id !== lesson.id))} /></td><td>{data.classes.find((item) => item.id === lesson.classIds[0])?.name || ""}</td><td>{data.subjects.find((item) => item.id === lesson.subjectId)?.name || ""}</td><td>{data.teachers.find((item) => item.id === lesson.teacherId)?.name || ""}</td><td>{lesson.weekly}</td><td>{lesson.roomId ? data.rooms.find((item) => item.id === lesson.roomId)?.name || "" : ""}</td></tr>)}</tbody></table></div></section>
    <section><h3 className="subheading">현재 합반 그룹</h3><div className="data-grid-wrap combined-list"><table className="data-grid"><thead><tr><th>합반 학급</th><th>과목</th><th>교사</th><th>주당 시수</th><th>관리</th></tr></thead><tbody>{combined.map((lesson, index) => <tr className={index > 0 && lessonGrade(lesson) !== lessonGrade(combined[index - 1]) ? "grade-start" : ""} key={lesson.id}><td>{lesson.classIds.map((id) => data.classes.find((item) => item.id === id)?.name).filter(Boolean).join(" + ")}</td><td>{data.subjects.find((item) => item.id === lesson.subjectId)?.name || ""}</td><td>{data.teachers.find((item) => item.id === lesson.teacherId)?.name || ""}</td><td>{lesson.weekly}</td><td><button onClick={() => split(lesson)}>합반 해제</button></td></tr>)}</tbody></table></div></section></div>
  </section>;
}

function GradeFilter({ value, onChange }: { value: number; onChange: (grade: number) => void }) {
  return <fieldset className="grade-filter" aria-label="학년 선택">{[0, ...grades].map((grade) => <label key={grade}><input type="radio" name="grade-filter" checked={value === grade} onChange={() => onChange(grade)} />{grade ? `${grade}학년` : "전체학년"}</label>)}</fieldset>;
}
