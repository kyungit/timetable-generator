export type Entity = { id: string; name: string };
export type Teacher = Entity & { subject: string; homeroomClassId: string; maxWeekly: number; maxDaily: number; unavailable: string; required: string; preference: string; memo: string };
export type SchoolClass = Entity & { grade: number; room: string; homeroomTeacher: string };
export type Subject = Entity & { grade: number; weekly: number; major: boolean; consecutive: boolean; roomId: string };
export type Room = Entity & { type: string };
export type Lesson = Entity & { classIds: string[]; subjectId: string; teacherId: string; roomId: string; weekly: number; fixed: string };
export type Slot = { lessonId: string; day: number; period: number; recommended?: boolean };
export type AppData = {
  periodCounts: number[];
  teachers: Teacher[];
  classes: SchoolClass[];
  subjects: Subject[];
  rooms: Room[];
  lessons: Lesson[];
  slots: Slot[];
};
