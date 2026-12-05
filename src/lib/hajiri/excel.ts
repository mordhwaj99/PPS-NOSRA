import {
  formatLong,
  isSundayISO,
  formatPhone,
  formatScore,
  safeSheetText,
  sortClasses,
  tally,
  todayISO,
  type ClassRoom,
  type ExamTest,
  type School,
  type Session,
  type Status,
  type Student,
} from "@/lib/hajiri/data";

type Cell = {
  value?: string | number | Date | boolean | null;
  type?: typeof String | typeof Number | typeof Date | typeof Boolean;
  fontWeight?: "bold";
  fontStyle?: "italic";
  textColor?: string;
  backgroundColor?: string;
  align?: "left" | "center" | "right";
  format?: string;
  columnSpan?: number;
};

type Row = (Cell | null)[];

const INK = "#1A2740";
const PAPER = "#FFFDF8";
const CREAM = "#F4EFE6";
const STAMP = "#0F6B52";
const STAMP_SOFT = "#E5F3EC";
const CLAY = "#9C341F";
const CLAY_SOFT = "#F8EBE6";

function header(label: string): Cell {
  return {
    value: label,
    fontWeight: "bold",
    textColor: PAPER,
    backgroundColor: INK,
    align: "left",
  };
}

function titleRow(text: string, span: number): Row {
  const row: Row = [
    {
      value: text,
      fontWeight: "bold",
      textColor: INK,
      backgroundColor: CREAM,
      columnSpan: span,
    },
  ];
  for (let i = 1; i < span; i += 1) row.push(null);
  return row;
}

function textCell(value: string, extra?: Partial<Cell>): Cell {
  return { value: safeSheetText(value), ...extra };
}

function statusCell(status: Status): Cell {
  if (status === "absent") {
    return {
      value: "Absent",
      fontWeight: "bold",
      textColor: CLAY,
      backgroundColor: CLAY_SOFT,
    };
  }
  if (status === "leave" || status === "late") {
    return { value: "Leave", fontWeight: "bold", textColor: CLAY, backgroundColor: CLAY_SOFT };
  }
  return { value: "Present", textColor: STAMP, backgroundColor: STAMP_SOFT };
}

function excelDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y || 1970, (m || 1) - 1, d || 1, 12, 0, 0));
}

function widths(chars: number[]) {
  return chars.map((width) => ({ width }));
}

export function workbookFilename(schoolName: string, date = todayISO()): string {
  const slug = schoolName
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `PPS-NOSRA-${slug || "School"}-${date}.xlsx`;
}

