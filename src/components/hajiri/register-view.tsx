import { useEffect, useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarDays, Download, Printer } from "lucide-react";
import {
  draftFromStudents,
  formatLong,
  formatPhone,
  formatTime,
  isSamplePhone,
  isSundayISO,
  sameStatuses,
  sessionKey,
  studentsInClass,
  tally,
  todayISO,
  type DraftMark,
  type Status,
} from "@/lib/hajiri/data";
import { deliverClassMonthlyWorkbook } from "@/lib/hajiri/excel";
import { useHajiri } from "@/lib/hajiri/store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/hajiri/ui";

const STATUSES: { value: Status; label: string }[] = [
  { value: "present", label: "Present" },
  { value: "absent", label: "Absent" },
  { value: "leave", label: "Leave" },
];

function loadMarks(classId: string, date: string): DraftMark[] {
  const state = useHajiri.getState();
  const students = studentsInClass(state.students, classId);
  const key = sessionKey(classId, date);
  const draft = state.drafts[key];
  const session = state.sessions.find((item) => item.id === key);
  return draftFromStudents(students, draft ?? session?.marks);
}

export function RegisterView() {
  const school = useHajiri((state) => state.school);
  const allClasses = useHajiri((state) => state.classes);
  const currentUser = useHajiri((state) => state.currentUser);
  const classes = useMemo(() => {
    if (!currentUser || currentUser.isPrincipal) return allClasses;
    const allowed = new Set(currentUser.assignedClassIds ?? []);
    return allClasses.filter((c) => allowed.has(c.id));
  }, [allClasses, currentUser]);

  const students = useHajiri((state) => state.students);
  const sessions = useHajiri((state) => state.sessions);
  const holidays = useHajiri((state) => state.holidays ?? []);
  const holidayReasons = useHajiri((state) => state.holidayReasons ?? {});
  const setDraft = useHajiri((state) => state.setDraft);
  const saveSession = useHajiri((state) => state.saveSession);

  const [classId, setClassId] = useState(() => {
    const st = useHajiri.getState();
    if (!st.currentUser || st.currentUser.isPrincipal) return st.classes[0]?.id ?? "";
    const allowed = new Set(st.currentUser.assignedClassIds ?? []);
    return st.classes.find((c) => allowed.has(c.id))?.id ?? "";
  });
  const [date, setDate] = useState(() => todayISO());
  const [viewMode, setViewMode] = useState<"daily" | "monthly">("daily");
  const [month, setMonth] = useState(() => todayISO().slice(0, 7));
  const [downloading, setDownloading] = useState(false);
  const [marks, setMarks] = useState<DraftMark[]>(() =>
    classId ? loadMarks(classId, todayISO()) : [],
  );

  useEffect(() => {
    if (classes.length > 0 && !classes.some((c) => c.id === classId)) {
      setClassId(classes[0].id);
    } else if (classes.length === 0 && classId) {
      setClassId("");
    }
  }, [classes, classId]);

  const studentSignature = useMemo(
    () =>
      students
        .filter((student) => student.classId === classId)
        .map((student) => `${student.id}:${student.roll}`)
        .sort()
        .join("|"),
    [students, classId],
  );

  useEffect(() => {
    if (!classId) return;
    setMarks(loadMarks(classId, date));
  }, [classId, date, studentSignature]);

  const room = classes.find((item) => item.id === classId) ?? null;
  const roomStudents = useMemo(
    () => (classId ? studentsInClass(students, classId) : []),
    [students, classId],
  );
  const session = sessions.find((item) => item.id === sessionKey(classId, date));
  const savedDraft = session ? draftFromStudents(roomStudents, session.marks) : null;
  const clean = savedDraft ? sameStatuses(marks, savedDraft) : false;
  const count = tally(marks);
  const today = todayISO();

  const isSunday = isSundayISO(date);
  const isSchoolHoliday = holidays.includes(date);
  const isNonWorkingDay = isSunday || isSchoolHoliday;

  const [yrStr, moStr] = month.split("-");
  const yr = Number(yrStr) || new Date().getFullYear();
  const mo = Number(moStr) || new Date().getMonth() + 1;
  const daysInMonth = new Date(yearOr(yr), mo, 0).getDate();
  const dayNumbers = useMemo(
    () => Array.from({ length: daysInMonth }, (_, i) => i + 1),
    [daysInMonth],
  );
  const monthLabel = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(new Date(yr, mo - 1, 1));

  const holidaySet = useMemo(() => new Set(holidays), [holidays]);

  const monthSessionsByDay = useMemo(() => {
    const map = new Map<number, (typeof sessions)[number]>();
    for (const s of sessions) {
      if (s.classId === classId && s.date.startsWith(month)) {
        const d = Number(s.date.split("-")[2]);
        if (d >= 1 && d <= daysInMonth) map.set(d, s);
      }
    }
    return map;
  }, [sessions, classId, month, daysInMonth]);

  // Previous months cumulative meetings (1 day = 2 meetings)
  const prevMeetingsByStudent = useMemo(() => {
    const monthStart = `${month}-01`;
    const map = new Map<string, number>();
    for (const s of sessions) {
      if (s.classId !== classId || s.date >= monthStart) continue;
      if (isSundayISO(s.date) || holidaySet.has(s.date)) continue;
      for (const m of s.marks) {
        if (m.status === "present") {
          map.set(m.studentId, (map.get(m.studentId) ?? 0) + 2);
        }
      }
    }
    return map;
  }, [sessions, classId, month, holidaySet]);

  function yearOr(n: number) {
    return n || new Date().getFullYear();
  }

  function apply(next: DraftMark[]) {
    setMarks(next);
    if (classId) setDraft(classId, date, next);
  }

  function setStatus(studentId: string, status: Status) {
    apply(marks.map((mark) => (mark.studentId === studentId ? { ...mark, status } : mark)));
  }

  async function handleMonthlyExcel() {
    if (!room) return;
    setDownloading(true);
    try {
      await deliverClassMonthlyWorkbook({
        school,
        room,
        students: roomStudents,
        sessions,
        holidays,
        holidayReasons,
        month,
      });
    } finally {
      setDownloading(false);
    }
  }

  if (!room) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-8 md:px-8">
        <h1 className="text-3xl">
          {currentUser && !currentUser.isPrincipal ? "No class assigned" : "No classes yet"}
        </h1>
        <p className="mt-2 text-muted">
          {currentUser && !currentUser.isPrincipal
            ? "Please ask the Principal to assign your class in Staff Login Codes."
            : "Add a class and its students before marking attendance."}
        </p>
      </section>
    );
  }

  return (
    <div className="mx-auto grid max-w-6xl gap-4 px-4 py-5 print:block print:max-w-none print:p-0 md:grid-cols-[13rem_1fr] md:px-8">
      <div className="flex gap-2 overflow-x-auto pb-1 print:hidden md:flex-col md:overflow-visible">
        {classes.map((item) => {
          const saved = sessions.find((sessionItem) => sessionItem.id === sessionKey(item.id, date));
          const active = item.id === classId;
          let label = isNonWorkingDay ? "Leave / Holiday" : date === today ? "Needs marking" : "Not marked";
          if (!isNonWorkingDay && saved) {
            const stats = tally(saved.marks);
            label =
              stats.absent === 0 && stats.leave === 0
                ? "All present"
                : [stats.absent ? `${stats.absent} absent` : "", stats.leave ? `${stats.leave} leave` : ""]
                    .filter(Boolean)
                    .join(" · ");
          }
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setClassId(item.id)}
              className={cn(
                "min-h-11 shrink-0 rounded-card border px-3 py-2 text-left md:w-full",
                active ? "border-navy bg-navy text-page" : "border-line bg-page text-ink",
              )}
            >
              <span className="block text-sm font-semibold">{item.name}</span>
              <span className={cn("block text-xs", active ? "text-page/75" : "text-muted")}>{label}</span>
            </button>
          );
        })}
      </div>

      <section className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="inline-flex rounded-full border border-line bg-page p-1">
            <button
              type="button"
              onClick={() => setViewMode("daily")}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                viewMode === "daily" ? "bg-navy text-page" : "text-muted hover:text-ink",
              )}
            >
              Daily Register
            </button>
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                viewMode === "monthly" ? "bg-navy text-page" : "text-muted hover:text-ink",
              )}
            >
              <CalendarDays className="size-4" aria-hidden="true" />
              Monthly Register (Excel &amp; Print)
            </button>
          </div>
        </div>

        {viewMode === "daily" ? (
          <>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-sm text-muted">Class register · {formatLong(date)}</p>
                <h1 className="mt-1 text-3xl">{room.name}</h1>
                <p className="mt-1 text-sm text-muted">
                  {room.teacher} · {roomStudents.length}{" "}
                  {roomStudents.length === 1 ? "student" : "students"}
                </p>
              </div>
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-muted">Date</span>
                <input
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value || today)}
                  className="h-11 rounded-lg border border-line bg-page px-3 text-base text-ink outline-none focus:border-stamp"
                />
              </label>
            </div>

            {isNonWorkingDay ? (
              <div className="mt-4 rounded-card border border-clay/40 bg-clay-soft p-4">
                <p className="font-semibold text-clay">
                  {isSunday
                    ? "SUNDAY — Automatic Holiday / Leave"
                    : `School Leave: ${holidayReasons[date] || "HOLIDAY"}`}
                </p>
                <p className="mt-1 text-sm text-ink">
                  Is din kisi staff ko attendance bharne ki zaroorat nahi hai. Monthly Excel aur PDF
                  mein sabhi bacchon ki Leave automatic save ho chuki hai.
                </p>
              </div>
            ) : (
              <p className="mt-4 text-sm text-muted">
                Everyone starts present. Tap Absent or Leave where needed, then save.
              </p>
            )}

            {roomStudents.length === 0 ? (
              <p className="mt-6 rounded-card border border-line bg-page px-4 py-6 text-muted">
                This class has no students yet.{" "}
                <Link to="/students" className="font-semibold text-stamp">
                  Add them
                </Link>
                .
              </p>
            ) : (
              <ul className="mt-4 overflow-hidden rounded-card border border-line">
                {roomStudents.map((student) => {
                  const rawStatus =
                    marks.find((mark) => mark.studentId === student.id)?.status ?? "present";
                  const status: Status = isNonWorkingDay
                    ? "leave"
                    : rawStatus === "late"
                      ? "leave"
                      : rawStatus;
                  return (
                    <li
                      key={student.id}
                      className={cn(
                        "border-b border-l-4 border-line bg-page last:border-b-0",
                        status === "absent" || status === "leave"
                          ? "border-l-clay bg-clay-soft"
                          : "border-l-page",
                      )}
                    >
                      <div className="flex items-start gap-3 px-4 pt-3">
                        <span className="w-8 font-display text-xl text-muted tabular-nums">
                          {student.roll}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-ink">{student.name}</p>
                          <p className="text-sm text-muted">
                            {student.parentName} · {formatPhone(student.parentPhone)}
                            {isSamplePhone(student.parentPhone) ? " · sample" : ""}
                          </p>
                        </div>
                      </div>
                      <div
                        className="grid grid-cols-3 gap-2 px-4 py-3"
                        role="group"
                        aria-label={`Attendance for ${student.name}`}
                      >
                        {STATUSES.map((option) => {
                          const on = status === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              disabled={isNonWorkingDay}
                              aria-pressed={on}
                              onClick={() => setStatus(student.id, option.value)}
                              className={cn(
                                "min-h-11 rounded-full text-sm font-semibold transition-colors duration-200",
                                on && option.value === "present" && "bg-stamp text-page",
                                on &&
                                  (option.value === "absent" || option.value === "leave") &&
                                  "bg-clay text-page",
                                !on && "border border-line bg-paper text-ink",
                              )}
                            >
                              {option.label}
                            </button>
                          );
                        })}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {!isNonWorkingDay ? (
              <div className="sticky bottom-20 z-20 mt-4 rounded-card border border-line bg-page p-3 md:bottom-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm tabular-nums" aria-live="polite">
                    <span className="font-semibold text-stamp">{count.present} present</span>
                    <span className="text-muted"> · </span>
                    <span className="font-semibold text-clay">{count.absent} absent</span>
                    <span className="text-muted"> · </span>
                    <span className="font-semibold text-clay">{count.leave} leave</span>
                    {session && clean ? (
                      <span className="text-muted"> · saved {formatTime(session.savedAt)}</span>
                    ) : session ? (
                      <span className="text-muted"> · unsaved changes</span>
                    ) : (
                      <span className="text-muted"> · not saved</span>
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        apply(
                          roomStudents.map((student) => ({
                            studentId: student.id,
                            status: "present",
                          })),
                        )
                      }
                      disabled={
                        roomStudents.length === 0 || marks.every((mark) => mark.status === "present")
                      }
                    >
                      All present
                    </Button>
                    <Button
                      onClick={() => saveSession(classId, date, marks)}
                      disabled={roomStudents.length === 0 || clean}
                    >
                      {clean ? "Register saved" : session ? "Update register" : "Save register"}
                    </Button>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          <div>
            <div className="flex flex-wrap items-end justify-between gap-3 print:mb-1.5">
              <div className="flex items-center gap-3">
                <img
                  src="/pps-logo.jpg"
                  alt="PPS NOSRA Logo"
                  className="hidden size-10 rounded-full border border-line object-cover print:block"
                />
                <div>
                  <p className="text-sm text-muted print:text-xs">
                    {school.name} · Attendance Register
                  </p>
                  <h1 className="mt-1 text-2xl print:mt-0 print:text-base sm:text-3xl">
                    {room.name} — {monthLabel}
                  </h1>
                  <p className="mt-0.5 text-sm text-muted print:text-[10px]">
                    Teacher: {room.teacher} · {roomStudents.length} students · 1 Day = 1,2 meetings
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-end gap-2 print:hidden">
                <label className="block">
                  <span className="mb-1 block text-xs font-semibold text-muted">Month</span>
                  <input
                    type="month"
                    value={month}
                    onChange={(e) => setMonth(e.target.value || today.slice(0, 7))}
                    className="h-11 rounded-lg border border-line bg-page px-3 text-sm text-ink outline-none focus:border-stamp"
                  />
                </label>
                <Button onClick={handleMonthlyExcel} disabled={downloading || roomStudents.length === 0}>
                  <Download className="size-4" aria-hidden="true" />
                  {downloading ? "Preparing..." : "Monthly Excel"}
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => window.print()}
                  disabled={roomStudents.length === 0}
                >
                  <Printer className="size-4" aria-hidden="true" />
                  Print / Save PDF
                </Button>
              </div>
            </div>

            {roomStudents.length === 0 ? (
              <p className="mt-6 rounded-card border border-line bg-page px-4 py-6 text-muted">
                No students in this class yet.
              </p>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-card border border-line bg-page print:mt-1 print:overflow-visible print:rounded-none">
                <table className="print-register-table w-full border-collapse text-left text-[11px]">
                  <thead className="bg-paper text-muted">
                    <tr>
                      <th className="sticky left-0 z-10 border-b border-r border-line bg-paper px-1.5 py-1.5 font-semibold">
                        Roll
                      </th>
                      <th className="sticky left-8 z-10 border-b border-r border-line bg-paper px-1.5 py-1.5 font-semibold">
                        SR No.
                      </th>
                      <th className="sticky left-20 z-10 min-w-28 border-b border-r border-line bg-paper px-1.5 py-1.5 font-semibold">
                        Name of Scholar
                      </th>
                      {dayNumbers.map((d) => {
                        const iso = `${month}-${String(d).padStart(2, "0")}`;
                        const isRedDay = isSundayISO(iso) || holidaySet.has(iso);
                        return (
                          <th
                            key={d}
                            className={cn(
                              "border-b border-r border-line px-1 py-1.5 text-center font-semibold tabular-nums",
                              isRedDay && "bg-clay-soft text-clay",
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setDate(iso);
                                setViewMode("daily");
                              }}
                              title={`Open ${iso}`}
                              className="hover:underline"
                            >
                              {d}
                            </button>
                          </th>
                        );
                      })}
                      <th className="border-b border-r border-line px-1.5 py-1.5 text-center font-semibold text-stamp">
                        In Month
                      </th>
                      <th className="border-b border-r border-line px-1.5 py-1.5 text-center font-semibold">
                        Last Month
                      </th>
                      <th className="border-b border-r border-line px-1.5 py-1.5 text-center font-semibold">
                        Total
                      </th>
                      <th className="border-b border-r border-line px-1.5 py-1.5 text-center font-semibold text-clay">
                        Abs
                      </th>
                      <th className="border-b border-line px-1.5 py-1.5 text-center font-semibold text-clay">
                        Leave
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {roomStudents.map((stu, rowIdx) => {
                      let presentDays = 0;
                      let absentDays = 0;
                      let leaveDays = 0;
                      let runningMeetings = 0;
                      const cells = dayNumbers.map((d) => {
                        const iso = `${month}-${String(d).padStart(2, "0")}`;
                        if (isSundayISO(iso)) {
                          return {
                            d,
                            kind: "merged-red" as const,
                            verticalText: "SUNDAY",
                            renderMerged: rowIdx === 0,
                          };
                        }
                        if (holidaySet.has(iso)) {
                          return {
                            d,
                            kind: "merged-red" as const,
                            verticalText: (holidayReasons[iso] || "HOLIDAY").toUpperCase(),
                            renderMerged: rowIdx === 0,
                          };
                        }
                        const sess = monthSessionsByDay.get(d);
                        const st = sess?.marks.find((m) => m.studentId === stu.id)?.status ?? null;
                        if (st === "present") {
                          presentDays += 1;
                          const m1 = runningMeetings + 1;
                          const m2 = runningMeetings + 2;
                          runningMeetings = m2;
                          return { d, label: `${m1},${m2}`, kind: "present" as const };
                        }
                        if (st === "absent") {
                          absentDays += 1;
                          return { d, label: "A,A", kind: "red" as const };
                        }
                        if (st === "leave" || st === "late") {
                          leaveDays += 1;
                          return { d, label: "L,L", kind: "red" as const };
                        }
                        return { d, label: "·", kind: "empty" as const };
                      });
                      const inMonth = presentDays * 2;
                      const tillLast = prevMeetingsByStudent.get(stu.id) ?? 0;
                      const total = inMonth + tillLast;
                      return (
                        <tr key={stu.id} className="border-b border-line last:border-b-0">
                          <td className="sticky left-0 z-10 border-r border-line bg-page px-1.5 py-1 font-semibold tabular-nums">
                            {stu.roll}
                          </td>
                          <td className="sticky left-8 z-10 border-r border-line bg-page px-1.5 py-1 text-muted tabular-nums whitespace-nowrap">
                            {stu.srNo || "—"}
                          </td>
                          <td className="sticky left-20 z-10 border-r border-line bg-page px-1.5 py-1 font-medium whitespace-nowrap">
                            {stu.name}
                          </td>
                          {cells.map((cell) => {
                            if (cell.kind === "merged-red") {
                              if (!cell.renderMerged) return null;
                              return (
                                <td
                                  key={cell.d}
                                  rowSpan={roomStudents.length}
                                  className="border-r border-line bg-clay-soft px-0.5 py-1 text-center align-middle font-bold tracking-wider text-clay"
                                >
                                  <span
                                    style={{
                                      writingMode: "vertical-rl",
                                      transform: "rotate(180deg)",
                                      display: "inline-block",
                                      whiteSpace: "nowrap",
                                    }}
                                  >
                                    {cell.verticalText}
                                  </span>
                                </td>
                              );
                            }
                            return (
                              <td
                                key={cell.d}
                                className={cn(
                                  "border-r border-line px-0.5 py-1 text-center font-semibold whitespace-nowrap tabular-nums",
                                  cell.kind === "present" && "bg-stamp-soft/50 text-stamp",
                                  cell.kind === "red" && "bg-clay-soft text-clay",
                                  cell.kind === "empty" && "text-muted/40",
                                )}
                              >
                                {cell.label}
                              </td>
                            );
                          })}
                          <td className="border-r border-line px-1.5 py-1 text-center font-semibold text-stamp tabular-nums">
                            {inMonth}
                          </td>
                          <td className="border-r border-line px-1.5 py-1 text-center tabular-nums">
                            {tillLast}
                          </td>
                          <td className="border-r border-line px-1.5 py-1 text-center font-bold tabular-nums">
                            {total}
                          </td>
                          <td className="border-r border-line px-1.5 py-1 text-center font-semibold text-clay tabular-nums">
                            {absentDays}
                          </td>
                          <td className="px-1.5 py-1 text-center font-semibold text-clay tabular-nums">
                            {leaveDays}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
