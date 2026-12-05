export type Status = "present" | "absent" | "leave" | "late";

export type Role = "teacher" | "principal";

export type School = {
  name: string;
  principalName: string;
  principalPhone: string;
  messageTemplate: string;
  marksTemplate?: string;
};

export type ClassRoom = {
  id: string;
  name: string;
  teacher: string;
  subjects?: string[];
};

export type Student = {
  id: string;
  classId: string;
  roll: number;
  srNo?: string;
  name: string;
  parentName: string;
  parentPhone: string;
};

export type Mark = {
  studentId: string;
  status: Status;
  name: string;
  roll: number;
  parentName: string;
  parentPhone: string;
};

export type DraftMark = {
  studentId: string;
  status: Status;
};

export type ExamScore = {
  studentId: string;
  marks: string;
  sentAt?: string;
};

export type ExamTest = {
  id: string;
  classId: string;
  className: string;
  teacher: string;
  subject: string;
  testName: string;
  maxMarks: string;
  date: string;
  createdById?: string;
  createdByName?: string;
  createdAt: string;
  scores: ExamScore[];
};

export function subjectsForClass(room?: ClassRoom | null): string[] {
  return room?.subjects && room.subjects.length > 0 ? room.subjects : DEFAULT_SUBJECTS;
}

export const DEFAULT_SUBJECTS = [
  "Maths",
  "Science",
  "English",
  "Hindi",
  "Social Studies",
  "Computer",
];

export type AlertLog = {
  studentId: string;
  openedAt: string;
};

export type Session = {
  id: string;
  classId: string;
  className: string;
  teacher: string;
  date: string;
  savedAt: string;
  testName?: string;
  maxMarks?: string;
  marks: Mark[];
  alerts: AlertLog[];
  marksAlerts?: AlertLog[];
};

export type MarksEntry = {
  sessionId: string;
  classId: string;
  className: string;
  teacher: string;
  studentId: string;
  name: string;
  roll: number;
  parentName: string;
  parentPhone: string;
  testName: string;
  maxMarks: string;
  testMarks: string;
  alertedAt: string | null;
};

export type Absentee = {
  sessionId: string;
  classId: string;
  className: string;
  teacher: string;
  studentId: string;
  name: string;
  roll: number;
  parentName: string;
  parentPhone: string;
  alertedAt: string | null;
};

export const DEFAULT_TEMPLATE = `Dear {parent},

{student} (Roll {roll}, {class}) was absent on {date} at {school}.

If this is unexpected, please contact the class teacher, {teacher}.

— {school}`;

export const DEFAULT_MARKS_TEMPLATE = `Dear {parent},

{student} (Roll {roll}, {class}) scored {marks} in {subject} ({test}) on {date} at {school}.

— {school}`;

export function todayISO(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isSundayISO(iso: string): boolean {
  return parseLocalDate(iso).getDay() === 0;
}

export function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y || 1970, (m || 1) - 1, d || 1);
}


const HINDI_MONTHS = [
  "जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून",
  "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर",
];

const HINDI_WEEKDAYS = [
  "रविवार", "सोमवार", "मंगलवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार",
];

export function formatHindiDate(iso: string): string {
  const dt = parseLocalDate(iso);
  const d = dt.getDate();
  const m = HINDI_MONTHS[dt.getMonth()] ?? "";
  const y = dt.getFullYear();
  const w = HINDI_WEEKDAYS[dt.getDay()] ?? "";
  return `${d} ${m} ${y}(${w})`;
}

