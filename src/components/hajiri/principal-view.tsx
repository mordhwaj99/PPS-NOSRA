import { useEffect, useState } from "react";
import { Download, KeyRound, MessageCircle, Plus, Share2, ShieldCheck, Trash2 } from "lucide-react";
import {
  absenteesOn,
  canonicalPhone,
  examPrincipalDigest,
  formatLong,
  formatPhone,
  isSamplePhone,
  principalDigest,
  sessionKey,
  sortClasses,
  tally,
  todayISO,
  whatsAppUrl,
  DEFAULT_MARKS_TEMPLATE,
  DEFAULT_TEMPLATE,
  subjectsForClass,
} from "@/lib/hajiri/data";
import { deliverWorkbook } from "@/lib/hajiri/excel";
import { useHajiri } from "@/lib/hajiri/store";
import { Button, Field, inputClass, textareaClass } from "@/components/hajiri/ui";

export function PrincipalView() {
  const school = useHajiri((state) => state.school);
  const classes = useHajiri((state) => state.classes);
  const students = useHajiri((state) => state.students);
  const sessions = useHajiri((state) => state.sessions);
  const exams = useHajiri((state) => state.exams ?? []);
  const role = useHajiri((state) => state.role);
  const setSchool = useHajiri((state) => state.setSchool);
  const pushToServer = useHajiri((state) => state.pushToServer);
  const setNotice = useHajiri((state) => state.setNotice);
  const holidays = useHajiri((state) => state.holidays ?? []);
  const holidayReasons = useHajiri((state) => state.holidayReasons ?? {});
  const toggleHoliday = useHajiri((state) => state.toggleHoliday);
  const resultPortalLive = useHajiri((state) => state.resultPortalLive ?? true);
  const resultPortalMessage = useHajiri((state) => state.resultPortalMessage ?? "");
  const setResultPortal = useHajiri((state) => state.setResultPortal);
  const [portalMsgDraft, setPortalMsgDraft] = useState(resultPortalMessage);

  useEffect(() => {
    setPortalMsgDraft(resultPortalMessage);
  }, [resultPortalMessage]);
  const [holidayDate, setHolidayDate] = useState(() => todayISO());
  const [recentDate, setRecentDate] = useState(() => todayISO());
  const [holidayReason, setHolidayReason] = useState("");
  const [schoolDraft, setSchoolDraft] = useState(school);

  useEffect(() => {
    setSchoolDraft(school);
  }, [school.name, school.principalName, school.principalPhone, school.messageTemplate, school.marksTemplate]);
  const restoreSample = useHajiri((state) => state.restoreSample);
  const principalCode = useHajiri((state) => state.principalCode ?? "9999");
  const staff = useHajiri((state) => state.staff ?? []);
  const activityLog = useHajiri((state) => state.activityLog ?? []);
  const setPrincipalCode = useHajiri((state) => state.setPrincipalCode);
  const addStaffMember = useHajiri((state) => state.addStaffMember);
  const generateStaffCodes = useHajiri((state) => state.generateStaffCodes);
  const updateStaffMember = useHajiri((state) => state.updateStaffMember);
  const removeStaffMember = useHajiri((state) => state.removeStaffMember);
  const updateClass = useHajiri((state) => state.updateClass);
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [newPrincipalCode, setNewPrincipalCode] = useState(principalCode);
  const [staffName, setStaffName] = useState("");
  const [staffCode, setStaffCode] = useState("");
  const [staffError, setStaffError] = useState<string | null>(null);
  const [logFilter, setLogFilter] = useState("all");
  const [subjectDrafts, setSubjectDrafts] = useState<Record<string, string>>({});

  const today = todayISO();
  const digest = principalDigest({ school, classes, students, sessions }, today);
  const absent = absenteesOn({ classes, students, sessions }, today);
  const principalLink = whatsAppUrl(school.principalPhone, digest);
  const savedToday = classes.filter((room) =>
    sessions.some((session) => session.id === sessionKey(room.id, today)),
  ).length;

  async function sendFile(mode: "download" | "share") {
    setBusy(mode);
    try {
      const result = await deliverWorkbook({ school, classes, sessions, exams, students }, mode, digest);
      if (result === "cancelled") return;
      if (result === "shared") {
        setNotice("Excel shared. Pick the principal’s WhatsApp or Files so it stays on the phone.");
        return;
      }
      setNotice(
        mode === "share"
          ? "This browser cannot share files, so the Excel downloaded instead. On a phone, Share sends the .xlsx to WhatsApp."
          : "Excel saved. On a phone it lands in Downloads — open it in Excel or Google Sheets.",
      );
    } catch {
      setNotice("The Excel file could not be created. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const recent = [...sessions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, 8);

  return (
    <section className="mx-auto max-w-3xl px-4 py-5 md:px-8">
      <p className="text-sm text-muted">
        {role === "principal" ? "You are on the principal’s phone" : "Class teacher view of the principal’s file"}
      </p>
      <h1 className="mt-1 text-3xl">Excel for {school.principalName || "the principal"}</h1>

      <div className="mt-4 rounded-card border border-clay/40 bg-clay-soft/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-clay">
              School Holiday / Leave Control
            </p>
            <p className="mt-0.5 text-sm font-semibold text-ink">
              {holidays.includes(holidayDate)
                ? `${formatLong(holidayDate)} is marked as School Leave (${holidayReasons[holidayDate] || "HOLIDAY"}).`
                : `Mark ${formatLong(holidayDate)} as Leave so teachers don't need to take attendance.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={holidayDate}
              onChange={(e) => setHolidayDate(e.target.value || today)}
              className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink"
            />
            {!holidays.includes(holidayDate) ? (
              <input
                type="text"
                placeholder="Leave description (e.g. Diwali, Sports Day)"
                value={holidayReason}
                onChange={(e) => setHolidayReason(e.target.value)}
                className="h-10 min-w-52 rounded-lg border border-line bg-page px-3 text-sm text-ink"
              />
            ) : (
              <span className="rounded-full bg-page px-3 py-1.5 text-xs font-semibold text-clay">
                Reason: {holidayReasons[holidayDate] || "HOLIDAY"}
              </span>
            )}
            <Button
              variant={holidays.includes(holidayDate) ? "ghost" : "primary"}
              onClick={() => {
                toggleHoliday(holidayDate, holidayReason);
                if (!holidays.includes(holidayDate)) setHolidayReason("");
              }}
            >
              {holidays.includes(holidayDate) ? "Remove Leave" : "Mark Today as Leave"}
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-card border border-line bg-page p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-navy">
              Parents Result Portal Control
            </p>
            <p className="mt-0.5 text-sm text-muted">
              {resultPortalLive
                ? "Parents Result link is currently LIVE. Parents can view marksheets."
                : "Parents Result link is OFF (disabled & black-and-white for parents)."}
            </p>
          </div>
          <Button
            variant={resultPortalLive ? "primary" : "ghost"}
            onClick={() => setResultPortal({ live: !resultPortalLive })}
          >
            {resultPortalLive ? "Result Link: LIVE (Turn OFF)" : "Result Link: OFF (Make LIVE)"}
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <div className="flex-1 min-w-52">
            <Field label="Information below Parents Result button">
              <input
                className={inputClass}
                placeholder="e.g. Half Yearly Result will be live on 10 Dec at 10 AM"
                value={portalMsgDraft}
                onChange={(e) => setPortalMsgDraft(e.target.value)}
              />
            </Field>
          </div>
          <Button
            variant="navy"
            onClick={() => setResultPortal({ message: portalMsgDraft })}
          >
            Save Info
          </Button>
        </div>
      </div>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        Saving a class writes it into one workbook: the full register, a daily summary, and every
        absentee. Share that file to the principal’s WhatsApp and it stays on their phone. A website
        cannot drop a file onto a different phone by itself.
      </p>

      <ol className="mt-4 grid gap-2 text-sm md:grid-cols-3">
        {[
          "Teacher marks the class and taps Save register.",
          "Share the Excel file and choose the principal’s WhatsApp.",
          "For each absence, open the parent chat and tap Send.",
        ].map((step, index) => (
          <li key={step} className="rounded-card border border-line bg-page px-3 py-3">
            <span className="font-display text-2xl text-stamp tabular-nums">{index + 1}</span>
            <p className="mt-1">{step}</p>
          </li>
        ))}
      </ol>

      <div className="mt-5 flex flex-wrap gap-2">
        <Button onClick={() => void sendFile("download")} disabled={busy !== null}>
          <Download className="size-4" aria-hidden="true" />
          {busy === "download" ? "Preparing…" : "Save Excel to this phone"}
        </Button>
        <Button variant="navy" onClick={() => void sendFile("share")} disabled={busy !== null}>
          <Share2 className="size-4" aria-hidden="true" />
          {busy === "share" ? "Preparing…" : "Share Excel file"}
        </Button>
        {principalLink ? (
          <a href={principalLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-line bg-page px-4 text-sm font-semibold text-ink">
            <MessageCircle className="size-4" aria-hidden="true" />
            WhatsApp the summary
          </a>
        ) : null}
      </div>
      <p className="mt-2 text-xs text-muted">
        {savedToday} of {classes.length} classes saved for {formatLong(today)}. Unsaved marking is not
        in the file yet.
        {isSamplePhone(school.principalPhone) ? " The principal number is a sample." : ""}
      </p>

      <h2 className="mt-8 text-2xl">Today</h2>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {sortClasses(classes).map((room) => {
          const roomTotal = students.filter((s) => s.classId === room.id).length;
          const session = sessions.find((item) => item.id === sessionKey(room.id, today));
          const stats = session ? tally(session.marks) : null;
          return (
            <li key={room.id} className="rounded-card border border-line bg-page px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm text-muted">{room.teacher}</p>
                <span className="rounded-full bg-paper px-2.5 py-0.5 text-xs font-semibold text-ink tabular-nums">
                  {roomTotal} students
                </span>
              </div>
              <p className="font-semibold">{room.name}</p>
              {stats ? (
                <p className="mt-2 font-display text-4xl text-ink tabular-nums">{stats.percent}%</p>
              ) : (
                <p className="mt-2 text-sm font-semibold text-clay">Not marked</p>
              )}
              <p className="text-sm text-muted">
                {stats
                  ? `${stats.present} present · ${stats.absent} absent · ${stats.leave} leave`
                  : "Waiting for the class teacher"}
              </p>
            </li>
          );
        })}
      </ul>

      <h2 className="mt-8 text-2xl">Absentees today</h2>
      {absent.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No saved absences for today.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line overflow-hidden rounded-card border border-line bg-page">
          {absent.map((item) => (
            <li key={`${item.sessionId}-${item.studentId}`} className="px-4 py-3">
              <p className="font-semibold">
                {item.name}{" "}
                <span className="font-normal text-muted">
                  · {item.className} · roll {item.roll}
                </span>
              </p>
              <p className="text-sm text-muted">
                {item.parentName} · {formatPhone(item.parentPhone)}
                {item.alertedAt ? " · WhatsApp opened" : " · parent not told yet"}
              </p>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-2xl">Exam tests</h2>
      {exams.length === 0 ? (
        <p className="mt-2 text-sm text-muted">No exam tests recorded yet.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {exams.map((exam) => {
            const entered = exam.scores.filter((s) => s.marks.trim() !== "").length;
            const link = whatsAppUrl(school.principalPhone, examPrincipalDigest(school, exam, students));
            return (
              <li key={exam.id} className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-page px-4 py-3">
                <div>
                  <p className="font-semibold">
                    {exam.testName} <span className="font-normal text-muted">· {exam.subject} · {exam.className}</span>
                  </p>
                  <p className="text-sm text-muted">
                    {formatLong(exam.date)} · Max {exam.maxMarks} · {entered} marks entered
                  </p>
                </div>
                {link ? (
                  <a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-paper px-3 text-xs font-semibold text-ink">
                    <MessageCircle className="size-3.5" aria-hidden="true" />
                    WhatsApp detail
                  </a>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-8 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl">Recent registers</h2>
          <p className="text-sm text-muted">{formatLong(recentDate)}</p>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">Select Date</span>
          <input
            type="date"
            value={recentDate}
            onChange={(e) => setRecentDate(e.target.value || today)}
            className="h-10 rounded-lg border border-line bg-page px-3 text-sm text-ink outline-none focus:border-stamp"
          />
        </label>
      </div>
      {(() => {
        const ordered = sortClasses(classes);
        let sumStudents = 0;
        let sumPresent = 0;
        let sumAbsent = 0;
        let sumLeave = 0;
        const rows = ordered.map((room) => {
          const totalStu = students.filter((s) => s.classId === room.id).length;
          sumStudents += totalStu;
          const sess = sessions.find((s) => s.id === sessionKey(room.id, recentDate));
          const stats = sess ? tally(sess.marks) : null;
          if (stats) {
            sumPresent += stats.present;
            sumAbsent += stats.absent;
            sumLeave += stats.leave;
          }
          return { room, totalStu, stats };
        });
        return (
          <div className="mt-3 overflow-x-auto rounded-card border border-line bg-page">
            <table className="w-full min-w-[28rem] text-left text-sm">
              <thead className="bg-paper text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Class</th>
                  <th className="px-3 py-2 font-semibold">Total</th>
                  <th className="px-3 py-2 font-semibold">Present</th>
                  <th className="px-3 py-2 font-semibold">Absent</th>
                  <th className="px-3 py-2 font-semibold">Leave</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ room, totalStu, stats }) => (
                  <tr key={room.id} className="border-t border-line">
                    <td className="px-3 py-2 font-semibold">{room.name}</td>
                    <td className="px-3 py-2 tabular-nums">{totalStu}</td>
                    {stats ? (
                      <>
                        <td className="px-3 py-2 tabular-nums text-stamp font-semibold">
                          {stats.present}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-clay font-semibold">
                          {stats.absent}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-clay font-semibold">
                          {stats.leave}
                        </td>
                      </>
                    ) : (
                      <td colSpan={3} className="px-3 py-2 text-xs font-semibold text-muted">
                        Not updated yet
                      </td>
                    )}
                  </tr>
                ))}
                <tr className="border-t-2 border-line bg-paper font-bold text-ink">
                  <td className="px-3 py-2.5">Total Students</td>
                  <td className="px-3 py-2.5 tabular-nums">{sumStudents}</td>
                  <td className="px-3 py-2.5 tabular-nums text-stamp">{sumPresent}</td>
                  <td className="px-3 py-2.5 tabular-nums text-clay">{sumAbsent}</td>
                  <td className="px-3 py-2.5 tabular-nums text-clay">{sumLeave}</td>
                </tr>
              </tbody>
            </table>
          </div>
        );
      })()}

      
      <h2 className="mt-8 flex items-center gap-2 text-2xl">
        <KeyRound className="size-5" aria-hidden="true" />
        Staff Login Codes ({staff.length})
      </h2>
      <div className="mt-3 grid gap-4 rounded-card border border-line bg-page p-4">
        <div className="flex flex-wrap items-end gap-3 border-b border-line pb-4">
          <Field label="Principal Code (Admin)">
            <input
              className={inputClass}
              value={newPrincipalCode}
              onChange={(e) => setNewPrincipalCode(e.target.value)}
            />
          </Field>
          <Button
            variant="ghost"
            onClick={() => {
              const err = setPrincipalCode(newPrincipalCode);
              setStaffError(err);
            }}
          >
            Save Principal Code
          </Button>
          <Button onClick={() => generateStaffCodes(20)}>
            Generate 20 Staff Codes
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[1fr_10rem_auto] sm:items-end">
          <Field label="Add Staff Name">
            <input
              className={inputClass}
              placeholder="e.g. Ramesh Sir"
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
            />
          </Field>
          <Field label="Code (optional)">
            <input
              className={inputClass}
              placeholder="Auto 4-digit"
              value={staffCode}
              onChange={(e) => setStaffCode(e.target.value)}
            />
          </Field>
          <Button
            onClick={() => {
              const err = addStaffMember(staffName, staffCode);
              if (err) {
                setStaffError(err);
                return;
              }
              setStaffError(null);
              setStaffName("");
              setStaffCode("");
            }}
          >
            <Plus className="size-4" aria-hidden="true" />
            Add Staff
          </Button>
        </div>
        {staffError ? <p className="text-sm font-semibold text-clay">{staffError}</p> : null}

        {staff.length > 0 ? (
          <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-left text-sm">
              <thead className="bg-paper text-muted">
                <tr>
                  <th className="px-3 py-2 font-semibold">Staff Name</th>
                  <th className="px-3 py-2 font-semibold">Login Code</th>
                  <th className="px-3 py-2 font-semibold">Assigned Classes</th>
                  <th className="px-3 py-2 font-semibold">Status</th>
                  <th className="px-3 py-2 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((member) => (
                  <tr key={member.id} className="border-t border-line">
                    <td className="px-3 py-2">
                      <input
                        className="w-full rounded border border-line bg-paper px-2 py-1 text-sm"
                        value={member.name}
                        onChange={(e) => {
                          const err = updateStaffMember(member.id, { name: e.target.value });
                          if (err) setStaffError(err);
                        }}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        className="w-24 rounded border border-line bg-paper px-2 py-1 font-mono text-sm font-semibold"
                        value={member.code}
                        onChange={(e) => {
                          const err = updateStaffMember(member.id, { code: e.target.value });
                          setStaffError(err);
                        }}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-1">
                        {sortClasses(classes).map((room) => {
                          const assigned = (member.assignedClassIds ?? []).includes(room.id);
                          return (
                            <button
                              key={room.id}
                              type="button"
                              onClick={() => {
                                const current = member.assignedClassIds ?? [];
                                const next = assigned
                                  ? current.filter((cid) => cid !== room.id)
                                  : [...current, room.id];
                                updateStaffMember(member.id, { assignedClassIds: next });
                              }}
                              className={
                                assigned
                                  ? "rounded-full bg-stamp px-2 py-0.5 text-xs font-semibold text-page"
                                  : "rounded-full border border-line bg-paper px-2 py-0.5 text-xs text-muted hover:text-ink"
                              }
                            >
                              {room.name}
                            </button>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateStaffMember(member.id, { active: !member.active })
                        }
                        className={
                          member.active
                            ? "rounded-full bg-navy px-2.5 py-0.5 text-xs font-semibold text-page"
                            : "rounded-full border border-line px-2.5 py-0.5 text-xs font-semibold text-muted"
                        }
                      >
                        {member.active ? "Active" : "Disabled"}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <button
                        type="button"
                        onClick={() => removeStaffMember(member.id)}
                        className="text-muted hover:text-clay"
                        title="Remove staff"
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">
            No staff codes yet. Click "Generate 20 Staff Codes" above to create codes for 20 staff members.
          </p>
        )}
      </div>


      <h2 className="mt-8 text-2xl">Class Subjects</h2>
      <div className="mt-3 grid gap-4 rounded-card border border-line bg-page p-4">
        <p className="text-sm text-muted">
          Add or remove subjects for each class. Teachers will see these subjects in Exam Marks.
        </p>
        {sortClasses(classes).map((room) => {
          const list = subjectsForClass(room);
          const draft = subjectDrafts[room.id] ?? "";
          return (
            <div key={room.id} className="rounded-xl border border-line bg-paper p-3">
              <p className="font-semibold text-ink">{room.name}</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {list.map((sub) => (
                  <span
                    key={sub}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-page px-3 py-1 text-xs font-semibold"
                  >
                    {sub}
                    {list.length > 1 ? (
                      <button
                        type="button"
                        onClick={() => {
                          const next = list.filter((s) => s !== sub);
                          updateClass(room.id, { subjects: next });
                          setNotice(`Removed ${sub} from ${room.name}.`);
                        }}
                        className="text-muted hover:text-clay"
                        title={`Remove ${sub}`}
                      >
                        ×
                      </button>
                    ) : null}
                  </span>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  className="h-10 flex-1 rounded-lg border border-line bg-page px-3 text-sm text-ink outline-none focus:border-stamp"
                  placeholder="New subject (e.g. Sanskrit, GK)"
                  value={draft}
                  onChange={(e) =>
                    setSubjectDrafts((prev) => ({ ...prev, [room.id]: e.target.value }))
                  }
                />
                <Button
                  type="button"
                  onClick={() => {
                    const trimmed = draft.trim();
                    if (!trimmed) return;
                    if (list.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
                      setNotice(`${trimmed} is already in ${room.name}.`);
                      return;
                    }
                    updateClass(room.id, { subjects: [...list, trimmed] });
                    setSubjectDrafts((prev) => ({ ...prev, [room.id]: "" }));
                    setNotice(`Added ${trimmed} to ${room.name}.`);
                  }}
                >
                  <Plus className="size-4" aria-hidden="true" />
                  Add Subject
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <h2 className="mt-8 flex items-center gap-2 text-2xl">
        <ShieldCheck className="size-5" aria-hidden="true" />
        Activity Log (Who Entered What)
      </h2>
      <div className="mt-3 grid gap-3 rounded-card border border-line bg-page p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">
            Latest {activityLog.length} entries across all staff devices.
          </p>
          <select
            className="rounded-xl border border-line bg-paper px-3 py-1.5 text-sm"
            value={logFilter}
            onChange={(e) => setLogFilter(e.target.value)}
          >
            <option value="all">All Staff &amp; Principal</option>
            <option value="principal">Principal only</option>
            {staff.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.code})
              </option>
            ))}
          </select>
        </div>
        <div className="max-h-80 overflow-y-auto rounded-xl border border-line">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="sticky top-0 bg-paper text-muted">
              <tr>
                <th className="px-3 py-2 font-semibold">Time</th>
                <th className="px-3 py-2 font-semibold">Staff</th>
                <th className="px-3 py-2 font-semibold">Action</th>
                <th className="px-3 py-2 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody>
              {activityLog
                .filter((entry) => logFilter === "all" || entry.actorId === logFilter)
                .slice(0, 100)
                .map((entry) => (
                  <tr key={entry.id} className="border-t border-line">
                    <td className="px-3 py-2 whitespace-nowrap text-muted">
                      {new Date(entry.at).toLocaleString("en-IN", {
                        day: "numeric",
                        month: "short",
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-3 py-2 font-semibold">
                      {entry.actorName}{" "}
                      <span className="font-mono text-xs text-muted">({entry.actorCode})</span>
                    </td>
                    <td className="px-3 py-2">{entry.action}</td>
                    <td className="px-3 py-2 text-muted">{entry.detail}</td>
                  </tr>
                ))}
              {activityLog.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-4 text-center text-muted">
                    No activity recorded yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <h2 className="mt-8 text-2xl">School</h2>
      <form
        className="mt-3 grid gap-4 rounded-card border border-line bg-page p-4"
        onSubmit={(event) => {
          event.preventDefault();
          const phone = canonicalPhone(schoolDraft.principalPhone) ?? schoolDraft.principalPhone;
          setSchool({ ...schoolDraft, principalPhone: phone });
          void pushToServer();
          setNotice("School settings & message notes saved.");
        }}
      >
        <Field label="School name">
          <input
            className={inputClass}
            value={schoolDraft.name}
            onChange={(event) => setSchoolDraft({ ...schoolDraft, name: event.target.value })}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Principal">
            <input
              className={inputClass}
              value={schoolDraft.principalName}
              onChange={(event) =>
                setSchoolDraft({ ...schoolDraft, principalName: event.target.value })
              }
            />
          </Field>
          <Field label="Principal WhatsApp" hint="Country code, no plus. Example: 919812345678">
            <input
              className={inputClass}
              inputMode="tel"
              value={schoolDraft.principalPhone}
              onChange={(event) =>
                setSchoolDraft({ ...schoolDraft, principalPhone: event.target.value })
              }
            />
          </Field>
        </div>
        <Field
          label="Absence note"
          hint="Placeholders: {parent} {student} {roll} {class} {date} {teacher} {school}"
        >
          <textarea
            className={textareaClass}
            value={schoolDraft.messageTemplate}
            onChange={(event) =>
              setSchoolDraft({ ...schoolDraft, messageTemplate: event.target.value })
            }
          />
        </Field>
        <Field
          label="Test marks note"
          hint="Placeholders: {parent} {student} {roll} {class} {test} {marks} {date} {teacher} {school}"
        >
          <textarea
            className={textareaClass}
            value={schoolDraft.marksTemplate ?? DEFAULT_MARKS_TEMPLATE}
            onChange={(event) =>
              setSchoolDraft({ ...schoolDraft, marksTemplate: event.target.value })
            }
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">Save School Settings</Button>
          <Button
            variant="ghost"
            onClick={() => {
              const reset = {
                ...schoolDraft,
                messageTemplate: DEFAULT_TEMPLATE,
                marksTemplate: DEFAULT_MARKS_TEMPLATE,
              };
              setSchoolDraft(reset);
              setSchool({
                messageTemplate: DEFAULT_TEMPLATE,
                marksTemplate: DEFAULT_MARKS_TEMPLATE,
              });
              void pushToServer();
              setNotice("Message notes reset to default.");
            }}
          >
            Reset notes
          </Button>
          <Button variant="ghost" onClick={restoreSample}>
            Restore sample school
          </Button>
        </div>
      </form>
    </section>
  );
}
