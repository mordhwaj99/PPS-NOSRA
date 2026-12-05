import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Printer } from "lucide-react";
import {
  DEFAULT_SUBJECTS,
  formatHindiDate,
  formatPhone,
  isSamplePhone,
  studentsInClass,
  subjectsForClass,
  todayISO,
} from "@/lib/hajiri/data";
import { useHajiri } from "@/lib/hajiri/store";
import { cn } from "@/lib/utils";
import { Button, Field, inputClass } from "@/components/hajiri/ui";

export function HalfYearlyView() {
  const school = useHajiri((state) => state.school);
  const classes = useHajiri((state) => state.classes);
  const students = useHajiri((state) => state.students);
  const halfYearly = useHajiri((state) => state.halfYearly ?? []);
  const currentUser = useHajiri((state) => state.currentUser);
  const setHalfYearlyMax = useHajiri((state) => state.setHalfYearlyMax);
  const setHalfYearlyHasPractical = useHajiri((state) => state.setHalfYearlyHasPractical);
  const setHalfYearlyScore = useHajiri((state) => state.setHalfYearlyScore);

  const isPrincipal = Boolean(currentUser?.isPrincipal);
  const [tab, setTab] = useState<"entry" | "record">("entry");
  const [classId, setClassId] = useState(() => classes[0]?.id ?? "");
  const selectedRoom = classes.find((c) => c.id === classId) ?? classes[0];
  const classSubjects = subjectsForClass(selectedRoom);
  const [subject, setSubject] = useState(() => classSubjects[0] ?? DEFAULT_SUBJECTS[0]);

  const roomStudents = useMemo(
    () => (selectedRoom ? studentsInClass(students, selectedRoom.id) : []),
    [students, selectedRoom],
  );

  const activeEntry = halfYearly.find(
    (h) => h.classId === (selectedRoom?.id ?? "") && h.subject === subject,
  );
  const maxMarks = activeEntry?.maxMarks ?? "100";
  const hasPractical = activeEntry?.hasPractical ?? true;

  const enteredCount = roomStudents.filter((stu) => {
    const sc = activeEntry?.scores.find((s) => s.studentId === stu.id);
    return Boolean(sc && (sc.theory.trim() !== "" || (hasPractical && sc.practical.trim() !== "")));
  }).length;

  // Split students into pages of 17 for consolidated A4 landscape Print Exam Record
  const studentPages = useMemo(() => {
    const pages: (typeof roomStudents)[] = [];
    for (let i = 0; i < roomStudents.length; i += 17) {
      pages.push(roomStudents.slice(i, i + 17));
    }
    if (pages.length === 0) pages.push([]);
    return pages;
  }, [roomStudents]);

  return (
    <section className="mx-auto max-w-5xl px-4 py-5 print:max-w-none print:p-0 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <p className="text-sm text-muted">Half Yearly Exam</p>
          <h1 className="mt-1 text-3xl">Half Yearly Marks</h1>
        </div>
        {isPrincipal ? (
          <div className="inline-flex rounded-full border border-line bg-page p-1">
            <button
              type="button"
              onClick={() => setTab("entry")}
              className={cn(
                "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                tab === "entry" ? "bg-navy text-page" : "text-muted hover:text-ink",
              )}
            >
              Enter Marks
            </button>
            <button
              type="button"
              onClick={() => setTab("record")}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
                tab === "record" ? "bg-navy text-page" : "text-muted hover:text-ink",
              )}
            >
              <Printer className="size-4" aria-hidden="true" />
              Print Exam Record
            </button>
          </div>
        ) : null}
      </div>

      {isPrincipal && tab === "record" ? (
        <div className="mt-4">
          <div className="flex flex-wrap items-end justify-between gap-3 rounded-card border border-line bg-page p-4 print:hidden">
            <div className="min-w-52">
              <Field label="Select Class to Print">
                <select
                  className={inputClass}
                  value={selectedRoom?.id ?? ""}
                  onChange={(e) => setClassId(e.target.value)}
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-xs text-muted">
                {roomStudents.length} students · {studentPages.length} A4 Landscape{" "}
                {studentPages.length === 1 ? "page" : "pages"} (17/page)
              </p>
              <Button variant="navy" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print Exam Record (A4 Landscape)
              </Button>
            </div>
          </div>

          <div className="mt-4 space-y-6 print:mt-0 print:space-y-0">
            {studentPages.map((pageStudents, pageIdx) => {
              const isLastPage = pageIdx === studentPages.length - 1;
              return (
                <div
                  key={pageIdx}
                  className={cn(
                    "overflow-x-auto rounded-card border border-line bg-white p-4 text-black print:flex print:min-h-[194mm] print:flex-col print:justify-between print:overflow-visible print:rounded-none print:border-0 print:p-0",
                    !isLastPage && "print-page-break",
                  )}
                >
                  <div className="flex items-center gap-3 border-b border-black/30 pb-2">
                    <img
                      src="/pps-logo.jpg"
                      alt="PPS NOSRA Logo"
                      className="size-12 shrink-0 rounded-full border border-black/20 object-cover"
                    />
                    <div className="flex-1 text-center">
                      <p className="text-base font-bold">
                        {school.name || "प्रज्ञा पब्लिक उच्च प्राथमिक विद्यालय, नोदरा"}
                      </p>
                      <p className="text-xs font-semibold">
                        अर्द्धवार्षिक समेकित परीक्षा परिणाम सत्र 2026-27
                      </p>
                    </div>
                  </div>

                  <div className="mt-1.5 flex items-center justify-between text-xs font-semibold">
                    <span>कक्षा: {selectedRoom?.name ?? ""}</span>
                    <span>
                      दिनांक: {formatHindiDate(todayISO())} (पृष्ठ {pageIdx + 1}/{studentPages.length})
                    </span>
                  </div>

                  <table className="consolidated-sheet-table mt-2 w-full flex-1 border-collapse border border-black text-center text-[11px]">
                    <thead>
                      <tr className="bg-[#f4efe6]">
                        <th rowSpan={2} className="border border-black px-1 py-1 font-bold">
                          क्र.सं.
                        </th>
                        <th rowSpan={2} className="border border-black px-1 py-1 font-bold">
                          SR No.
                        </th>
                        <th rowSpan={2} className="border border-black px-1 py-1 font-bold">
                          नामांक
                        </th>
                        <th rowSpan={2} className="min-w-28 border border-black px-1.5 py-1 text-left font-bold">
                          नाम
                        </th>
                        <th rowSpan={2} className="min-w-28 border border-black px-1.5 py-1 text-left font-bold">
                          पिता का नाम
                        </th>
                        {classSubjects.map((sub) => (
                          <th key={sub} colSpan={3} className="border border-black px-1 py-1 font-bold">
                            {sub}
                          </th>
                        ))}
                        <th rowSpan={2} className="border border-black px-1.5 py-1 font-bold">
                          योग
                        </th>
                      </tr>
                      <tr className="bg-[#f4efe6]">
                        {classSubjects.map((sub) => (
                          <>
                            <th key={`${sub}-t`} className="border border-black px-1 py-0.5 font-semibold">
                              लि
                            </th>
                            <th key={`${sub}-p`} className="border border-black px-1 py-0.5 font-semibold">
                              मौ
                            </th>
                            <th key={`${sub}-tot`} className="border border-black px-1 py-0.5 font-semibold">
                              यो
                            </th>
                          </>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: 17 }, (_, rowIdx) => {
                        const stu = pageStudents[rowIdx] ?? null;
                        const serial = pageIdx * 17 + rowIdx + 1;
                        let grandObtained = 0;
                        let anyEntered = false;
                        return (
                          <tr key={stu?.id ?? `empty-${rowIdx}`}>
                            <td className="border border-black px-1 py-2 tabular-nums">
                              {stu ? serial : ""}
                            </td>
                            <td className="border border-black px-1 py-2 tabular-nums">
                              {stu ? stu.srNo || "—" : ""}
                            </td>
                            <td className="border border-black px-1 py-2 tabular-nums">
                              {stu ? stu.roll : ""}
                            </td>
                            <td className="border border-black px-1.5 py-2 text-left font-medium whitespace-nowrap">
                              {stu ? stu.name : "\u00A0"}
                            </td>
                            <td className="border border-black px-1.5 py-2 text-left whitespace-nowrap">
                              {stu ? stu.parentName : "\u00A0"}
                            </td>
                            {classSubjects.map((sub) => {
                              if (!stu) {
                                return (
                                  <>
                                    <td key={`${sub}-t`} className="border border-black px-1 py-1" />
                                    <td key={`${sub}-p`} className="border border-black px-1 py-1" />
                                    <td key={`${sub}-tot`} className="border border-black px-1 py-1" />
                                  </>
                                );
                              }
                              const rec = halfYearly.find(
                                (h) => h.classId === selectedRoom?.id && h.subject === sub,
                              );
                              const sc = rec?.scores.find((s) => s.studentId === stu.id);
                              const tRaw = sc?.theory?.trim() ?? "";
                              const pRaw = rec?.hasPractical === false ? "" : (sc?.practical?.trim() ?? "");
                              const hasSub = tRaw !== "" || pRaw !== "";
                              const subTotal = hasSub
                                ? (Number(tRaw || 0) || 0) + (Number(pRaw || 0) || 0)
                                : null;
                              if (subTotal !== null) {
                                grandObtained += subTotal;
                                anyEntered = true;
                              }
                              return (
                                <>
                                  <td key={`${sub}-t`} className="border border-black px-1 py-1 tabular-nums">
                                    {tRaw}
                                  </td>
                                  <td key={`${sub}-p`} className="border border-black px-1 py-1 tabular-nums">
                                    {pRaw}
                                  </td>
                                  <td key={`${sub}-tot`} className="border border-black px-1 py-1 font-semibold tabular-nums">
                                    {subTotal !== null ? subTotal : ""}
                                  </td>
                                </>
                              );
                            })}
                            <td className="border border-black px-1.5 py-1 font-bold tabular-nums">
                              {stu && anyEntered ? grandObtained : ""}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  <div className="mt-6 flex items-center justify-between px-4 text-xs font-semibold">
                    <span>हस्ताक्षर कक्षाध्यापक</span>
                    <span>हस्ताक्षर परीक्षा प्रभारी</span>
                    <span>हस्ताक्षर प्रधानाचार्य</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <>
          {/* Step 1: Select Class, Subject & Maximum Marks */}
          <div className="mt-4 grid gap-3 rounded-card border border-line bg-page p-4 sm:grid-cols-3">
            <Field label="Select Class">
              <select
                className={inputClass}
                value={selectedRoom?.id ?? ""}
                onChange={(e) => {
                  const nextCid = e.target.value;
                  setClassId(nextCid);
                  const nextSubs = subjectsForClass(classes.find((c) => c.id === nextCid));
                  if (!nextSubs.includes(subject)) setSubject(nextSubs[0] ?? DEFAULT_SUBJECTS[0]);
                }}
              >
                {classes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Select Subject">
              <select
                className={inputClass}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
              >
                {classSubjects.map((sub) => (
                  <option key={sub} value={sub}>
                    {sub}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Maximum Marks">
              <input
                type="text"
                inputMode="decimal"
                className={inputClass}
                placeholder="e.g. 100"
                value={maxMarks}
                onChange={(e) =>
                  selectedRoom && setHalfYearlyMax(selectedRoom.id, subject, e.target.value)
                }
              />
            </Field>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 sm:col-span-3">
              <span className="text-sm font-semibold text-ink">
                Practical / Oral Marks
              </span>
              <button
                type="button"
                aria-pressed={hasPractical}
                onClick={() =>
                  selectedRoom && setHalfYearlyHasPractical(selectedRoom.id, subject, !hasPractical)
                }
                className={
                  hasPractical
                    ? "min-h-10 rounded-full bg-stamp px-4 text-xs font-semibold text-page"
                    : "min-h-10 rounded-full border border-line bg-paper px-4 text-xs font-semibold text-muted"
                }
              >
                {hasPractical ? "Practical: ON (Click to Remove)" : "Practical: OFF (Click to Add)"}
              </button>
            </div>
          </div>

          {selectedRoom ? (
            <div className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-page p-4">
                <div>
                  <p className="text-xs font-semibold text-muted">
                    {selectedRoom.name} · {subject} · {enteredCount} / {roomStudents.length} entered
                  </p>
                  <h2 className="mt-0.5 text-2xl">
                    Half Yearly Exam{" "}
                    <span className="text-base font-normal text-muted">(Max: {maxMarks})</span>
                  </h2>
                </div>
              </div>

              {roomStudents.length === 0 ? (
                <p className="mt-4 rounded-card border border-line bg-page p-4 text-sm text-muted">
                  No students in this class yet.{" "}
                  <Link to="/students" className="font-semibold text-stamp">
                    Add students
                  </Link>
                  .
                </p>
              ) : (
                <ul className="mt-4 overflow-hidden rounded-card border border-line bg-page">
                  {roomStudents.map((student) => {
                    const sc = activeEntry?.scores.find((s) => s.studentId === student.id);
                    const theory = sc?.theory ?? "";
                    const practical = sc?.practical ?? "";
                    const hasAny = theory.trim() !== "" || (hasPractical && practical.trim() !== "");
                    const total = hasAny
                      ? (Number(theory || 0) || 0) + (hasPractical ? Number(practical || 0) || 0 : 0)
                      : null;

                    return (
                      <li
                        key={student.id}
                        className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="w-7 font-display text-xl text-muted tabular-nums">
                            {student.roll}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-ink">
                              {student.name}
                              {student.srNo ? (
                                <span className="ml-1.5 rounded bg-paper px-1.5 py-0.5 text-xs font-normal text-muted">
                                  SR: {student.srNo}
                                </span>
                              ) : null}
                            </p>
                            <p className="text-xs text-muted">
                              {student.parentName} · {formatPhone(student.parentPhone)}
                              {isSamplePhone(student.parentPhone) ? " · sample" : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <label className="flex min-h-11 w-28 items-center gap-1 rounded-full border border-line bg-paper px-3">
                            <span className="text-xs text-muted">T</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              aria-label={`Theory marks for ${student.name}`}
                              placeholder="Theory"
                              value={theory}
                              onChange={(event) =>
                                setHalfYearlyScore(selectedRoom.id, subject, student.id, {
                                  theory: event.target.value,
                                })
                              }
                              className="w-full bg-transparent text-sm font-semibold text-ink outline-none"
                            />
                          </label>
                          {hasPractical ? (
                            <label className="flex min-h-11 w-28 items-center gap-1 rounded-full border border-line bg-paper px-3">
                              <span className="text-xs text-muted">P</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                aria-label={`Practical marks for ${student.name}`}
                                placeholder="Practical"
                                value={practical}
                                onChange={(event) =>
                                  setHalfYearlyScore(selectedRoom.id, subject, student.id, {
                                    practical: event.target.value,
                                  })
                                }
                                className="w-full bg-transparent text-sm font-semibold text-ink outline-none"
                              />
                            </label>
                          ) : null}
                          <span className="min-w-16 text-right text-sm font-bold text-stamp tabular-nums">
                            {total !== null ? `${total}/${maxMarks}` : `—/${maxMarks}`}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