export async function buildWorkbook(input: {
  school: School;
  classes: ClassRoom[];
  sessions: Session[];
  exams?: ExamTest[];
  students?: Student[];
}): Promise<Blob> {
  const writeExcelFile = (await import("write-excel-file/browser")).default as (
    sheets: {
      data: Row[];
      sheet: string;
      columns: { width: number }[];
      stickyRowsCount: number;
    }[],
    options?: { fontFamily?: string; fontSize?: number },
  ) => { toBlob: () => Promise<Blob> };
  const classOrder = new Map(input.classes.map((room, index) => [room.id, index]));
  const sessions = [...input.sessions].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return (classOrder.get(a.classId) ?? 99) - (classOrder.get(b.classId) ?? 99);
  });

  const registerSpan = 9;
  const registerRows: Row[] = [
    titleRow(`${input.school.name} — attendance register`, registerSpan),
    [
      header("Date"),
      header("Class"),
      header("Teacher"),
      header("Roll"),
      header("Student"),
      header("Status"),
      header("Parent"),
      header("WhatsApp"),
      header("Parent alert"),
    ],
  ];

  for (const session of sessions) {
    const marks = [...session.marks].sort((a, b) => a.roll - b.roll);
    for (const mark of marks) {
      const alert = session.alerts.find((item) => item.studentId === mark.studentId);
      registerRows.push([
        { value: excelDate(session.date), type: Date, format: "dd mmm yyyy" },
        textCell(session.className),
        textCell(session.teacher),
        { value: mark.roll, type: Number, align: "center" },
        textCell(mark.name),
        statusCell(mark.status),
        textCell(mark.parentName),
        textCell(formatPhone(mark.parentPhone)),
        textCell(mark.status !== "absent" ? "—" : alert ? "WhatsApp opened" : "Not sent"),
      ]);
    }
  }

  const summarySpan = 8;
  const summaryRows: Row[] = [
    titleRow(`${input.school.name} — daily summary`, summarySpan),
    [
      header("Date"),
      header("Class"),
      header("Teacher"),
      header("Strength"),
      header("Present"),
      header("Absent"),
      header("Late"),
      header("Attendance"),
    ],
  ];

  for (const session of [...sessions].reverse()) {
    const count = tally(session.marks);
    summaryRows.push([
      { value: excelDate(session.date), type: Date, format: "dd mmm yyyy" },
      textCell(session.className),
      textCell(session.teacher),
      { value: count.total, type: Number },
      { value: count.present, type: Number },
      { value: count.absent, type: Number, textColor: count.absent ? CLAY : INK },
      { value: count.late, type: Number },
      { value: count.percent / 100, type: Number, format: "0%" },
    ]);
  }

  const absentSpan = 8;
  const absentRows: Row[] = [
    titleRow(`${input.school.name} — absentees`, absentSpan),
    [
      header("Date"),
      header("Class"),
      header("Roll"),
      header("Student"),
      header("Parent"),
      header("WhatsApp"),
      header("Alert"),
      header("Message"),
    ],
  ];

  for (const session of sessions) {
    for (const mark of session.marks.filter((item) => item.status === "absent")) {
      const alert = session.alerts.find((item) => item.studentId === mark.studentId);
      const message = input.school.messageTemplate
        .replaceAll("{parent}", mark.parentName)
        .replaceAll("{student}", mark.name)
        .replaceAll("{roll}", String(mark.roll))
        .replaceAll("{class}", session.className)
        .replaceAll("{date}", formatLong(session.date))
        .replaceAll("{teacher}", session.teacher)
        .replaceAll("{school}", input.school.name)
        .trim();
      absentRows.push([
        { value: excelDate(session.date), type: Date, format: "dd mmm yyyy" },
        textCell(session.className),
        { value: mark.roll, type: Number },
        textCell(mark.name, { fontWeight: "bold", textColor: CLAY }),
        textCell(mark.parentName),
        textCell(formatPhone(mark.parentPhone)),
        textCell(alert ? "WhatsApp opened" : "Not sent"),
        textCell(message),
      ]);
    }
  }

  if (registerRows.length === 2) {
    registerRows.push([
      textCell("No register has been saved yet."),
      null, null, null, null, null, null, null, null,
    ]);
  }

  const examSpan = 9;
  const examRows: Row[] = [
    titleRow(`${input.school.name} — exam marks`, examSpan),
    [
      header("Date"),
      header("Class"),
      header("Subject"),
      header("Test"),
      header("Roll"),
      header("Student"),
      header("Marks"),
      header("Max Marks"),
      header("Parent WhatsApp"),
    ],
  ];
  for (const exam of input.exams ?? []) {
    const roomStudents = (input.students ?? [])
      .filter((s) => s.classId === exam.classId)
      .sort((a, b) => a.roll - b.roll);
    for (const st of roomStudents) {
      const sc = exam.scores.find((x) => x.studentId === st.id);
      examRows.push([
        { value: excelDate(exam.date), type: Date, format: "dd mmm yyyy" },
        textCell(exam.className),
        textCell(exam.subject),
        textCell(exam.testName),
        { value: st.roll, type: Number, align: "center" },
        textCell(st.name),
        textCell(sc?.marks?.trim() || "—", { align: "center" }),
        textCell(exam.maxMarks, { align: "center" }),
        textCell(sc?.sentAt ? "WhatsApp opened" : "Not sent"),
      ]);
    }
  }
  if (examRows.length === 2) {
    examRows.push([textCell("No exam tests recorded yet."), null, null, null, null, null, null, null, null]);
  }

  const blob = await writeExcelFile(
    [
      {
        data: registerRows,
        sheet: "Register",
        columns: widths([14, 16, 22, 8, 24, 12, 22, 18, 18]),
        stickyRowsCount: 2,
      },
      {
        data: summaryRows,
        sheet: "Daily summary",
        columns: widths([14, 16, 22, 12, 12, 12, 10, 14]),
        stickyRowsCount: 2,
      },
      {
        data: absentRows,
        sheet: "Absentees",
        columns: widths([14, 16, 8, 24, 22, 18, 18, 64]),
        stickyRowsCount: 2,
      },
      {
        data: examRows,
        sheet: "Exam marks",
        columns: widths([14, 14, 16, 20, 8, 22, 12, 12, 18]),
        stickyRowsCount: 2,
      },
    ],
    { fontFamily: "Calibri", fontSize: 11 },
  ).toBlob();

  return blob;
}

