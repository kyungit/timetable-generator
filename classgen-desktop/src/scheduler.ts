import { days, lessonRoomName, periodsForDay } from "./data";
import type { AppData, Lesson, Slot } from "./types";

const key = (day: number, period: number) => `${days[day]}-${period}`;
const shareClass = (a: Lesson, b: Lesson) => a.classIds.some((id) => b.classIds.includes(id));
const matchesTime = (value: string, day: number, period: number) => value.split(",").map((item) => item.trim().replace(/\s/g, "")).some((item) => {
  const match = item.match(/^([월화수목금])([1-7])?$/);
  return Boolean(match && match[1] === days[day] && (!match[2] || Number(match[2]) === period));
});
const requiredSlots = (value: string) => value.split(",").map((item) => item.trim().replace(/\s/g, "").match(/^([월화수목금])([1-7])$/)).filter(Boolean).map((match) => ({ day: days.indexOf(match![1]), period: Number(match![2]) }));
const isHomeroomTeacher = (data: AppData, teacherId: string) => {
  const teacher = data.teachers.find((item) => item.id === teacherId);
  return Boolean(teacher?.homeroomClassId);
};
const violatesHomeroomLunch = (data: AppData, teacherId: string, candidate: Slot, slots: Slot[]) =>
  isHomeroomTeacher(data, teacherId) &&
  (candidate.period === 4 || candidate.period === 5) &&
  slots.some((slot) => slot.day === candidate.day && slot.period === (candidate.period === 4 ? 5 : 4) && data.lessons.find((lesson) => lesson.id === slot.lessonId)?.teacherId === teacherId);
const hasThreeConsecutive = (data: AppData, teacherId: string, candidate: Slot, slots: Slot[]) => {
  const periodsForDay = [...slots.filter((slot) => slot.day === candidate.day && data.lessons.find((lesson) => lesson.id === slot.lessonId)?.teacherId === teacherId).map((slot) => slot.period), candidate.period];
  return periodsForDay.some((period) => periodsForDay.includes(period + 1) && periodsForDay.includes(period + 2));
};
const isConsecutiveSubject = (data: AppData, lesson: Lesson) => Boolean(data.subjects.find((subject) => subject.id === lesson.subjectId)?.consecutive);
const unpairedLessonSlots = (lesson: Lesson, slots: Slot[]) => {
  const lessonSlots = slots.filter((slot) => slot.lessonId === lesson.id);
  return lessonSlots.filter((slot) => !lessonSlots.some((other) => other.day === slot.day && Math.abs(other.period - slot.period) === 1));
};
const violatesConsecutiveSubject = (data: AppData, lesson: Lesson, slots: Slot[]) =>
  isConsecutiveSubject(data, lesson) && unpairedLessonSlots(lesson, slots).length > lesson.weekly % 2;
const violatesDailyLessonLimit = (data: AppData, lesson: Lesson, slots: Slot[]) =>
  !isConsecutiveSubject(data, lesson) && days.some((_, day) => slots.filter((slot) => slot.lessonId === lesson.id && slot.day === day).length > 1);
const classGapCandidates = (data: AppData, classId: string, day: number, period: number, slots: Slot[]) =>
  data.lessons
    .filter((lesson) => lesson.classIds.includes(classId))
    .map((lesson) => {
      const assigned = slots.filter((slot) => slot.lessonId === lesson.id).length;
      const shortage = lesson.weekly - assigned;
      const teacher = data.teachers.find((item) => item.id === lesson.teacherId);
      const subject = data.subjects.find((item) => item.id === lesson.subjectId);
      if (!teacher || !subject || shortage <= 0) return "";
      const unavailable = matchesTime(teacher.unavailable, day, period) ? " · 수업 불가" : "";
      return `${teacher.name}(${subject.name} ${shortage}차시 부족${unavailable})`;
    })
    .filter(Boolean);

