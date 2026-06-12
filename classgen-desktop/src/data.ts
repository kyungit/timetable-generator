import type { AppData, Lesson } from "./types";

export const days = ["월", "화", "수", "목", "금"];
export const periods = [1, 2, 3, 4, 5, 6, 7];
export const defaultPeriodCounts = [6, 6, 5, 6, 6];
export const periodsForDay = (data: Pick<AppData, "periodCounts">, day: number) =>
  periods.slice(0, data.periodCounts[day] ?? defaultPeriodCounts[day]);
export const timetablePeriods = (data: Pick<AppData, "periodCounts">) =>
  periods.slice(0, Math.max(...data.periodCounts, 1));
export const grades = [1, 2, 3];
export const uid = () => crypto.randomUUID();
export const className = (grade: number, room: string) => {
  const paired = room.match(/\d+\s*-\s*(\d+)/);
  const named = room.match(/(\d+)\s*반/);
  const classNumber = paired?.[1] || named?.[1];
  return `${grade}학년 ${classNumber ? `${classNumber}반` : room}`.trim();
};

const testTeachers = [
  ["t1", "김국어", "국어", "금6", "화2"],
  ["t2", "박수학", "수학", "월1", "목2"],
  ["t3", "이영어", "영어", "수3", ""],
  ["t4", "최사회", "사회", "화6", ""],
  ["t5", "정과학", "과학", "목1", "금3"],
  ["t6", "한체육", "체육", "월6", ""],
  ["t7", "윤음악", "음악", "금5", ""],
  ["t8", "오미술", "미술", "화1", ""],
  ["t9", "강기술", "기술가정", "수5", ""],
  ["t10", "서도덕", "도덕", "", ""],
  ["t11", "임진로", "진로", "", ""],
  ["t12", "김국어2", "국어", "", ""],
  ["t13", "박수학2", "수학", "", ""],
  ["t14", "최사회2", "사회", "", ""],
  ["t15", "정과학2", "과학", "", ""],
].map(([id, name, subject, unavailable, required], index) => ({
  id, name, subject, homeroomClassId: index < 6 ? `c${Math.floor(index / 2) + 1}${index % 2 + 1}` : "", maxWeekly: 30, maxDaily: 6, unavailable, required, preference: index % 3 === 0 ? "오전 선호" : index % 3 === 1 ? "오후 선호" : "상관없음", memo: `${subject} 담당`,
}));

const testClasses = [1, 2, 3].flatMap((grade) => [1, 2].map((room) => ({
  id: `c${grade}${room}`,
  name: `${grade}학년 ${room}반`,
  grade,
  room: `${grade}-${room} 교실`,
  homeroomTeacher: testTeachers[(grade - 1) * 2 + room - 1].name,
})));

const testSubjects = [
  ["s1", "국어", 4, true, false, ""],
  ["s2", "수학", 4, true, false, ""],
  ["s3", "영어", 3, true, false, ""],
  ["s4", "사회", 3, true, false, ""],
  ["s5", "과학", 3, true, false, "r1"],
  ["s6", "체육", 3, false, false, "r5"],
  ["s7", "음악", 2, false, true, "r2"],
  ["s8", "미술", 2, false, true, "r3"],
  ["s9", "기술가정", 2, false, true, "r4"],
  ["s10", "도덕", 2, false, false, ""],
  ["s11", "진로", 1, false, false, ""],
].map(([id, name, weekly, major, consecutive, roomId]) => ({
  id: String(id), name: String(name), grade: 0, weekly: Number(weekly), major: Boolean(major), consecutive: Boolean(consecutive), roomId: String(roomId),
}));