const XLSX_MIME = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

export async function deliverWorkbook(
  input: { school: School; classes: ClassRoom[]; sessions: Session[]; exams?: ExamTest[]; students?: Student[] },
  mode: "download" | "share",
  shareText: string,
): Promise<"downloaded" | "shared" | "cancelled"> {
  const blob = await buildWorkbook(input);
  const filename = workbookFilename(input.school.name);
  const file = new File([blob], filename, { type: XLSX_MIME });

  if (mode === "share" && typeof navigator !== "undefined" && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: filename,
        text: shareText,
      });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return "downloaded";
}

export function classMonthlyFilename(className: string, month: string): string {
  const slug = className
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `PPS-NOSRA-${slug || "Class"}-${month}.xlsx`;
}

function shortStatusCell(status: Status | null): Cell {
  if (status === "absent") {
    return { value: "A", fontWeight: "bold", textColor: CLAY, backgroundColor: CLAY_SOFT, align: "center" };
  }
  if (status === "late") {
    return { value: "L", fontStyle: "italic", textColor: INK, backgroundColor: CREAM, align: "center" };
  }
  if (status === "present") {
    return { value: "P", textColor: STAMP, backgroundColor: STAMP_SOFT, align: "center" };
  }
  return { value: "-", textColor: "#8A8175", align: "center" };
}