export function conflicts(data: AppData, slots = data.slots) {
  if (!slots.length) return [];
  const messages: string[] = [];
  slots.forEach((slot, index) => {
    const lesson = data.lessons.find((item) => item.id === slot.lessonId);
    if (!lesson) return;
    const teacher = data.teachers.find((item) => item.id === lesson.teacherId);
    if (teacher && matchesTime(teacher.unavailable, slot.day, slot.period)) {
      messages.push(`${teacher.name}: ${key(slot.day, slot.period)} 수업 불가`);
    }
    slots.slice(index + 1).forEach((other) => {
      if (slot.day !== other.day || slot.period !== other.period) return;
      const next = data.lessons.find((item) => item.id === other.lessonId);
      if (!next) return;
      if (shareClass(lesson, next)) messages.push(`${key(slot.day, slot.period)} 학급 중복`);
      if (lesson.teacherId === next.teacherId) messages.push(`${key(slot.day, slot.period)} 교사 중복`);
      if (lessonRoomName(data, lesson) === lessonRoomName(data, next)) messages.push(`${key(slot.day, slot.period)} 교실 중복`);
    });
  });
  data.teachers.forEach((teacher) => requiredSlots(teacher.required).forEach((required) => {
    const assigned = slots.some((slot) => slot.day === required.day && slot.period === required.period && data.lessons.find((lesson) => lesson.id === slot.lessonId)?.teacherId === teacher.id);
    if (!assigned) messages.push(`${teacher.name}: ${key(required.day, required.period)} 필수 수업 미배정`);
  }));
  data.teachers.forEach((teacher) => days.forEach((_, day) => {
    const teacherSlots = slots.filter((slot) => slot.day === day && data.lessons.find((lesson) => lesson.id === slot.lessonId)?.teacherId === teacher.id);
    if (teacherSlots.some((slot) => teacherSlots.some((next) => next.period === slot.period + 1) && teacherSlots.some((next) => next.period === slot.period + 2))) messages.push(`${teacher.name}: ${days[day]}요일 3연속 수업`);
    if (isHomeroomTeacher(data, teacher.id) && teacherSlots.some((slot) => slot.period === 4) && teacherSlots.some((slot) => slot.period === 5)) messages.push(`${teacher.name}: ${days[day]}요일 담임 점심시간 미확보 (4·5교시 중 한 교시는 공강 필요)`);
  }));
  data.lessons.forEach((lesson) => {
    if (violatesConsecutiveSubject(data, lesson, slots)) messages.push(`${lesson.name}: 2시간 연속수업 조건 미충족`);
    if (violatesDailyLessonLimit(data, lesson, slots)) messages.push(`${lesson.name}: 같은 날 수업 2회 배정`);
  });
  data.classes.forEach((schoolClass) => {
    days.forEach((dayName, day) => periodsForDay(data, day).forEach((period) => {
      const assigned = slots.some((slot) => {
        if (slot.day !== day || slot.period !== period) return false;
        return Boolean(data.lessons.find((lesson) => lesson.id === slot.lessonId)?.classIds.includes(schoolClass.id));
      });
      if (!assigned) {
        const candidates = classGapCandidates(data, schoolClass.id, day, period, slots);
        messages.push(`${schoolClass.name}: ${dayName}${period}교시 공강 발생 · 배정 후보: ${candidates.join(", ") || "부족 시수 없음"}`);
      }
    }));
  });
  return [...new Set(messages)];
}