const testLessons = testClasses.flatMap((schoolClass) => testSubjects.map((subject, index) => ({
  id: `l-${schoolClass.id}-${subject.id}`,
  name: `${schoolClass.name} ${subject.name}`,
  classIds: [schoolClass.id],
  subjectId: subject.id,
  teacherId: schoolClass.grade === 3 && subject.id === "s1" ? "t12"
    : schoolClass.grade === 3 && subject.id === "s2" ? "t13"
      : schoolClass.grade === 3 && subject.id === "s4" ? "t14"
        : schoolClass.grade === 3 && subject.id === "s5" ? "t15"
          : testTeachers[index].id,
  roomId: subject.roomId,
  weekly: subject.weekly,
  fixed: "",
})));

export const initialData: AppData = {
  periodCounts: defaultPeriodCounts,
  teachers: testTeachers,
  classes: testClasses,
  subjects: testSubjects,
  rooms: [
    { id: "r1", name: "과학실", type: "특별실" },
    { id: "r2", name: "음악실", type: "특별실" },
    { id: "r3", name: "미술실", type: "특별실" },
    { id: "r4", name: "기술가정실", type: "특별실" },
    { id: "r5", name: "체육관", type: "특별실" },
  ],
  lessons: testLessons,
  slots: [],
};

export const collisionTestData: AppData = {
  ...initialData,
  slots: [
    { lessonId: "l-c11-s1", day: 0, period: 1 },
    { lessonId: "l-c11-s2", day: 0, period: 1 },
    { lessonId: "l-c12-s1", day: 0, period: 1 },
    { lessonId: "l-c12-s1", day: 0, period: 2 },
    { lessonId: "l-c21-s1", day: 0, period: 3 },
    { lessonId: "l-c11-s1", day: 0, period: 4 },
    { lessonId: "l-c12-s1", day: 0, period: 5 },
    { lessonId: "l-c11-s5", day: 1, period: 2 },
    { lessonId: "l-c12-s5", day: 1, period: 2 },
    { lessonId: "l-c11-s8", day: 2, period: 1 },
  ],
};

export function normalizeData(raw: Partial<AppData>): AppData {
  const classes = (raw.classes || initialData.classes).map((item) => ({ ...item, name: item.name.includes(" : ") ? item.name.split(" : ")[0] : item.name }));
  const sourceRooms = raw.rooms || initialData.rooms;
  const removedRoomIds = new Set(sourceRooms.filter((room) => room.name === "일반교실" || classes.some((item) => item.room === room.name)).map((room) => room.id));
  const lessons = (raw.lessons || initialData.lessons).map((lesson) => {
    const legacy = lesson as Lesson & { classId?: string };
    return { ...lesson, roomId: removedRoomIds.has(lesson.roomId) ? "" : lesson.roomId, classIds: lesson.classIds?.length ? lesson.classIds : legacy.classId ? [legacy.classId] : [] };
  });
  return {
    periodCounts: raw.periodCounts?.length === days.length ? raw.periodCounts.map((count, day) => Math.max(1, Math.min(7, Number(count) || defaultPeriodCounts[day]))) : defaultPeriodCounts,
    teachers: (raw.teachers || initialData.teachers).map((teacher) => {
      const unavailable = (teacher.unavailable || "").replaceAll("-", "");
      return {
        ...teacher,
        unavailable,
        required: teacher.required ? teacher.required.replaceAll("-", "") : "",
        preference: teacher.preference || "상관없음",
        homeroomClassId: teacher.homeroomClassId || "",
      };
    }),
    classes,
    subjects: (raw.subjects || initialData.subjects).map((subject) => ({ ...subject, grade: subject.grade ?? 0, consecutive: subject.consecutive || false, roomId: removedRoomIds.has(subject.roomId) ? "" : subject.roomId || "" })),
    rooms: sourceRooms.filter((room) => !removedRoomIds.has(room.id)),
    lessons,
    slots: raw.slots || [],
  };
}

export const homeRoomName = (data: AppData, lesson: Lesson) =>
  data.classes.find((item) => item.id === lesson.classIds[0])?.room || "";

export const lessonRoomName = (data: AppData, lesson: Lesson) =>
  data.rooms.find((item) => item.id === lesson.roomId)?.name || homeRoomName(data, lesson);