export function formatLong(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(parseLocalDate(iso));
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function digitsOnly(phone: string): string {
  return phone.replace(/\D/g, "");
}

export function canonicalPhone(raw: string): string | null {
  const d = digitsOnly(raw);
  if (d.length === 10) return `91${d}`;
  if (d.length >= 11 && d.length <= 15) return d;
  return null;
}

export function formatPhone(phone: string): string {
  const d = digitsOnly(phone);
  if (d.length === 12 && d.startsWith("91")) {
    return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  }
  if (d.length === 10) return `+91 ${d.slice(0, 5)} ${d.slice(5)}`;
  return phone.trim();
}

export function isSamplePhone(phone: string): boolean {
  return digitsOnly(phone).startsWith("9198000");
}

export function whatsAppUrl(phone: string, text: string): string | null {
  const n = canonicalPhone(phone);
  if (!n) return null;
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export function fillTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

export function tally(marks: { status: Status }[]) {
  let present = 0;
  let absent = 0;
  let leave = 0;
  for (const mark of marks) {
    if (mark.status === "present") present += 1;
    else if (mark.status === "absent") absent += 1;
    else leave += 1;
  }
  const total = marks.length;
  const percent = total === 0 ? 0 : Math.round((present / total) * 100);
  return { present, absent, late: leave, leave, total, percent };
}

export function sessionKey(classId: string, date: string): string {
  return `${classId}|${date}`;
}

export function studentsInClass(students: Student[], classId: string): Student[] {
  return students
    .filter((student) => student.classId === classId)
    .sort((a, b) => a.roll - b.roll || a.name.localeCompare(b.name));
}

export function sameStatuses(a: DraftMark[], b: DraftMark[]): boolean {
  if (a.length !== b.length) return false;
  const map = new Map(b.map((mark) => [mark.studentId, mark]));
  return a.every((mark) => {
    const other = map.get(mark.studentId);
    return (
      other?.status === mark.status &&
      (other?.testMarks ?? "").trim() === (mark.testMarks ?? "").trim()
    );
  });
}

export function draftFromStudents(
  students: Student[],
  saved: DraftMark[] | undefined,
): DraftMark[] {
  const map = new Map((saved ?? []).map((mark) => [mark.studentId, mark]));
  return students.map((student) => {
    const prev = map.get(student.id);
    return {
      studentId: student.id,
      status: prev?.status ?? "present",
      testMarks: prev?.testMarks ?? "",
    };
  });
}

export function previousSchoolDays(fromISO: string, count: number): string[] {
  const cursor = parseLocalDate(fromISO);
  const out: string[] = [];
  while (out.length < count) {
    cursor.setDate(cursor.getDate() - 1);
    const day = cursor.getDay();
    if (day === 0 || day === 6) continue;
    out.push(todayISO(cursor));
  }
  return out.reverse();
}

export function classRollStatus(roll: number, count: number, date: string, salt: number): Status {
  const day = Number(date.slice(-2)) || 1;
  const absentRoll = ((day + salt) % count) + 1;
  const lateRoll = ((day + salt + 3) % count) + 1;
  if (roll === absentRoll) return "absent";
  if (roll === lateRoll) return "late";
  return "present";
}

export const MAX_STUDENTS_PER_CLASS = 5;

type SeedStudent = {
  roll: number;
  srNo: string;
  name: string;
  parentName: string;
};

const ROSTER: { id: string; name: string; teacher: string; code: string; students: SeedStudent[] }[] = [
  {
    id: "6a",
    name: "Class 6–A",
    teacher: "Ananya Sharma",
    code: "1111",
    students: [
      { roll: 1, srNo: "1001", name: "Aarav Sharma", parentName: "Meera Sharma" },
      { roll: 2, srNo: "1002", name: "Diya Patel", parentName: "Kiran Patel" },
      { roll: 3, srNo: "1003", name: "Ishaan Gupta", parentName: "Neha Gupta" },
    ],
  },
  {
    id: "7b",
    name: "Class 7–B",
    teacher: "Rohan Verma",
    code: "2222",
    students: [
      { roll: 1, srNo: "1004", name: "Kabir Singh", parentName: "Rajendra Singh" },
      { roll: 2, srNo: "1005", name: "Sara Khan", parentName: "Imran Khan" },
      { roll: 3, srNo: "1006", name: "Advait Joshi", parentName: "Smita Joshi" },
    ],
  },
  {
    id: "8a",
    name: "Class 8–A",
    teacher: "Meena Patel",
    code: "3333",
    students: [
      { roll: 1, srNo: "1007", name: "Arjun Choudhary", parentName: "Sunita Choudhary" },
      { roll: 2, srNo: "1008", name: "Navya Rathore", parentName: "Vikram Rathore" },
      { roll: 3, srNo: "1009", name: "Harsh Bishnoi", parentName: "Rakesh Bishnoi" },
    ],
  },
];

export type StaffMember = {
  id: string;
  name: string;
  code: string;
  active: boolean;
  assignedClassIds?: string[];
  createdAt: string;
};

export type ActivityEntry = {
  id: string;
  at: string;
  actorId: string;
  actorName: string;
  actorCode: string;
  action: string;
  detail: string;
};

export type HalfYearlyScore = {
  studentId: string;
  theory: string;
  practical: string;
};

export type HalfYearlySubject = {
  id: string;
  classId: string;
  subject: string;
  maxMarks: string;
  hasPractical?: boolean;
  scores: HalfYearlyScore[];
};

export type SchoolData = {
  school: School;
  classes: ClassRoom[];
  students: Student[];
  sessions: Session[];
  drafts: Record<string, DraftMark[]>;
  exams?: ExamTest[];
  halfYearly?: HalfYearlySubject[];
  principalCode?: string;
  staff?: StaffMember[];
  activityLog?: ActivityEntry[];
  holidays?: string[];
  holidayReasons?: Record<string, string>;
  resultPortalLive?: boolean;
  resultPortalMessage?: string;
  role: Role;
};

export function createSeed(now = new Date()): SchoolData {
  const today = todayISO(now);
  let phoneN = 101;
  const classes: ClassRoom[] = ROSTER.map((room) => ({
    id: room.id,
    name: room.name,
    teacher: room.teacher,
  }));
  const students: Student[] = [];
  for (const room of ROSTER) {
    for (const pupil of room.students) {
      students.push({
        id: `${room.id}-${pupil.roll}`,
        classId: room.id,
        roll: pupil.roll,
        srNo: pupil.srNo,
        name: pupil.name,
        parentName: pupil.parentName,
        parentPhone: `9198000${String(phoneN).padStart(5, "0")}`,
      });
      phoneN += 1;
    }
  }

  const history = previousSchoolDays(today, 4);
  const sessions: Session[] = [];
  for (const date of [...history, today]) {
    ROSTER.forEach((room, index) => {
      const roomStudents = students.filter((student) => student.classId === room.id);
      const marks = roomStudents.map((student) => ({
        studentId: student.id,
        status: classRollStatus(student.roll, roomStudents.length, date, index + 1),
        name: student.name,
        roll: student.roll,
        parentName: student.parentName,
        parentPhone: student.parentPhone,
      }));
      const alerts: AlertLog[] =
        date !== today
          ? marks
              .filter((m) => m.status === "absent")
              .map((m) => ({ studentId: m.studentId, openedAt: `${date}T10:05:00.000Z` }))
          : [];
      sessions.push({
        id: sessionKey(room.id, date),
        classId: room.id,
        className: room.name,
        teacher: room.teacher,
        date,
        savedAt: `${date}T09:15:00.000Z`,
        alerts,
        marks,
      });
    });
  }

  const exams: ExamTest[] = [
    {
      id: "exam-seed-6a",
      classId: "6a",
      className: "Class 6–A",
      teacher: "Ananya Sharma",
      subject: "Maths",
      testName: "Unit Test 1",
      maxMarks: "20",
      date: history[2] ?? today,
      createdById: "staff-6a",
      createdByName: "Ananya Sharma",
      createdAt: `${history[2] ?? today}T11:00:00.000Z`,
      scores: [
        { studentId: "6a-1", marks: "18", sentAt: `${history[2] ?? today}T12:10:00.000Z` },
        { studentId: "6a-2", marks: "16", sentAt: `${history[2] ?? today}T12:12:00.000Z` },
        { studentId: "6a-3", marks: "15" },
      ],
    },
    {
      id: "exam-seed-7b",
      classId: "7b",
      className: "Class 7–B",
      teacher: "Rohan Verma",
      subject: "Science",
      testName: "Weekly Quiz 1",
      maxMarks: "20",
      date: history[3] ?? today,
      createdById: "staff-7b",
      createdByName: "Rohan Verma",
      createdAt: `${history[3] ?? today}T11:15:00.000Z`,
      scores: [
        { studentId: "7b-1", marks: "19", sentAt: `${history[3] ?? today}T12:30:00.000Z` },
        { studentId: "7b-2", marks: "17" },
        { studentId: "7b-3", marks: "14" },
      ],
    },
    {
      id: "exam-seed-8a",
      classId: "8a",
      className: "Class 8–A",
      teacher: "Meena Patel",
      subject: "English",
      testName: "Grammar Test",
      maxMarks: "20",
      date: today,
      createdById: "staff-8a",
      createdByName: "Meena Patel",
      createdAt: `${today}T10:30:00.000Z`,
      scores: [
        { studentId: "8a-1", marks: "17" },
        { studentId: "8a-2", marks: "19" },
        { studentId: "8a-3", marks: "16" },
      ],
    },
  ];

  const halfYearly: HalfYearlySubject[] = [];
  ROSTER.forEach((room, rIdx) => {
    DEFAULT_SUBJECTS.forEach((subject, sIdx) => {
      halfYearly.push({
        id: `${room.id}::${subject}`,
        classId: room.id,
        subject,
        maxMarks: "100",
        hasPractical: true,
        scores: room.students.map((st, stIdx) => ({
          studentId: `${room.id}-${st.roll}`,
          theory: String(62 + ((rIdx * 3 + sIdx * 5 + stIdx * 4) % 16)),
          practical: String(16 + ((rIdx + sIdx + stIdx) % 4)),
        })),
      });
    });
  });

  const staff: StaffMember[] = ROSTER.map((room) => ({
    id: `staff-${room.id}`,
    name: room.teacher,
    code: room.code,
    active: true,
    assignedClassIds: [room.id],
    createdAt: `${history[0] ?? today}T08:00:00.000Z`,
  }));

  const activityLog: ActivityEntry[] = [
    {
      id: "log-seed-1",
      at: `${today}T09:15:00.000Z`,
      actorId: "staff-6a",
      actorName: "Ananya Sharma",
      actorCode: "1111",
      action: "Saved attendance",
      detail: `Class 6–A · ${today}`,
    },
    {
      id: "log-seed-2",
      at: `${today}T09:20:00.000Z`,
      actorId: "staff-7b",
      actorName: "Rohan Verma",
      actorCode: "2222",
      action: "Saved attendance",
      detail: `Class 7–B · ${today}`,
    },
    {
      id: "log-seed-3",
      at: `${today}T10:30:00.000Z`,
      actorId: "staff-8a",
      actorName: "Meena Patel",
      actorCode: "3333",
      action: "Created exam test",
      detail: "Class 8–A · English (Grammar Test)",
    },
  ];

  return {
    school: {
      name: "PPS NOSRA (Trial)",
      principalName: "Rajesh Sharma",
      principalPhone: "919800099999",
      messageTemplate: DEFAULT_TEMPLATE,
      marksTemplate: DEFAULT_MARKS_TEMPLATE,
    },
    classes,
    students,
    sessions,
    drafts: {},
    exams,
    halfYearly,
    principalCode: "9999",
    staff,
    activityLog,
    holidays: [],
    holidayReasons: {},
    resultPortalLive: true,
    resultPortalMessage: "Trial Mode: Enter SR No. 1001–1009 to view sample marksheets.",
    role: "teacher",
  };
}

export function lookupClass(classes: ClassRoom[], classId: string): ClassRoom | undefined {
  return classes.find((room) => room.id === classId);
}

export function absenteesOn(
  data: Pick<SchoolData, "classes" | "students" | "sessions">,
  date: string,
): Absentee[] {
  const found: Absentee[] = [];
  const ordered = [...data.sessions]
    .filter((session) => session.date === date)
    .sort((a, b) => {
      const ai = data.classes.findIndex((room) => room.id === a.classId);
      const bi = data.classes.findIndex((room) => room.id === b.classId);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });

  for (const session of ordered) {
    const room = lookupClass(data.classes, session.classId);
    const absent = session.marks
      .filter((mark) => mark.status === "absent")
      .sort((a, b) => a.roll - b.roll);
    for (const mark of absent) {
      const live = data.students.find((student) => student.id === mark.studentId);
      found.push({
        sessionId: session.id,
        classId: session.classId,
        className: room?.name ?? session.className,
        teacher: room?.teacher ?? session.teacher,
        studentId: mark.studentId,
        name: live?.name ?? mark.name,
        roll: live?.roll ?? mark.roll,
        parentName: live?.parentName ?? mark.parentName,
        parentPhone: live?.parentPhone ?? mark.parentPhone,
        alertedAt: session.alerts.find((alert) => alert.studentId === mark.studentId)?.openedAt ?? null,
      });
    }
  }
  return found;
}

export function absenceMessage(
  school: School,
  absentee: Pick<Absentee, "name" | "roll" | "className" | "teacher" | "parentName">,
  date: string,
): string {
  return fillTemplate(school.messageTemplate, {
    parent: absentee.parentName,
    student: absentee.name,
    roll: String(absentee.roll),
    class: absentee.className,
    date: formatLong(date),
    teacher: absentee.teacher,
    school: school.name,
  }).trim();
}

export function formatScore(marks: string, maxMarks?: string): string {
  const m = marks.trim();
  const max = (maxMarks ?? "").trim();
  if (!m) return "";
  return max ? `${m}/${max}` : m;
}

export function marksEntriesOn(
  data: Pick<SchoolData, "classes" | "students" | "sessions">,
  date: string,
): MarksEntry[] {
  const found: MarksEntry[] = [];
  const ordered = [...data.sessions]
    .filter((session) => session.date === date)
    .sort((a, b) => {
      const ai = data.classes.findIndex((room) => room.id === a.classId);
      const bi = data.classes.findIndex((room) => room.id === b.classId);
      return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    });

  for (const session of ordered) {
    const room = lookupClass(data.classes, session.classId);
    const withMarks = session.marks
      .filter((mark) => (mark.testMarks ?? "").trim() !== "")
      .sort((a, b) => a.roll - b.roll);
    for (const mark of withMarks) {
      const live = data.students.find((student) => student.id === mark.studentId);
      found.push({
        sessionId: session.id,
        classId: session.classId,
        className: room?.name ?? session.className,
        teacher: room?.teacher ?? session.teacher,
        studentId: mark.studentId,
        name: live?.name ?? mark.name,
        roll: live?.roll ?? mark.roll,
        parentName: live?.parentName ?? mark.parentName,
        parentPhone: live?.parentPhone ?? mark.parentPhone,
        testName: session.testName?.trim() || "Class Test",
        maxMarks: session.maxMarks?.trim() || "",
        testMarks: (mark.testMarks ?? "").trim(),
        alertedAt:
          (session.marksAlerts ?? []).find((alert) => alert.studentId === mark.studentId)?.openedAt ??
          null,
      });
    }
  }
  return found;
}

export function examMarksMessage(
  school: School,
  exam: Pick<ExamTest, "className" | "teacher" | "subject" | "testName" | "maxMarks" | "date">,
  student: Pick<Student, "name" | "roll" | "parentName">,
  marks: string,
): string {
  return fillTemplate(school.marksTemplate?.trim() || DEFAULT_MARKS_TEMPLATE, {
    parent: student.parentName,
    student: student.name,
    roll: String(student.roll),
    class: exam.className,
    subject: exam.subject,
    test: exam.testName,
    marks: formatScore(marks, exam.maxMarks),
    date: formatHindiDate(exam.date),
    teacher: exam.teacher,
    school: school.name,
  }).trim();
}

export function examPrincipalDigest(
  school: School,
  exam: ExamTest,
  students: Student[],
): string {
  const roomStudents = studentsInClass(students, exam.classId);
  const lines = roomStudents.map((st) => {
    const sc = exam.scores.find((item) => item.studentId === st.id)?.marks?.trim();
    const formatted = sc ? formatScore(sc, exam.maxMarks) : "Not entered";
    return `• Roll ${st.roll} ${st.name}: ${formatted}`;
  });
  return [
    `${school.name} — ${exam.className} ${exam.subject} (${exam.testName})`,
    `Date: ${formatHindiDate(exam.date)} | Max Marks: ${exam.maxMarks}`,
    `Teacher: ${exam.teacher}`,
    "",
    ...lines,
  ].join("\n");
}


export function classOrderRank(name: string): number {
  const low = name.trim().toLowerCase();
  if (low.includes("nursery") || low.includes("play")) return -2;
  if (low.includes("lkg")) return -1;
  if (low.includes("ukg")) return 0;
  const m = low.match(/\d+/);
  if (m) return Number(m[0]);
  return 999;
}

export function sortClasses<T extends { name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ra = classOrderRank(a.name);
    const rb = classOrderRank(b.name);
    if (ra !== rb) return ra - rb;
    return a.name.localeCompare(b.name);
  });
}

export function principalDigest(
  data: Pick<SchoolData, "school" | "classes" | "students" | "sessions">,
  date: string,
): string {
  const ordered = sortClasses(data.classes);
  let totalStudents = 0;
  let totalPresent = 0;
  let totalAbsent = 0;
  let totalLeave = 0;

  const lines = ordered.map((room) => {
    const classTotal = data.students.filter((s) => s.classId === room.id).length;
    totalStudents += classTotal;
    const session = data.sessions.find((item) => item.id === sessionKey(room.id, date));
    if (!session) return `${room.name} (${classTotal}): Not updated yet`;
    const count = tally(session.marks);
    totalPresent += count.present;
    totalAbsent += count.absent;
    totalLeave += count.leave;
    return `${room.name} (${classTotal}): ${count.present} Present, ${count.absent} Absent, ${count.leave} Leave (${count.percent}%)`;
  });

  return [
    `${data.school.name} — Attendance ${formatHindiDate(date)}`,
    "",
    ...lines,
    "",
    `Total Students: ${totalStudents}`,
    `Total Present: ${totalPresent}`,
    `Total Absent: ${totalAbsent}`,
    `Total Leave: ${totalLeave}`,
  ].join("\n");
}

export function safeSheetText(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}