export function slotHasConflict(data: AppData, target: Slot) {
  const lesson = data.lessons.find((item) => item.id === target.lessonId);
  if (!lesson) return false;
  const teacher = data.teachers.find((item) => item.id === lesson.teacherId);
  if (teacher && matchesTime(teacher.unavailable, target.day, target.period)) return true;
  if (hasThreeConsecutive(data, lesson.teacherId, target, data.slots.filter((slot) => slot !== target))) return true;
  if (violatesHomeroomLunch(data, lesson.teacherId, target, data.slots.filter((slot) => slot !== target))) return true;
  if (
    violatesConsecutiveSubject(data, lesson, data.slots) &&
    unpairedLessonSlots(lesson, data.slots).includes(target)
  ) return true;
  if (violatesDailyLessonLimit(data, lesson, data.slots) && data.slots.filter((slot) => slot.lessonId === lesson.id && slot.day === target.day).length > 1) return true;
  return data.slots.some((slot) => {
    if (slot === target || slot.day !== target.day || slot.period !== target.period) return false;
    const other = data.lessons.find((item) => item.id === slot.lessonId);
    return Boolean(other && (shareClass(lesson, other) || lesson.teacherId === other.teacherId || lessonRoomName(data, lesson) === lessonRoomName(data, other)));
  });
}

function placeSingle(data: AppData, lesson: Lesson, candidates: { day: number; period: number }[], slots: Slot[]) {
  const candidate = candidates.find((item) => canPlace(data, lesson, { lessonId: lesson.id, ...item }, slots));
  if (!candidate) return false;
  slots.push({ lessonId: lesson.id, ...candidate });
  return true;
}

function placePair(data: AppData, lesson: Lesson, candidates: { day: number; period: number }[], slots: Slot[]) {
  const teacher = data.teachers.find((item) => item.id === lesson.teacherId);
  const ordered = [...candidates].sort((a, b) => {
    const aRequired = teacher && (matchesTime(teacher.required, a.day, a.period) || matchesTime(teacher.required, a.day, a.period + 1)) ? 0 : 1;
    const bRequired = teacher && (matchesTime(teacher.required, b.day, b.period) || matchesTime(teacher.required, b.day, b.period + 1)) ? 0 : 1;
    return aRequired - bRequired;
  });
  for (const candidate of ordered.filter((item) => item.period < 7)) {
    const first = { lessonId: lesson.id, ...candidate };
    if (!canPlace(data, lesson, first, slots)) continue;
    const temporary = [...slots, first];
    const second = { lessonId: lesson.id, day: candidate.day, period: candidate.period + 1 };
    if (!canPlace(data, lesson, second, temporary)) continue;
    slots.push(first, second);
    return true;
  }
  return false;
}

function canPlace(data: AppData, lesson: Lesson, candidate: Slot, slots: Slot[], allowUnavailable = false) {
  if (!periodsForDay(data, candidate.day).includes(candidate.period)) return false;
  if (!isConsecutiveSubject(data, lesson) && slots.some((slot) => slot.lessonId === lesson.id && slot.day === candidate.day)) return false;
  const teacher = data.teachers.find((item) => item.id === lesson.teacherId);
  if (!allowUnavailable && teacher && matchesTime(teacher.unavailable, candidate.day, candidate.period)) return false;
  if (slots.some((slot) => {
    if (slot.day !== candidate.day || slot.period !== candidate.period) return false;
    const other = data.lessons.find((item) => item.id === slot.lessonId);
    return other && (shareClass(lesson, other) || other.teacherId === lesson.teacherId || lessonRoomName(data, other) === lessonRoomName(data, lesson));
  })) return false;
  const daily = slots.filter((slot) => slot.day === candidate.day && data.lessons.find((item) => item.id === slot.lessonId)?.teacherId === lesson.teacherId).length;
  return daily < (teacher?.maxDaily || 7) &&
    !hasThreeConsecutive(data, lesson.teacherId, candidate, slots) &&
    !violatesHomeroomLunch(data, lesson.teacherId, candidate, slots);
}

