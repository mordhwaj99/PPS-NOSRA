import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Download, Upload } from "lucide-react";
import { formatPhone, isSamplePhone, MAX_STUDENTS_PER_CLASS, studentsInClass, type ClassRoom, type Student } from "@/lib/hajiri/data";
import { deliverStudentRosterWorkbook } from "@/lib/hajiri/excel";
import { useHajiri } from "@/lib/hajiri/store";
import { Button, Field, inputClass } from "@/components/hajiri/ui";

export function StudentsView() {
  const allClasses = useHajiri((state) => state.classes);
  const currentUser = useHajiri((state) => state.currentUser);
  const isPrincipal = Boolean(currentUser?.isPrincipal);
  const classes = useMemo(() => {
    if (!currentUser || currentUser.isPrincipal) return allClasses;
    const allowed = new Set(currentUser.assignedClassIds ?? []);
    return allClasses.filter((c) => allowed.has(c.id));
  }, [allClasses, currentUser]);
  const students = useHajiri((state) => state.students);
  const addStudent = useHajiri((state) => state.addStudent);
  const updateStudent = useHajiri((state) => state.updateStudent);
  const removeStudent = useHajiri((state) => state.removeStudent);
  const importStudentFields = useHajiri((state) => state.importStudentFields);
  const addClass = useHajiri((state) => state.addClass);
  const updateClass = useHajiri((state) => state.updateClass);
  const removeClass = useHajiri((state) => state.removeClass);

  const [name, setName] = useState("");
  const [roll, setRoll] = useState("");
  const [srNo, setSrNo] = useState("");
  const [classId, setClassId] = useState(() => {
    const st = useHajiri.getState();
    if (!st.currentUser || st.currentUser.isPrincipal) return st.classes[0]?.id ?? "";
    const allowed = new Set(st.currentUser.assignedClassIds ?? []);
    return st.classes.find((c) => allowed.has(c.id))?.id ?? "";
  });

  useEffect(() => {
    if (classes.length > 0 && !classes.some((c) => c.id === classId)) {
      setClassId(classes[0].id);
    }
  }, [classes, classId]);
  const [parentName, setParentName] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [className, setClassName] = useState("");
  const [teacher, setTeacher] = useState("");

  function onAddStudent(event: FormEvent) {
    event.preventDefault();
    const parsed = Number(roll);
    const message = addStudent({
      name,
      roll: parsed,
      srNo,
      classId,
      parentName,
      parentPhone,
    });
    if (message) {
      setError(message);
      return;
    }
    setError(null);
    setName("");
    setRoll("");
    setSrNo("");
    setParentName("");
    setParentPhone("");
  }

  return (
    <section className="mx-auto max-w-3xl px-4 py-5 md:px-8">
      <p className="text-sm text-muted">Roster</p>
      <h1 className="mt-1 text-3xl">Classes and parents</h1>
      <p className="mt-3 max-w-2xl text-sm text-muted">
        WhatsApp numbers stay in this browser. They are only used to open a message on the teacher’s
        phone. Replace every sample number before a real school day.
      </p>

      <form onSubmit={onAddStudent} className="mt-5 grid gap-4 rounded-card border border-line bg-page p-4">
        <h2 className="text-xl">Add a student</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Student">
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} required />
          </Field>
          <Field label="Roll">
            <input
              className={inputClass}
              inputMode="numeric"
              value={roll}
              onChange={(event) => setRoll(event.target.value)}
              required
            />
          </Field>
          <Field label="SR No. (Unique)">
            <input
              className={inputClass}
              placeholder="e.g. 2473"
              value={srNo}
              onChange={(event) => setSrNo(event.target.value)}
            />
          </Field>
          <Field label="Class">
            <select className={inputClass} value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Parent">
            <input
              className={inputClass}
              value={parentName}
              onChange={(event) => setParentName(event.target.value)}
              required
            />
          </Field>
        </div>
        <Field label="Parent WhatsApp" hint="Country code, no plus. A 10-digit mobile gets 91 added.">
          <input
            className={inputClass}
            inputMode="tel"
            value={parentPhone}
            onChange={(event) => setParentPhone(event.target.value)}
            placeholder="919812345678"
            required
          />
        </Field>
        {(() => {
          const currentCount = students.filter((s) => s.classId === classId).length;
          const atCap = Boolean(classId) && currentCount >= MAX_STUDENTS_PER_CLASS;
          return (
            <>
              <p className="text-xs text-muted">
                Class capacity (Trial): {currentCount}/{MAX_STUDENTS_PER_CLASS} students
              </p>
              {atCap ? (
                <p className="text-sm font-semibold text-clay">
                  Trial limit reached: Maximum {MAX_STUDENTS_PER_CLASS} students allowed per class.
                </p>
              ) : null}
              {error ? <p className="text-sm font-semibold text-clay">{error}</p> : null}
              <Button type="submit" disabled={classes.length === 0 || atCap}>
                Add student
              </Button>
            </>
          );
        })()}
      </form>

      <ExcelSyncCard
        classes={classes}
        students={students}
        onImport={importStudentFields}
      />

      <div className="mt-6 flex flex-col gap-4">
        {classes.map((room) => {
          const list = studentsInClass(students, room.id);
          return (
            <section key={room.id} className="rounded-card border border-line bg-page">
              {isPrincipal ? (
                <div className="grid gap-3 border-b border-line px-4 py-4 sm:grid-cols-2">
                  <Field label="Class">
                    <input
                      className={inputClass}
                      value={room.name}
                      onChange={(event) => updateClass(room.id, { name: event.target.value })}
                    />
                  </Field>
                  <Field label="Class teacher">
                    <input
                      className={inputClass}
                      value={room.teacher}
                      onChange={(event) => updateClass(room.id, { teacher: event.target.value })}
                    />
                  </Field>
                </div>
              ) : (
                <div className="border-b border-line px-4 py-3">
                  <p className="text-lg font-semibold">{room.name}</p>
                  <p className="text-xs text-muted">Teacher: {room.teacher}</p>
                </div>
              )}
              {list.length === 0 ? (
                <p className="px-4 py-4 text-sm text-muted">No students in this class.</p>
              ) : (
                <ul>
                  {list.map((student) =>
                    editing === student.id ? (
                      <StudentEditor
                        key={student.id}
                        studentId={student.id}
                        onClose={() => setEditing(null)}
                        updateStudent={updateStudent}
                      />
                    ) : (
                      <li key={student.id} className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
                        <span className="w-8 font-display text-lg text-muted tabular-nums">{student.roll}</span>
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold">{student.name} {student.srNo ? <span className="ml-1.5 rounded bg-paper px-1.5 py-0.5 text-xs font-normal text-muted">SR: {student.srNo}</span> : null}</p>
                          <p className="text-sm text-muted">
                            {student.parentName} · {formatPhone(student.parentPhone)}
                            {isSamplePhone(student.parentPhone) ? " · sample" : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          className="min-h-11 px-2 text-sm font-semibold text-stamp"
                          onClick={() => {
                            setEditing(student.id);
                            setConfirming(null);
                          }}
                        >
                          Edit
                        </button>
                        {confirming === student.id ? (
                          <button
                            type="button"
                            className="min-h-11 px-2 text-sm font-semibold text-clay"
                            onClick={() => {
                              removeStudent(student.id);
                              setConfirming(null);
                            }}
                          >
                            Confirm remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="min-h-11 px-2 text-sm font-semibold text-muted"
                            onClick={() => setConfirming(student.id)}
                          >
                            Remove
                          </button>
                        )}
                      </li>
                    ),
                  )}
                </ul>
              )}
              {isPrincipal ? (
                <div className="px-4 py-3">
                  <button
                    type="button"
                    className="min-h-11 text-sm font-semibold text-muted"
                    onClick={() => removeClass(room.id)}
                  >
                    Remove class
                  </button>
                </div>
              ) : null}
            </section>
          );
        })}
      </div>

      {isPrincipal ? (
      <form
        className="mt-4 grid gap-4 rounded-card border border-dashed border-line bg-page p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          addClass(className, teacher);
          setClassName("");
          setTeacher("");
        }}
      >
        <Field label="New class">
          <input
            className={inputClass}
            value={className}
            onChange={(event) => setClassName(event.target.value)}
            placeholder="Class 5–B"
            required
          />
        </Field>
        <Field label="Teacher">
          <input
            className={inputClass}
            value={teacher}
            onChange={(event) => setTeacher(event.target.value)}
            required
          />
        </Field>
        <Button type="submit">Add class</Button>
      </form>
      ) : null}
    </section>
  );
}

