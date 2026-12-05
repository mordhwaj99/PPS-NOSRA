import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { History, MessageCircle, Plus, Printer, Trash2 } from "lucide-react";
import {
  DEFAULT_SUBJECTS,
  subjectsForClass,
  examMarksMessage,
  examPrincipalDigest,
  formatLong,
  formatPhone,
  formatScore,
  isSamplePhone,
  studentsInClass,
  todayISO,
  whatsAppUrl,
} from "@/lib/hajiri/data";
import { canEditExam, canViewExam, useHajiri } from "@/lib/hajiri/store";
import { Button, Field, inputClass } from "@/components/hajiri/ui";
import { cn } from "@/lib/utils";

export function ExamsView() {
  const school = useHajiri((state) => state.school);
  const classes = useHajiri((state) => state.classes);
  const students = useHajiri((state) => state.students);
  const exams = useHajiri((state) => state.exams ?? []);
  const addExamTest = useHajiri((state) => state.addExamTest);
  const setExamScore = useHajiri((state) => state.setExamScore);
  const markExamSent = useHajiri((state) => state.markExamSent);
  const removeExamTest = useHajiri((state) => state.removeExamTest);
  const pushToServer = useHajiri((state) => state.pushToServer);
  const currentUser = useHajiri((state) => state.currentUser);

  const [classId, setClassId] = useState(() => classes[0]?.id ?? "");
  const [subject, setSubject] = useState(() => subjectsForClass(classes[0])[0] ?? DEFAULT_SUBJECTS[0]);
  const [showAddForm, setShowAddForm] = useState(false);
  const [testName, setTestName] = useState("");
  const [maxMarks, setMaxMarks] = useState("20");
  const [testDate, setTestDate] = useState(() => todayISO());
  const [activeExamId, setActiveExamId] = useState<string | null>(() => exams[0]?.id ?? null);
  const [tab, setTab] = useState<"entry" | "history">("entry");
  const [histClassId, setHistClassId] = useState(() => classes[0]?.id ?? "");
  const [histStudentId, setHistStudentId] = useState("all");
  const [histSubject, setHistSubject] = useState("all");

  const visibleExams = exams
    .filter((exam) => canViewExam(currentUser, exam))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const filteredExams = visibleExams.filter(
    (exam) => (!classId || exam.classId === classId) && (!subject || exam.subject === subject),
  );
  const activeExam =
    visibleExams.find((exam) => exam.id === activeExamId) ?? filteredExams[0] ?? null;
  const editable = activeExam ? canEditExam(currentUser, activeExam) : false;

  const examStudents = activeExam ? studentsInClass(students, activeExam.classId) : [];
  const principalUrl = activeExam
    ? whatsAppUrl(school.principalPhone, examPrincipalDigest(school, activeExam, students))
    : null;

  function handleCreateTest(event: React.FormEvent) {
    event.preventDefault();
    const id = addExamTest({
      classId,
      subject,
      testName,
      maxMarks,
      date: testDate || todayISO(),
    });
    if (id) {
      setActiveExamId(id);
      setTestName("");
      setShowAddForm(false);
      void pushToServer();
    }
  }

  return (
    <section className="mx-auto max-w-4xl px-4 py-5 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <p className="text-sm text-muted">Tests &amp; Marks</p>
          <h1 className="mt-1 text-3xl">Exam Marks</h1>
        </div>
        <div className="inline-flex rounded-full border border-line bg-page p-1">
          <button
            type="button"
            onClick={() => setTab("entry")}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
              tab === "entry" ? "bg-navy text-page" : "text-muted hover:text-ink",
            )}
          >
            Enter Test Marks
          </button>
          <button
            type="button"
            onClick={() => setTab("history")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors",
              tab === "history" ? "bg-navy text-page" : "text-muted hover:text-ink",
            )}
          >
            <History className="size-4" aria-hidden="true" />
            Student Exam History
          </button>
        </div>
      </div>

      {tab === "history" ? (
        (() => {
          const histStudents = histClassId ? studentsInClass(students, histClassId) : [];
          const histRoom = classes.find((c) => c.id === histClassId);
          const selectedStudent = histStudents.find((s) => s.id === histStudentId) ?? null;
          const matchingExams = visibleExams
            .filter(
              (e) =>
                (!histClassId || e.classId === histClassId) &&
                (histSubject === "all" || e.subject === histSubject),
            )
            .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

          const rows: {
            examId: string;
            date: string;
            subject: string;
            testName: string;
            roll: number;
            studentName: string;
            marks: string;
            maxMarks: string;
            pct: number | null;
          }[] = [];

          for (const ex of matchingExams) {
            const targetStudents = selectedStudent ? [selectedStudent] : histStudents;
            for (const st of targetStudents) {
              const raw = ex.scores.find((sc) => sc.studentId === st.id)?.marks?.trim() ?? "";
              if (!raw && histStudentId === "all") continue;
              const num = Number(raw);
              const maxNum = Number(ex.maxMarks);
              const pct =
                raw && Number.isFinite(num) && Number.isFinite(maxNum) && maxNum > 0
                  ? Math.round((num / maxNum) * 100)
                  : null;
              rows.push({
                examId: ex.id,
                date: ex.date,
                subject: ex.subject,
                testName: ex.testName,
                roll: st.roll,
                studentName: st.name,
                marks: raw || "—",
                maxMarks: ex.maxMarks,
                pct,
              });
            }
          }

          const scoredPct = rows.map((r) => r.pct).filter((p): p is number => p !== null);
          const avgPct =
            scoredPct.length > 0
              ? Math.round(scoredPct.reduce((sum, p) => sum + p, 0) / scoredPct.length)
              : null;
          const bestPct = scoredPct.length > 0 ? Math.max(...scoredPct) : null;

          return (
            <div className="mt-5">
              <div className="mb-4 hidden items-center gap-3 print:flex">
                <img
                  src="/pps-logo.jpg"
                  alt="PPS NOSRA Logo"
                  className="size-12 rounded-full border border-line object-cover"
                />
                <div>
                  <p className="text-xs text-muted">{school.name}</p>
                  <h2 className="text-xl">
                    Exam Report — {histRoom?.name ?? ""}
                    {selectedStudent ? ` · ${selectedStudent.name} (Roll ${selectedStudent.roll})` : ""}
                    {histSubject !== "all" ? ` · ${histSubject}` : ""}
                  </h2>
                </div>
              </div>

              <div className="grid gap-3 rounded-card border border-line bg-page p-4 print:hidden sm:grid-cols-3">
                <Field label="Class">
                  <select
                    className={inputClass}
                    value={histClassId}
                    onChange={(e) => {
                      setHistClassId(e.target.value);
                      setHistStudentId("all");
                    }}
                  >
                    {(currentUser?.isPrincipal
                      ? classes
                      : classes.filter(
                          (c) =>
                            (currentUser?.assignedClassIds ?? []).includes(c.id) ||
                            visibleExams.some((ex) => ex.classId === c.id),
                        )
                    ).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Student">
                  <select
                    className={inputClass}
                    value={histStudentId}
                    onChange={(e) => setHistStudentId(e.target.value)}
                  >
                    <option value="all">All Students ({histStudents.length})</option>
                    {histStudents.map((st) => (
                      <option key={st.id} value={st.id}>
                        Roll {st.roll} — {st.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Subject">
                  <select
                    className={inputClass}
                    value={histSubject}
                    onChange={(e) => setHistSubject(e.target.value)}
                  >
                    <option value="all">All Subjects</option>
                    {subjectsForClass(histRoom).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-3 text-sm">
                  <span className="rounded-full border border-line bg-page px-3 py-1.5 font-semibold">
                    Records: {rows.length}
                  </span>
                  {avgPct !== null ? (
                    <span className="rounded-full bg-stamp-soft px-3 py-1.5 font-semibold text-stamp">
                      Average: {avgPct}%
                    </span>
                  ) : null}
                  {bestPct !== null ? (
                    <span className="rounded-full bg-navy px-3 py-1.5 font-semibold text-page">
                      Highest: {bestPct}%
                    </span>
                  ) : null}
                </div>
                <Button
                  variant="ghost"
                  className="print:hidden"
                  onClick={() => window.print()}
                  disabled={rows.length === 0}
                >
                  <Printer className="size-4" aria-hidden="true" />
                  Print Report
                </Button>
              </div>

              <div className="mt-4 overflow-x-auto rounded-card border border-line bg-page">
                <table className="w-full text-left text-sm">
                  <thead className="bg-paper text-muted">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Date</th>
                      <th className="px-3 py-2 font-semibold">Roll &amp; Student</th>
                      <th className="px-3 py-2 font-semibold">Subject</th>
                      <th className="px-3 py-2 font-semibold">Test</th>
                      <th className="px-3 py-2 font-semibold">Marks</th>
                      <th className="px-3 py-2 font-semibold">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, idx) => (
                      <tr key={`${r.examId}-${r.roll}-${idx}`} className="border-t border-line">
                        <td className="px-3 py-2 whitespace-nowrap">{formatLong(r.date)}</td>
                        <td className="px-3 py-2 font-medium">
                          Roll {r.roll} · {r.studentName}
                        </td>
                        <td className="px-3 py-2">{r.subject}</td>
                        <td className="px-3 py-2">{r.testName}</td>
                        <td className="px-3 py-2 font-semibold tabular-nums">
                          {r.marks === "—" ? "—" : `${r.marks} / ${r.maxMarks}`}
                        </td>
                        <td className="px-3 py-2 font-semibold tabular-nums">
                          {r.pct !== null ? `${r.pct}%` : "—"}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-muted">
                          No past exam records found for this selection.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          );
        })()
      ) : (
        <>

      {/* Step 1: Select Class & Select Subject */}
      <div className="mt-4 grid gap-3 rounded-card border border-line bg-page p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <Field label="Select Class">
          <select
            className={inputClass}
            value={classId}
            onChange={(event) => {
              const nextCid = event.target.value;
              setClassId(nextCid);
              setActiveExamId(null);
              const nextSubs = subjectsForClass(classes.find((c) => c.id === nextCid));
              if (!nextSubs.includes(subject)) setSubject(nextSubs[0] ?? DEFAULT_SUBJECTS[0]);
            }}
          >
            {classes.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Select Subject">
          <select
            className={inputClass}
            value={subject}
            onChange={(event) => {
              setSubject(event.target.value);
              setActiveExamId(null);
            }}
          >
            {subjectsForClass(classes.find((c) => c.id === classId)).map((sub) => (
              <option key={sub} value={sub}>
                {sub}
              </option>
            ))}
          </select>
        </Field>

        <Button onClick={() => setShowAddForm((prev) => !prev)}>
          <Plus className="size-4" aria-hidden="true" />
          Add Test
        </Button>
      </div>

      {/* Step 2: Add Test Form (Test Name, Maximum Marks, Date) */}
      {showAddForm ? (
        <form
          onSubmit={handleCreateTest}
          className="mt-4 grid gap-3 rounded-card border border-stamp/40 bg-page p-4 sm:grid-cols-3"
        >
          <Field label="Test name">
            <input
              type="text"
              required
              placeholder="e.g. Unit Test 1"
              value={testName}
              onChange={(event) => setTestName(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Maximum marks">
            <input
              type="text"
              required
              inputMode="decimal"
              placeholder="e.g. 20"
              value={maxMarks}
              onChange={(event) => setMaxMarks(event.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Date">
            <input
              type="date"
              required
              value={testDate}
              onChange={(event) => setTestDate(event.target.value || todayISO())}
              className={inputClass}
            />
          </Field>
          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <Button type="submit">Create test &amp; open student list</Button>
            <Button type="button" variant="ghost" onClick={() => setShowAddForm(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : null}

      {/* Saved tests selector for this Class & Subject */}
      {filteredExams.length > 0 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {filteredExams.map((exam) => {
            const on = activeExam?.id === exam.id;
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => setActiveExamId(exam.id)}
                className={`min-h-10 rounded-full border px-4 text-sm font-semibold transition-colors ${
                  on ? "border-navy bg-navy text-page" : "border-line bg-page text-ink"
                }`}
              >
                {exam.testName} · {formatLong(exam.date)} (/{exam.maxMarks})
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Step 3: Automatic Student List with Marks Input + Send on WhatsApp */}
      {!activeExam ? (
        <div className="mt-6 rounded-card border border-line bg-page p-6">
          <p className="font-semibold">
            {classes.find((c) => c.id === classId)?.name || "Class"} · {subject} mein abhi koi test nahi hai.
          </p>
          <p className="mt-1 text-sm text-muted">
            Upar <strong>Add Test</strong> par click karein, test name, maximum marks aur date daalein — is class ke saare students ki list apne-aap khul jayegi.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-page p-4">
            <div>
              <p className="text-xs font-semibold text-muted">
                {activeExam.className} · {activeExam.subject} · {formatLong(activeExam.date)}
                {activeExam.createdByName ? ` · By ${activeExam.createdByName}` : ""}
              </p>
              <h2 className="mt-0.5 text-2xl">
                {activeExam.testName}{" "}
                <span className="text-base font-normal text-muted">
                  (Max: {activeExam.maxMarks})
                </span>
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {principalUrl ? (
                <a
                  href={principalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full bg-navy px-4 text-sm font-semibold text-page"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Send test to Principal
                </a>
              ) : null}
              {editable ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    removeExamTest(activeExam.id);
                    setActiveExamId(null);
                  }}
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                  Delete
                </Button>
              ) : (
                <span className="inline-flex min-h-11 items-center rounded-full border border-line px-3 text-xs font-semibold text-muted">
                  View only (Created by {activeExam.createdByName || "another teacher"})
                </span>
              )}
            </div>
          </div>

          {examStudents.length === 0 ? (
            <p className="mt-4 rounded-card border border-line bg-page p-4 text-sm text-muted">
              No students in this class yet.{" "}
              <Link to="/students" className="font-semibold text-stamp">
                Add students
              </Link>
              .
            </p>
          ) : (
            <ul className="mt-4 overflow-hidden rounded-card border border-line bg-page">
              {examStudents.map((student) => {
                const entry = activeExam.scores.find((s) => s.studentId === student.id);
                const val = entry?.marks ?? "";
                const trimmed = val.trim();
                const message = trimmed
                  ? examMarksMessage(school, activeExam, student, trimmed)
                  : "";
                const href = trimmed ? whatsAppUrl(student.parentPhone, message) : null;

                return (
                  <li
                    key={student.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 last:border-b-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 font-display text-xl text-muted tabular-nums">
                        {student.roll}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">{student.name}</p>
                        <p className="text-xs text-muted">
                          {student.parentName} · {formatPhone(student.parentPhone)}
                          {isSamplePhone(student.parentPhone) ? " · sample" : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="flex min-h-11 w-32 items-center gap-1 rounded-full border border-line bg-paper px-3">
                        <input
                          type="text"
                          inputMode="decimal"
                          aria-label={`Marks for ${student.name}`}
                          placeholder="Marks"
                          value={val}
                          onChange={(event) =>
                            setExamScore(activeExam.id, student.id, event.target.value)
                          }
                          className="w-full min-w-0 bg-transparent text-right text-sm font-semibold text-ink outline-none tabular-nums"
                        />
                        <span className="shrink-0 text-xs text-muted">/{activeExam.maxMarks}</span>
                      </label>

                      {href ? (
                        <a
                          href={href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => markExamSent(activeExam.id, student.id)}
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-stamp px-4 text-sm font-semibold text-page"
                        >
                          <MessageCircle className="size-4" aria-hidden="true" />
                          {entry?.sentAt ? "Sent" : "Send"}
                        </a>
                      ) : (
                        <span className="inline-flex min-h-11 items-center rounded-full border border-line bg-paper px-4 text-sm font-semibold text-muted">
                          {trimmed ? "No phone" : "Send"}
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
        </>
      )}
    </section>
  );
}
