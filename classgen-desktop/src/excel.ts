import * as XLSX from "xlsx-js-style";
import { className, days, lessonRoomName, normalizeData, timetablePeriods, uid } from "./data";
import type { AppData } from "./types";

const text = (value: unknown) => String(value ?? "").trim();
const number = (value: unknown, fallback: number) => Number(value) || fallback;
const rows = (book: XLSX.WorkBook, sheet: string) =>
  XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[sheet] || XLSX.utils.aoa_to_sheet([]), { defval: "" });

export async function importExcel(file: File): Promise<AppData> {
  const book = XLSX.read(await file.arrayBuffer());
  const teacherRows = rows(book, "교사");
  const classRows = rows(book, "담임학급");
  const subjectRows = rows(book, "과목");
  const roomRows = rows(book, "교실");
  const lessonRows = rows(book, "수업배정");

  const teachers = teacherRows.filter((row) => text(row["교사명"])).map((row) => ({
    id: uid(), name: text(row["교사명"]), subject: text(row["담당과목"]), maxWeekly: number(row["주당최대"], 20),
    maxDaily: number(row["하루최대"], 5), unavailable: text(row["수업불가시간"]), required: text(row["필수수업시간"]),
    preference: ["오전 선호", "오후 선호"].includes(text(row["선호시간대"])) ? text(row["선호시간대"]) : "상관없음", homeroomClassId: "", memo: text(row["메모"]),
  }));
  const rooms = roomRows.filter((row) => text(row["교실명"])).map((row) => ({ id: uid(), name: text(row["교실명"]), type: text(row["교실유형"]) }));
  const classes = classRows.filter((row) => text(row["기본교실"]) || text(row["학급명"])).map((row) => {
    const grade = number(row["학년"], 1);
    const room = text(row["기본교실"]);
    const homeroomTeacher = text(row["담임교사"]);
    return { id: uid(), grade, room, homeroomTeacher, name: text(row["학급명"]) || className(grade, room) };
  });
  const subjects = subjectRows.filter((row) => text(row["과목명"])).map((row) => ({
    id: uid(), name: text(row["과목명"]), grade: number(row["학년"], 0), weekly: number(row["기본주당시수"], 3),
    major: ["Y", "예", "TRUE", "1"].includes(text(row["주요과목"]).toUpperCase()),
    consecutive: ["Y", "예", "TRUE", "1"].includes(text(row["2시간연속수업"]).toUpperCase()),
    roomId: rooms.find((room) => room.name === text(row["필요교실"]))?.id || "",
  }));
  const lessons = lessonRows.filter((row) => text(row["학급명"]) && text(row["과목명"])).map((row) => {
    const classNames = text(row["학급명"]).split(",").map((item) => item.trim());
    const lessonClasses = classes.filter((item) => classNames.includes(item.name));
    const grade = lessonClasses[0]?.grade;
    const subject = subjects.find((item) => item.name === text(row["과목명"]) && (!item.grade || item.grade === grade));
    return {
      id: uid(), name: `${classNames.join("+")} ${subject?.name || text(row["과목명"])}`,
      classIds: lessonClasses.map((item) => item.id),
      subjectId: subject?.id || "", teacherId: teachers.find((item) => item.name === text(row["교사명"]))?.id || "",
      roomId: rooms.find((item) => item.name === text(row["교실명"]))?.id || subject?.roomId || "",
      weekly: number(row["주당시수"], subject?.weekly || 3), fixed: text(row["고정시간"]),
    };
  }).filter((lesson) => lesson.classIds.length && lesson.subjectId && lesson.teacherId);
  return normalizeData({ teachers, classes, subjects, rooms, lessons, slots: [] });
}

const safeSheetName = (name: string, used: Set<string>) => {
  const base = name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "시간표";
  let result = base;
  let number = 2;
  while (used.has(result)) result = `${base.slice(0, 27)} ${number++}`;
  used.add(result);
  return result;
};

