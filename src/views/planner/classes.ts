import { lessonGroups, offeringFor } from '../../lib/clash';
import type { ClassOption, Slot } from '../../lib/clash';
import { describeLesson } from '../../lib/format';
import { DAYS } from '../../lib/types';
import type { Course, Lesson, Semester } from '../../lib/types';

/**
 * The classes of a course as the Planner shows them: one entry per lesson
 * type, one option per distinct meeting time, each with a label a student can
 * read in a dropdown. Built on lessonGroups, so the labels and the clash check
 * always talk about the same classes.
 */

export interface OptionView {
  /** The class number a pin on this option stores: the first of `classNos`. */
  value: string;
  /** Every class number that meets at exactly these times. */
  classNos: string[];
  /** "Class 1: Mon 2030 to 2130, every week". */
  label: string;
  lessons: Lesson[];
}

export interface GroupView {
  /** `${code}|${lessonType}` */
  key: string;
  code: string;
  lessonType: string;
  options: OptionView[];
}

/** One lesson type of one course, with the class the checker used for it. */
export interface ChosenClass {
  key: string;
  code: string;
  lessonType: string;
  classNos: string[];
  lessons: Lesson[];
  slots: Slot[];
}

function inTimeOrder(a: Lesson, b: Lesson): number {
  return DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.startTime.localeCompare(b.startTime);
}

/** The lessons of one class of one lesson type, in day and time order. */
export function lessonsOfClass(course: Course, semester: Semester, lessonType: string, classNo: string): Lesson[] {
  const offering = offeringFor(course, semester);
  if (!offering) return [];
  return offering.lessons.filter((l) => l.lessonType === lessonType && l.classNo === classNo).sort(inTimeOrder);
}

/** "class 1", "class 2A or 2B", "class 1, 2 or 3": the classes are alternatives that meet at the same time. */
export function classWord(classNos: readonly string[]): string {
  if (classNos.length === 0) return 'class';
  if (classNos.length === 1) return `class ${classNos[0]}`;
  return `class ${classNos.slice(0, -1).join(', ')} or ${classNos[classNos.length - 1]}`;
}

/** Short form for a timetable block: "1" for one class, "any of 5 classes" for several at the same time. */
export function classShort(classNos: readonly string[]): string {
  if (classNos.length === 1) return classNos[0];
  return `any of ${classNos.length} classes`;
}

/** "Mon 1830 to 2030, every week", or both meetings joined when a class meets twice a week. */
export function meetingText(lessons: readonly Lesson[]): string {
  if (lessons.length === 0) return 'no time listed';
  return lessons.map(describeLesson).join(' and ');
}

/** "Class 1: Mon 2030 to 2130, every week" or "Classes 2A, 2B: Mon 1400 to 1600, weeks 3 to 12". */
export function optionLabel(classNos: readonly string[], lessons: readonly Lesson[]): string {
  const name = classNos.length === 1 ? `Class ${classNos[0]}` : `Classes ${classNos.join(', ')}`;
  return `${name}: ${meetingText(lessons)}`;
}

function optionView(course: Course, semester: Semester, lessonType: string, option: ClassOption): OptionView {
  const lessons = lessonsOfClass(course, semester, lessonType, option.classNos[0]);
  return {
    value: option.classNos[0],
    classNos: [...option.classNos],
    label: optionLabel(option.classNos, lessons),
    lessons,
  };
}

/** Every lesson type of a course this semester with its class options. Empty when there is nothing to choose from. */
export function groupViews(course: Course, semester: Semester): GroupView[] {
  return lessonGroups(course, semester).map((g) => ({
    key: g.key,
    code: g.code,
    lessonType: g.lessonType,
    options: g.options.map((o) => optionView(course, semester, g.lessonType, o)),
  }));
}

/** The option a pin points at, or null when the pinned class is not in the snapshot. */
export function pinnedOption(group: GroupView, pin: string | undefined): OptionView | null {
  if (pin === undefined) return null;
  return group.options.find((o) => o.classNos.includes(pin)) ?? null;
}

/**
 * The classes the checker settled on, in plan order and then by lesson type.
 * Lesson types left out of the check, and courses without a timetable, have no entry.
 */
export function chosenClasses(
  courses: readonly Course[],
  semester: Semester,
  assignment: Readonly<Record<string, ClassOption>>,
): ChosenClass[] {
  const out: ChosenClass[] = [];
  for (const course of courses) {
    for (const g of lessonGroups(course, semester)) {
      const option = Object.prototype.hasOwnProperty.call(assignment, g.key) ? assignment[g.key] : undefined;
      if (!option) continue;
      out.push({
        key: g.key,
        code: course.code,
        lessonType: g.lessonType,
        classNos: [...option.classNos],
        lessons: lessonsOfClass(course, semester, g.lessonType, option.classNos[0]),
        slots: option.slots,
      });
    }
  }
  return out;
}

/** "CS5242|Tutorial" split into its two parts. */
export function splitKey(key: string): { code: string; lessonType: string } {
  const cut = key.indexOf('|');
  return cut === -1 ? { code: key, lessonType: '' } : { code: key.slice(0, cut), lessonType: key.slice(cut + 1) };
}