function StudentEditor({
  studentId,
  onClose,
  updateStudent,
}: {
  studentId: string;
  onClose: () => void;
  updateStudent: ReturnType<typeof useHajiri.getState>["updateStudent"];
}) {
  const student = useHajiri((state) => state.students.find((item) => item.id === studentId));
  const allClasses = useHajiri((state) => state.classes);
  const currentUser = useHajiri((state) => state.currentUser);
  const isPrincipal = Boolean(currentUser?.isPrincipal);
  const classes = useMemo(() => {
    if (!currentUser || currentUser.isPrincipal) return allClasses;
    const allowed = new Set(currentUser.assignedClassIds ?? []);
    return allClasses.filter((c) => allowed.has(c.id));
  }, [allClasses, currentUser]);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(student?.name ?? "");
  const [roll, setRoll] = useState(String(student?.roll ?? ""));
  const [srNo, setSrNo] = useState(student?.srNo ?? "");
  const [classId, setClassId] = useState(student?.classId ?? "");
  const [parentName, setParentName] = useState(student?.parentName ?? "");
  const [parentPhone, setParentPhone] = useState(student?.parentPhone ?? "");

  if (!student) return null;

  return (
    <li className="border-b border-line bg-paper px-4 py-4 last:border-b-0">
      <form
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const message = updateStudent(studentId, {
            name,
            roll: Number(roll),
            srNo,
            classId,
            parentName,
            parentPhone,
          });
          if (message) {
            setError(message);
            return;
          }
          onClose();
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Student">
            <input className={inputClass} value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
          <Field label="Roll">
            <input className={inputClass} inputMode="numeric" value={roll} onChange={(event) => setRoll(event.target.value)} />
          </Field>
          <Field label="SR No. (Unique)">
            <input className={inputClass} placeholder="e.g. 2473" value={srNo} onChange={(event) => setSrNo(event.target.value)} />
          </Field>
          <Field label="Class">
            <select className={inputClass} value={classId} onChange={(event) => setClassId(event.target.value)}>
              {classes.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Parent">
            <input className={inputClass} value={parentName} onChange={(event) => setParentName(event.target.value)} />
          </Field>
        </div>
        <Field label="WhatsApp">
          <input
            className={inputClass}
            inputMode="tel"
            value={parentPhone}
            onChange={(event) => setParentPhone(event.target.value)}
          />
        </Field>
        {error ? <p className="text-sm font-semibold text-clay">{error}</p> : null}
        <div className="flex gap-2">
          <Button type="submit">Save student</Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </form>
    </li>
  );
}


type ParsedImportRow = {
  studentId: string;
  className: string;
  roll: number;
  studentName: string;
  srNo?: string;
  parentName?: string;
  parentPhone?: string;
  changes: string[];
};

function parseCsvText(raw: string): string[][] {
  const rows: string[][] = [];
  let curRow: string[] = [];
  let curCell = "";
  let inQuotes = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQuotes) {
      if (ch === '"' && raw[i + 1] === '"') {
        curCell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        curCell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      curRow.push(curCell.trim());
      curCell = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && raw[i + 1] === "\n") i++;
      curRow.push(curCell.trim());
      if (curRow.some((c) => c !== "")) rows.push(curRow);
      curRow = [];
      curCell = "";
    } else {
      curCell += ch;
    }
  }
  curRow.push(curCell.trim());
  if (curRow.some((c) => c !== "")) rows.push(curRow);
  return rows;
}