export async function buildClassMonthlyWorkbook(input: {
  school: School;
  room: ClassRoom;
  students: Student[];
  sessions: Session[];
  holidays?: string[];
  holidayReasons?: Record<string, string>;
  month: string; // YYYY-MM
}): Promise<Blob> {
  const writeExcelFile = (await import("write-excel-file/browser")).default as (
    sheets: {
      data: Row[];
      sheet: string;
      columns: { width: number }[];
      stickyRowsCount: number;
    }[],
    options?: { fontFamily?: string; fontSize?: number },
  ) => { toBlob: () => Promise<Blob> };

  const [yrStr, moStr] = input.month.split("-");
  const year = Number(yrStr) || new Date().getFullYear();
  const monthIdx = Number(moStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(year, monthIdx, 0).getDate();
  const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(
    new Date(year, monthIdx - 1, 1),
  );

  const holidaySet = new Set(input.holidays ?? []);
  const monthSessions = input.sessions.filter(
    (s) => s.classId === input.room.id && s.date.startsWith(input.month),
  );
  const byDay = new Map<number, Session>();
  for (const s of monthSessions) {
    const day = Number(s.date.split("-")[2]);
    if (day >= 1 && day <= daysInMonth) byDay.set(day, s);
  }

  // Previous months' cumulative present days for each student (date < YYYY-MM-01)
  const monthStart = `${input.month}-01`;
  const prevMeetingsByStudent = new Map<string, number>();
  for (const s of input.sessions) {
    if (s.classId !== input.room.id || s.date >= monthStart) continue;
    if (isSundayISO(s.date) || holidaySet.has(s.date)) continue;
    for (const m of s.marks) {
      if (m.status === "present") {
        prevMeetingsByStudent.set(m.studentId, (prevMeetingsByStudent.get(m.studentId) ?? 0) + 2);
      }
    }
  }

  const span = 3 + daysInMonth + 5;
  const headerRow: Row = [header("Roll"), header("SR No."), header("Name of Scholar")];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const iso = `${input.month}-${String(d).padStart(2, "0")}`;
    const isRedDay = isSundayISO(iso) || holidaySet.has(iso);
    headerRow.push({
      value: String(d),
      fontWeight: "bold",
      textColor: PAPER,
      backgroundColor: isRedDay ? CLAY : INK,
      align: "center",
    });
  }
  headerRow.push(
    { value: "In Month", fontWeight: "bold", textColor: PAPER, backgroundColor: STAMP, align: "center" },
    { value: "Last Month", fontWeight: "bold", textColor: PAPER, backgroundColor: INK, align: "center" },
    { value: "Total", fontWeight: "bold", textColor: PAPER, backgroundColor: INK, align: "center" },
    { value: "Absence", fontWeight: "bold", textColor: PAPER, backgroundColor: CLAY, align: "center" },
    { value: "Leave", fontWeight: "bold", textColor: PAPER, backgroundColor: CLAY, align: "center" },
  );

  const rows: Row[] = [
    titleRow(`${input.school.name} — ${input.room.name} (${monthLabel}) | Teacher: ${input.room.teacher}`, span),
    headerRow,
  ];

  const sortedStudents = [...input.students].sort((a, b) => a.roll - b.roll || a.name.localeCompare(b.name));
  const reasons = input.holidayReasons ?? {};
  for (let sIdx = 0; sIdx < sortedStudents.length; sIdx += 1) {
    const stu = sortedStudents[sIdx];
    let presentDays = 0;
    let absentDays = 0;
    let leaveDays = 0;
    let runningMeetings = 0;
    const row: Row = [
      { value: stu.roll, type: Number, align: "center" },
      textCell(stu.srNo || "—", { align: "center" }),
      textCell(stu.name),
    ];
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${input.month}-${String(d).padStart(2, "0")}`;
      if (isSundayISO(iso)) {
        if (sIdx === 0) {
          row.push({
            value: "S\nU\nN\nD\nA\nY",
            fontWeight: "bold",
            textColor: CLAY,
            backgroundColor: CLAY_SOFT,
            align: "center",
            rowSpan: sortedStudents.length,
            wrap: true,
          } as Cell & { rowSpan?: number; wrap?: boolean });
        } else {
          row.push(null);
        }
        continue;
      }
      if (holidaySet.has(iso)) {
        if (sIdx === 0) {
          const text = (reasons[iso] || "HOLIDAY").toUpperCase().split("").join("\n");
          row.push({
            value: text,
            fontWeight: "bold",
            textColor: CLAY,
            backgroundColor: CLAY_SOFT,
            align: "center",
            rowSpan: sortedStudents.length,
            wrap: true,
          } as Cell & { rowSpan?: number; wrap?: boolean });
        } else {
          row.push(null);
        }
        continue;
      }
      const sess = byDay.get(d);
      const mark = sess?.marks.find((m) => m.studentId === stu.id)?.status ?? null;
      if (mark === "present") {
        presentDays += 1;
        const m1 = runningMeetings + 1;
        const m2 = runningMeetings + 2;
        runningMeetings = m2;
        row.push({ value: `${m1},${m2}`, textColor: STAMP, backgroundColor: STAMP_SOFT, align: "center" });
      } else if (mark === "absent") {
        absentDays += 1;
        row.push({ value: "A,A", fontWeight: "bold", textColor: CLAY, backgroundColor: CLAY_SOFT, align: "center" });
      } else if (mark === "leave" || mark === "late") {
        leaveDays += 1;
        row.push({ value: "L,L", fontWeight: "bold", textColor: CLAY, backgroundColor: CLAY_SOFT, align: "center" });
      } else {
        row.push({ value: "-", textColor: "#8A8175", align: "center" });
      }
    }
    const inMonth = presentDays * 2;
    const tillLast = prevMeetingsByStudent.get(stu.id) ?? 0;
    const total = inMonth + tillLast;
    row.push(
      { value: inMonth, type: Number, align: "center", fontWeight: "bold", textColor: STAMP },
      { value: tillLast, type: Number, align: "center" },
      { value: total, type: Number, align: "center", fontWeight: "bold" },
      { value: absentDays, type: Number, align: "center", fontWeight: "bold", textColor: CLAY },
      { value: leaveDays, type: Number, align: "center", fontWeight: "bold", textColor: CLAY },
    );
    rows.push(row);
  }

  const colWidths = [5, 10, 20, ...Array.from({ length: daysInMonth }, () => 5), 9, 10, 7, 8, 7];
  return writeExcelFile(
    [
      {
        data: rows,
        sheet: `${input.room.name} ${input.month}`.slice(0, 31),
        columns: widths(colWidths),
        stickyRowsCount: 2,
      },
    ],
    { fontFamily: "Calibri", fontSize: 10 },
  ).toBlob();
}

export async function deliverClassMonthlyWorkbook(input: {
  school: School;
  room: ClassRoom;
  students: Student[];
  sessions: Session[];
  holidays?: string[];
  holidayReasons?: Record<string, string>;
  month: string;
}): Promise<void> {
  const blob = await buildClassMonthlyWorkbook(input);
  const filename = classMonthlyFilename(input.room.name, input.month);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function deliverStudentRosterWorkbook(input: {
  classes: ClassRoom[];
  students: Student[];
  classId?: string;
}): Promise<void> {
  const writeExcelFile = (await import("write-excel-file/browser")).default as (
    sheets: { data: Row[]; sheet: string; columns?: { width: number }[]; stickyRowsCount?: number }[],
    options?: { fontFamily?: string; fontSize?: number },
  ) => Promise<Blob>;

  const targetClasses = input.classId
    ? input.classes.filter((c) => c.id === input.classId)
    : sortClasses(input.classes);

  const headerRow: Row = [
    header("Class"),
    header("Roll No."),
    header("SR No."),
    header("Student Name"),
    header("Father Name"),
    header("Parent Phone"),
  ];

  const rows: Row[] = [headerRow];
  for (const room of targetClasses) {
    const list = input.students
      .filter((s) => s.classId === room.id)
      .sort((a, b) => a.roll - b.roll || a.name.localeCompare(b.name));
    for (const s of list) {
      rows.push([
        textCell(room.name),
        { value: s.roll, type: Number, align: "center" },
        { value: (s.srNo ?? "").trim(), type: String, align: "center" },
        textCell(s.name),
        textCell(s.parentName ?? ""),
        { value: (s.parentPhone ?? "").trim(), type: String },
      ]);
    }
  }

  const blob = await writeExcelFile(
    [
      {
        data: rows,
        sheet: "Students",
        columns: widths([14, 10, 14, 26, 26, 16]),
        stickyRowsCount: 1,
      },
    ],
    { fontFamily: "Calibri", fontSize: 11 },
  );

  const label = input.classId
    ? (targetClasses[0]?.name ?? "Class").replace(/[^a-zA-Z0-9]+/g, "-")
    : "All-Classes";
  const filename = `PPS-NOSRA-Students-${label}-${todayISO()}.xlsx`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