export function placementCandidates(data: AppData, classId: string, day: number, period: number) {
  return data.lessons.filter((lesson) => lesson.classIds.includes(classId)).map((lesson) => {
    const assigned = data.slots.filter((slot) => slot.lessonId === lesson.id).length;
    const shortage = lesson.weekly - assigned;
    const teacher = data.teachers.find((item) => item.id === lesson.teacherId);
    const subject = data.subjects.find((item) => item.id === lesson.subjectId);
    const first = { lessonId: lesson.id, day, period };
    const notes: string[] = [];
    if (teacher && matchesTime(teacher.unavailable, day, period)) notes.push("수업 불가 희망 시간");
    let slotsToAdd = [first];
    let recommended = shortage > 0 && canPlace(data, lesson, first, data.slots, true);
    if (recommended && isConsecutiveSubject(data, lesson)) {
      const adjacent = [period + 1, period - 1].find((nextPeriod) => {
        const second = { lessonId: lesson.id, day, period: nextPeriod };
        return shortage >= 2 && canPlace(data, lesson, second, [...data.slots, first], true);
      });
      if (adjacent) {
        slotsToAdd = [first, { lessonId: lesson.id, day, period: adjacent }];
        notes.push("인접 교시와 연속 배정");
      } else {
        recommended = false;
        notes.push("연속수업 인접 교시 확보 필요");
      }
    }
    if (shortage <= 0) notes.push("주당 시수 충족");
    if (shortage > 0 && !recommended && !notes.some((note) => note.includes("연속수업"))) notes.push("다른 조건과 충돌 가능");
    return { lesson, teacher, subject, shortage, recommended, notes, slotsToAdd };
  }).sort((a, b) => Number(b.recommended) - Number(a.recommended) || b.shortage - a.shortage);
}

const seededRank = (value: string, attempt: number) => {
  let hash = attempt + 1;
  for (const character of value) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
};
const preferencePenalty = (data: AppData, slots: Slot[]) => slots.reduce((penalty, slot) => {
  const lesson = data.lessons.find((item) => item.id === slot.lessonId);
  const preference = data.teachers.find((item) => item.id === lesson?.teacherId)?.preference;
  if (preference === "오전 선호" && slot.period >= 4) return penalty + 1;
  if (preference === "오후 선호" && slot.period <= 3) return penalty + 1;
  return penalty;
}, 0);