const roomSheet = (data: AppData, slots: AppData["slots"]) => {
  const matrix: (string | number)[][] = [["교시", ...days]];
  timetablePeriods(data).forEach((period) => {
    matrix.push([period, ...days.map((_, day) => {
      const lesson = data.lessons.find((item) => item.id === slots.find((slot) => slot.day === day && slot.period === period)?.lessonId);
      return lesson ? data.subjects.find((item) => item.id === lesson.subjectId)?.name || "" : "";
    })]);
    matrix.push(["", ...days.map((_, day) => {
      const lesson = data.lessons.find((item) => item.id === slots.find((slot) => slot.day === day && slot.period === period)?.lessonId);
      return lesson ? data.teachers.find((item) => item.id === lesson.teacherId)?.name || "" : "";
    })]);
  });
  const sheet = XLSX.utils.aoa_to_sheet(matrix);
  sheet["!cols"] = [{ wch: 8 }, ...days.map(() => ({ wch: 18 }))];
  sheet["!merges"] = timetablePeriods(data).map((_, index) => ({ s: { r: index * 2 + 1, c: 0 }, e: { r: index * 2 + 2, c: 0 } }));
  const range = XLSX.utils.decode_range(sheet["!ref"] || "A1:F15");
  for (let row = range.s.r; row <= range.e.r; row++) for (let col = range.s.c; col <= range.e.c; col++) {
    const address = XLSX.utils.encode_cell({ r: row, c: col });
    if (!sheet[address]) sheet[address] = { t: "s", v: "" };
    const isSubjectRow = row > 0 && row % 2 === 1;
    const isTeacherRow = row > 0 && row % 2 === 0;
    const border: Record<string, unknown> = {
      left: { style: "thin", color: { rgb: "666666" } },
      right: { style: "thin", color: { rgb: "666666" } },
    };
    if (row === 0 || isSubjectRow) border.top = { style: "medium", color: { rgb: "666666" } };
    if (row === 0 || isTeacherRow) border.bottom = { style: "medium", color: { rgb: "666666" } };
    sheet[address].s = {
      alignment: { horizontal: "center", vertical: "center" },
      font: { bold: isSubjectRow },
      border,
    };
  }
  return sheet;
};

export function exportTimetableExcel(data: AppData) {
  const book = XLSX.utils.book_new();
  const used = new Set<string>();
  const all = data.slots.map((slot) => {
    const lesson = data.lessons.find((item) => item.id === slot.lessonId)!;
    const classes = lesson.classIds.map((id) => data.classes.find((item) => item.id === id)).filter(Boolean);
    return {
      "학년": Math.min(...classes.map((item) => item!.grade)),
      "교사명": data.teachers.find((item) => item.id === lesson.teacherId)?.name || "",
      "교실": lessonRoomName(data, lesson),
      "요일": days[slot.day], "교시": slot.period,
      "담임학급": classes.map((item) => item!.name).join("+"),
      "과목": data.subjects.find((item) => item.id === lesson.subjectId)?.name || "",
    };
  }).sort((a, b) => a["학년"] - b["학년"] || a["교사명"].localeCompare(b["교사명"]) || days.indexOf(a["요일"]) - days.indexOf(b["요일"]) || a["교시"] - b["교시"]);
  const allSheet = XLSX.utils.json_to_sheet(all);
  allSheet["!autofilter"] = { ref: `A1:G${Math.max(all.length + 1, 1)}` };
  allSheet["!cols"] = [{ wch: 8 }, { wch: 14 }, { wch: 18 }, { wch: 8 }, { wch: 8 }, { wch: 24 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(book, allSheet, safeSheetName("전체 수업배정", used));
  const roomNames = data.rooms.map((room) => room.name).filter(Boolean);
  roomNames.forEach((room) => XLSX.utils.book_append_sheet(book, roomSheet(data, data.slots.filter((slot) => {
    const lesson = data.lessons.find((item) => item.id === slot.lessonId);
    return lesson && lessonRoomName(data, lesson) === room;
  })), safeSheetName(`교실_${room}`, used)));
  XLSX.writeFile(book, "수업계-시간표.xlsx");
}