function ExcelSyncCard({
  classes,
  students,
  onImport,
}: {
  classes: ClassRoom[];
  students: Student[];
  onImport: (
    updates: { studentId: string; srNo?: string; parentName?: string; parentPhone?: string }[],
  ) => string | null;
}) {
  const [selectedClassId, setSelectedClassId] = useState<string>("all");
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedImportRow[] | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const allowedClassIds = useMemo(() => new Set(classes.map((c) => c.id)), [classes]);
  const classById = useMemo(() => new Map(classes.map((c) => [c.id, c])), [classes]);
  const classByName = useMemo(
    () => new Map(classes.map((c) => [c.name.trim().toLowerCase(), c])),
    [classes],
  );

  async function onExport() {
    setBusy(true);
    setErr(null);
    try {
      await deliverStudentRosterWorkbook({
        classes,
        students,
        classId: selectedClassId === "all" ? undefined : selectedClassId,
      });
    } catch {
      setErr("Could not export Excel file.");
    } finally {
      setBusy(false);
    }
  }

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr(null);
    setPreview(null);
    try {
      let rawRows: string[][] = [];
      if (file.name.toLowerCase().endsWith(".csv")) {
        rawRows = parseCsvText(await file.text());
      } else {
        const readXlsxFile = (await import("read-excel-file")).default;
        const rows = await readXlsxFile(file);
        rawRows = rows.map((r) => r.map((cell) => (cell === null || cell === undefined ? "" : String(cell).trim())));
      }
      if (rawRows.length < 2) {
        setErr("Excel file has no data rows.");
        return;
      }

      const headers = rawRows[0].map((h) => h.toLowerCase());
      const findCol = (patterns: RegExp[]) =>
        headers.findIndex((h) => patterns.some((re) => re.test(h)));

      const colClass = findCol([/class/, /कक्षा/]);
      const colRoll = findCol([/roll/, /रोल/]);
      const colSr = findCol([/sr/, /नामांक/]);
      const colName = findCol([/student/, /^name$/, /नाम/]);
      const colFather = findCol([/father/, /parent/, /पिता/]);
      const colPhone = findCol([/phone/, /mobile/, /whatsapp/, /फ़ोन/]);

      if (colSr === -1 && colFather === -1 && colPhone === -1) {
        setErr("Could not find SR No., Father Name, or Parent Phone columns in the Excel header.");
        return;
      }

      const targetStudents = students.filter(
        (s) => allowedClassIds.has(s.classId) && (selectedClassId === "all" || s.classId === selectedClassId),
      );

      const updates: ParsedImportRow[] = [];
      const seenStudentIds = new Set<string>();

      for (let i = 1; i < rawRows.length; i++) {
        const row = rawRows[i];
        if (!row || row.every((c) => !c)) continue;

        const rowClassText = colClass >= 0 ? (row[colClass] ?? "").trim().toLowerCase() : "";
        const rowRoll = colRoll >= 0 ? Number((row[colRoll] ?? "").trim()) : NaN;
        const rowName = colName >= 0 ? (row[colName] ?? "").trim().toLowerCase() : "";

        let matchedClassId = selectedClassId !== "all" ? selectedClassId : "";
        if (rowClassText) {
          const foundCls = classByName.get(rowClassText);
          if (foundCls) matchedClassId = foundCls.id;
        }

        let match: Student | undefined;
        if (Number.isInteger(rowRoll) && rowRoll > 0) {
          match = targetStudents.find(
            (s) => s.roll === rowRoll && (!matchedClassId || s.classId === matchedClassId),
          );
        }
        if (!match && rowName) {
          match = targetStudents.find(
            (s) =>
              s.name.trim().toLowerCase() === rowName &&
              (!matchedClassId || s.classId === matchedClassId),
          );
        }
        if (!match || seenStudentIds.has(match.id)) continue;
        seenStudentIds.add(match.id);

        const inSr = colSr >= 0 ? (row[colSr] ?? "").trim() : "";
        const inFather = colFather >= 0 ? (row[colFather] ?? "").trim() : "";
        const inPhone = colPhone >= 0 ? (row[colPhone] ?? "").trim() : "";

        const changes: string[] = [];
        const patch: ParsedImportRow = {
          studentId: match.id,
          className: classById.get(match.classId)?.name ?? "",
          roll: match.roll,
          studentName: match.name,
          changes,
        };

        const curSr = (match.srNo ?? "").trim();
        if (inSr && (overwriteExisting ? inSr !== curSr : !curSr)) {
          patch.srNo = inSr;
          changes.push(`SR: ${curSr || "blank"} → ${inSr}`);
        }
        const curFather = (match.parentName ?? "").trim();
        if (inFather && (overwriteExisting ? inFather !== curFather : !curFather)) {
          patch.parentName = inFather;
          changes.push(`Father: ${curFather || "blank"} → ${inFather}`);
        }
        const curPhone = (match.parentPhone ?? "").trim();
        if (inPhone && (overwriteExisting ? inPhone !== curPhone : !curPhone || isSamplePhone(curPhone))) {
          patch.parentPhone = inPhone;
          changes.push(`Phone: ${curPhone || "blank"} → ${inPhone}`);
        }

        if (changes.length > 0) {
          updates.push(patch);
        }
      }

      if (updates.length === 0) {
        setErr("No blank fields found to fill from this Excel file.");
        return;
      }
      setPreview(updates);
    } catch {
      setErr("Could not read this file. Please upload a valid .xlsx or .csv file.");
    } finally {
      setBusy(false);
    }
  }

  function applyImport() {
    if (!preview || preview.length === 0) return;
    const errorMsg = onImport(
      preview.map((item) => ({
        studentId: item.studentId,
        srNo: item.srNo,
        parentName: item.parentName,
        parentPhone: item.parentPhone,
      })),
    );
    if (errorMsg) {
      setErr(errorMsg);
      return;
    }
    setErr(null);
    setPreview(null);
  }

  return (
    <section className="mt-5 rounded-card border border-line bg-page p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl">Excel Export / Import (Auto-fill Blank Data)</h2>
          <p className="mt-1 text-xs text-muted">
            Download current students in Excel (missing fields stay blank). Fill the blank columns and
            import back to update only missing data directly to Cloud.
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div className="min-w-44">
          <Field label="Class">
            <select
              className={inputClass}
              value={selectedClassId}
              onChange={(e) => {
                setSelectedClassId(e.target.value);
                setPreview(null);
              }}
            >
              <option value="all">All my classes</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Button type="button" variant="ghost" disabled={busy || classes.length === 0} onClick={onExport}>
          <Download className="size-4" aria-hidden="true" />
          Export Excel (.xlsx)
        </Button>
        <Button
          type="button"
          variant="navy"
          disabled={busy || classes.length === 0}
          onClick={() => fileRef.current?.click()}
        >
          <Upload className="size-4" aria-hidden="true" />
          Import Filled Excel
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.csv"
          className="hidden"
          onChange={onFileChange}
        />
      </div>

      <label className="mt-3 inline-flex items-center gap-2 text-xs text-muted">
        <input
          type="checkbox"
          checked={overwriteExisting}
          onChange={(e) => setOverwriteExisting(e.target.checked)}
        />
        Also overwrite already-filled fields (default: only fill blank fields)
      </label>

      {err ? <p className="mt-3 text-sm font-semibold text-clay">{err}</p> : null}

      {preview && preview.length > 0 ? (
        <div className="mt-4 rounded-xl border border-line bg-paper p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-navy">
              Ready to update {preview.length} student{preview.length === 1 ? "" : "s"} in Cloud
            </p>
            <div className="flex gap-2">
              <Button type="button" variant="ghost" onClick={() => setPreview(null)}>
                Cancel
              </Button>
              <Button type="button" variant="primary" onClick={applyImport}>
                Save &amp; Sync to Cloud
              </Button>
            </div>
          </div>
          <div className="mt-3 max-h-64 overflow-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-line text-muted">
                  <th className="py-1.5 pr-2">Class</th>
                  <th className="py-1.5 pr-2">Roll</th>
                  <th className="py-1.5 pr-2">Student</th>
                  <th className="py-1.5">Updates</th>
                </tr>
              </thead>
              <tbody>
                {preview.map((row) => (
                  <tr key={row.studentId} className="border-b border-line/60">
                    <td className="py-1.5 pr-2">{row.className}</td>
                    <td className="py-1.5 pr-2 tabular-nums">{row.roll}</td>
                    <td className="py-1.5 pr-2 font-semibold">{row.studentName}</td>
                    <td className="py-1.5 text-stamp">{row.changes.join(" · ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </section>
  );
}