function generateAttempt(data: AppData, attempt: number) {
  const slots: Slot[] = [];
  const lessons = [...data.lessons].sort((a, b) =>
    Number(isConsecutiveSubject(data, b)) - Number(isConsecutiveSubject(data, a)) ||
    Number(Boolean(b.fixed)) - Number(Boolean(a.fixed)) ||
    b.classIds.length - a.classIds.length ||
    b.weekly - a.weekly ||
    seededRank(a.id, attempt) - seededRank(b.id, attempt)
  );
  const placed = new Map<string, number>();
  data.teachers.forEach((teacher) => requiredSlots(teacher.required).forEach((required) => {
    const lesson = lessons.find((item) => !isConsecutiveSubject(data, item) && item.teacherId === teacher.id && (placed.get(item.id) || 0) < item.weekly && canPlace(data, item, { lessonId: item.id, ...required }, slots));
    if (lesson) {
      slots.push({ lessonId: lesson.id, ...required });
      placed.set(lesson.id, (placed.get(lesson.id) || 0) + 1);
    }
  }));
  const candidatesFor = (lesson: Lesson) => {
    const fixed = lesson.fixed.match(/^([월화수목금])(\d)$/);
    return (fixed
      ? [{ day: days.indexOf(fixed[1]), period: Number(fixed[2]) }]
      : days.flatMap((_, day) => periodsForDay(data, day).map((period) => ({ day, period })))).sort((a, b) => {
        const aSame = slots.filter((slot) => slot.day === a.day && slot.lessonId === lesson.id).length;
        const bSame = slots.filter((slot) => slot.day === b.day && slot.lessonId === lesson.id).length;
        const preference = data.teachers.find((teacher) => teacher.id === lesson.teacherId)?.preference;
        const aPenalty = preference === "오전 선호" ? Number(a.period >= 4) : preference === "오후 선호" ? Number(a.period <= 3) : 0;
        const bPenalty = preference === "오전 선호" ? Number(b.period >= 4) : preference === "오후 선호" ? Number(b.period <= 3) : 0;
        return aSame - bSame || aPenalty - bPenalty || seededRank(`${lesson.id}-${a.day}-${a.period}`, attempt) - seededRank(`${lesson.id}-${b.day}-${b.period}`, attempt);
      });
  };
  const remaining = new Map(lessons.map((lesson) => [lesson.id, lesson.weekly - (placed.get(lesson.id) || 0)]));

  for (const lesson of lessons.filter((item) => isConsecutiveSubject(data, item))) {
    let count = remaining.get(lesson.id) || 0;
    if (count > 0) {
      const unpaired = unpairedLessonSlots(lesson, slots)[0];
      if (unpaired) {
        const adjacent = [{ day: unpaired.day, period: unpaired.period - 1 }, { day: unpaired.day, period: unpaired.period + 1 }].filter((item) => item.period >= 1 && item.period <= 7);
        if (placeSingle(data, lesson, adjacent, slots)) count--;
      }
      while (count >= 2) {
        if (!placePair(data, lesson, candidatesFor(lesson), slots)) break;
        count -= 2;
      }
      remaining.set(lesson.id, count);
    }
  }

  while (true) {
    const gaps = data.classes.flatMap((schoolClass) => days.flatMap((_, day) => periodsForDay(data, day).map((period) => {
      const occupied = slots.some((slot) => slot.day === day && slot.period === period && data.lessons.find((lesson) => lesson.id === slot.lessonId)?.classIds.includes(schoolClass.id));
      if (occupied) return null;
      const options = lessons.filter((lesson) => {
        if (!lesson.classIds.includes(schoolClass.id)) return false;
        const count = remaining.get(lesson.id) || 0;
        const allowedSingles = isConsecutiveSubject(data, lesson) ? lesson.weekly % 2 : count;
        return count > 0 && count <= allowedSingles && canPlace(data, lesson, { lessonId: lesson.id, day, period }, slots);
      }).sort((a, b) =>
        (remaining.get(b.id) || 0) - (remaining.get(a.id) || 0) ||
        seededRank(`${a.id}-${day}-${period}`, attempt) - seededRank(`${b.id}-${day}-${period}`, attempt)
      );
      return { day, period, options };
    }))).filter((gap): gap is { day: number; period: number; options: Lesson[] } => Boolean(gap));
    const gap = gaps.filter((item) => item.options.length).sort((a, b) =>
      a.options.length - b.options.length ||
      seededRank(`${a.day}-${a.period}`, attempt) - seededRank(`${b.day}-${b.period}`, attempt)
    )[0];
    if (!gap) break;
    const lesson = gap.options[0];
    slots.push({ lessonId: lesson.id, day: gap.day, period: gap.period });
    remaining.set(lesson.id, (remaining.get(lesson.id) || 0) - 1);
  }

  const missed = lessons.flatMap((lesson) => Array.from({ length: remaining.get(lesson.id) || 0 }, (_, index) => `${lesson.name} ${lesson.weekly - (remaining.get(lesson.id) || 0) + index + 1}차시`));
  return { slots, missed };
}

export function generate(data: AppData) {
  let best = generateAttempt(data, 0);
  let bestScore = best.missed.length * 1000000 + conflicts(data, best.slots).length * 10000 + preferencePenalty(data, best.slots);
  for (let attempt = 1; attempt < 60; attempt++) {
    const result = generateAttempt(data, attempt);
    const score = result.missed.length * 1000000 + conflicts(data, result.slots).length * 10000 + preferencePenalty(data, result.slots);
    if (score < bestScore) {
      best = result;
      bestScore = score;
    }
  }
  return {
    slots: best.slots.map((slot) => ({ ...slot, recommended: true })),
    missed: best.missed,
  };
}
