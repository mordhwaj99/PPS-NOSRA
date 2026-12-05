import { useMemo, useState, type FormEvent } from "react";
import { ArrowLeft, Award, Printer, Search } from "lucide-react";
import { classOrderRank, studentsInClass, subjectsForClass } from "@/lib/hajiri/data";
import { useHajiri } from "@/lib/hajiri/store";
import { Button, Field, inputClass } from "@/components/hajiri/ui";

function ordinalRank(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function divisionLabel(pct: number): string {
  if (pct >= 60) return "PASS (First Division)";
  if (pct >= 45) return "PASS (Second Division)";
  if (pct >= 33) return "PASS (Third Division)";
  return "SUPPLEMENTARY";
}

function gradeFromPct(pct: number): string {
  if (pct >= 80) return "A";
  if (pct >= 60) return "B";
  if (pct >= 48) return "C";
  if (pct >= 33) return "D";
  return "E";
}

function CornerFlourish({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M4 60V16C4 9.373 9.373 4 16 4H60M12 52V20C12 15.582 15.582 12 20 12H52"
        stroke="#8b6f47"
        strokeWidth="2"
      />
      <path
        d="M16 16C24 16 26 24 20 28C15 31 12 25 16 20"
        stroke="#8b6f47"
        strokeWidth="1.6"
      />
    </svg>
  );
}

export function ResultPortal({ onBack }: { onBack: () => void }) {
  const school = useHajiri((state) => state.school);
  const classes = useHajiri((state) => state.classes);
  const students = useHajiri((state) => state.students);
  const halfYearly = useHajiri((state) => state.halfYearly ?? []);

  const [classId, setClassId] = useState(() => classes[0]?.id ?? "");
  const [srInput, setSrInput] = useState("");
  const [searched, setSearched] = useState<{ classId: string; srNo: string } | null>(null);

  const selectedRoom = classes.find((c) => c.id === (searched?.classId ?? classId)) ?? null;
  const roomStudents = useMemo(
    () => (selectedRoom ? studentsInClass(students, selectedRoom.id) : []),
    [students, selectedRoom],
  );
  const classSubjects = subjectsForClass(selectedRoom);

  const matchedStudent = useMemo(() => {
    if (!searched || !selectedRoom) return null;
    const clean = searched.srNo.trim().toLowerCase();
    if (!clean) return null;
    return (
      roomStudents.find((s) => (s.srNo ?? "").trim().toLowerCase() === clean) ?? null
    );
  }, [searched, selectedRoom, roomStudents]);

  const classRankMap = useMemo(() => {
    if (!selectedRoom) return new Map<string, number>();
    const totals = roomStudents.map((stu) => {
      let obtained = 0;
      for (const sub of classSubjects) {
        const rec = halfYearly.find(
          (h) => h.classId === selectedRoom.id && h.subject === sub,
        );
        const sc = rec?.scores.find((x) => x.studentId === stu.id);
        const t = Number(sc?.theory || 0) || 0;
        const p = rec?.hasPractical === false ? 0 : Number(sc?.practical || 0) || 0;
        obtained += t + p;
      }
      return { id: stu.id, obtained };
    });
    totals.sort((a, b) => b.obtained - a.obtained);
    const map = new Map<string, number>();
    let rank = 1;
    for (let i = 0; i < totals.length; i += 1) {
      if (i > 0 && totals[i].obtained < totals[i - 1].obtained) {
        rank = i + 1;
      }
      map.set(totals[i].id, rank);
    }
    return map;
  }, [roomStudents, classSubjects, halfYearly, selectedRoom]);

  const rows = useMemo(() => {
    if (!matchedStudent || !selectedRoom) return [];
    return classSubjects.map((sub) => {
      const rec = halfYearly.find(
        (h) => h.classId === selectedRoom.id && h.subject === sub,
      );
      const max = Number(rec?.maxMarks || 100) || 100;
      const hasPractical = rec?.hasPractical !== false;
      const sc = rec?.scores.find((x) => x.studentId === matchedStudent.id);
      const theory = sc?.theory?.trim() ?? "";
      const practical = hasPractical ? (sc?.practical?.trim() ?? "") : "";
      const hasAny = theory !== "" || (hasPractical && practical !== "");
      const obtained = hasAny
        ? (Number(theory || 0) || 0) + (hasPractical ? Number(practical || 0) || 0 : 0)
        : null;
      const subPct = obtained !== null && max > 0 ? (obtained / max) * 100 : null;
      return {
        subject: sub,
        maxMarks: max,
        theory: theory || "—",
        practical: hasPractical ? practical || "—" : "N/A",
        obtained,
        grade: subPct !== null ? gradeFromPct(subPct) : "—",
      };
    });
  }, [matchedStudent, selectedRoom, classSubjects, halfYearly]);

  const grandTotal = rows.reduce((s, r) => s + (r.obtained ?? 0), 0);
  const grandMax = rows.reduce((s, r) => s + r.maxMarks, 0);
  const percentage = grandMax > 0 ? (grandTotal / grandMax) * 100 : 0;
  const studentRank = matchedStudent ? (classRankMap.get(matchedStudent.id) ?? 1) : 1;
  const isUpToEighth = selectedRoom ? classOrderRank(selectedRoom.name) <= 8 : false;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setSearched({ classId, srNo: srInput });
  }

  return (
    <div className="min-h-screen bg-paper px-4 py-6 text-ink print:bg-white print:p-0">
      <div className="mx-auto max-w-3xl">
        <div className="mb-4 flex items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-page px-4 text-sm font-semibold text-ink hover:border-ink"
          >
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to Login
          </button>
          <div className="flex items-center gap-2 text-sm font-semibold text-navy">
            <Award className="size-4" aria-hidden="true" />
            Half Yearly 2026 Result
          </div>
        </div>

        <form
          onSubmit={onSubmit}
          className="grid gap-3 rounded-card border border-line bg-page p-4 print:hidden sm:grid-cols-[1fr_1fr_auto] sm:items-end"
        >
          <Field label="Select Class">
            <select
              className={inputClass}
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value);
                setSearched(null);
              }}
            >
              {classes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Enter SR No.">
            <input
              type="text"
              required
              placeholder="e.g. 2473"
              className={inputClass}
              value={srInput}
              onChange={(e) => setSrInput(e.target.value)}
            />
          </Field>
          <Button type="submit">
            <Search className="size-4" aria-hidden="true" />
            View Result
          </Button>
        </form>

        {searched && !matchedStudent ? (
          <div className="mt-4 rounded-card border border-clay/40 bg-clay-soft p-4 text-sm font-semibold text-clay">
            No student found in {selectedRoom?.name ?? "this class"} with SR No. &ldquo;{searched.srNo}&rdquo;. Please check Class and SR No.
          </div>
        ) : null}

        {matchedStudent ? (
          <div className="mt-5">
            <div className="mb-3 flex justify-end print:hidden">
              <Button variant="navy" onClick={() => window.print()}>
                <Printer className="size-4" aria-hidden="true" />
                Print Result
              </Button>
            </div>

            <div className="relative border-4 border-[#8b6f47] bg-[#fbf7ee] p-2 shadow-sm print:shadow-none">
              <div className="relative border border-[#8b6f47] p-2.5 sm:p-7">
                <CornerFlourish className="pointer-events-none absolute top-1 left-1 size-10" />
                <CornerFlourish className="pointer-events-none absolute top-1 right-1 size-10 rotate-90" />
                <CornerFlourish className="pointer-events-none absolute right-1 bottom-1 size-10 rotate-180" />
                <CornerFlourish className="pointer-events-none absolute bottom-1 left-1 size-10 -rotate-90" />

                <div className="flex flex-col items-center gap-3 border-b border-[#d5c3a3] pb-4 text-center sm:flex-row sm:text-left">
                  <img
                    src="/pps-logo.jpg"
                    alt="PPS NOSRA Logo"
                    className="size-20 shrink-0 rounded-full border-2 border-[#8b6f47] bg-white object-cover"
                  />
                  <div className="flex-1 text-center">
                    <p className="text-lg font-bold text-[#4a3520] sm:text-xl">
                      {school.name || "प्रज्ञा पब्लिक उच्च प्राथमिक विद्यालय, नोदरा"}
                    </p>
                    <p className="text-xs font-bold tracking-wide text-[#1a3a6c] sm:text-sm">
                      PRAGYA PUBLIC UPPER PRIMARY SCHOOL, NOSRA
                    </p>
                    <p className="text-xs text-[#6d5a43]">Nosra (Rajasthan)</p>
                    <span className="mt-2 inline-block rounded-full border border-[#d5c3a3] bg-[#efe5d2] px-4 py-1 text-xs font-bold text-[#3a2a18]">
                      Half Yearly Examination 2026 — Marksheet
                    </span>
                  </div>
                </div>

                <div className="mt-4 grid border border-[#8b6f47] bg-[#f7f0e2] text-sm sm:grid-cols-2">
                  <div className="border-b border-[#8b6f47] px-3 py-2 sm:border-r">
                    <span className="text-[#6d5a43]">Student Name: </span>
                    <strong className="text-[#1c2430]">{matchedStudent.name}</strong>
                  </div>
                  <div className="border-b border-[#8b6f47] px-3 py-2">
                    <span className="text-[#6d5a43]">SR No. &amp; Roll No: </span>
                    <strong className="text-[#1c2430]">
                      SR {matchedStudent.srNo} · Roll {matchedStudent.roll}
                    </strong>
                  </div>
                  <div className="border-b border-[#8b6f47] px-3 py-2 sm:border-r sm:border-b-0">
                    <span className="text-[#6d5a43]">Father&apos;s Name: </span>
                    <strong className="text-[#1c2430]">{matchedStudent.parentName}</strong>
                  </div>
                  <div className="px-3 py-2">
                    <span className="text-[#6d5a43]">Class: </span>
                    <strong className="text-[#1c2430]">{selectedRoom?.name}</strong>
                  </div>
                </div>

                <div className="mt-4 border border-[#8b6f47]">
                  <table className="w-full table-fixed border-collapse text-center text-[11px] sm:text-sm">
                    <thead className="bg-[#dfbe8c] text-[#2b1e10]">
                      <tr>
                        <th className="w-[26%] border-b border-r border-[#8b6f47] px-1 py-1.5 text-left font-bold sm:px-3 sm:py-2">
                          Subject
                        </th>
                        <th className="w-[13%] border-b border-r border-[#8b6f47] px-1 py-1.5 font-bold sm:px-2 sm:py-2">
                          Max
                        </th>
                        <th className="w-[14%] border-b border-r border-[#8b6f47] px-1 py-1.5 font-bold sm:px-2 sm:py-2">
                          Theory
                        </th>
                        <th className="w-[18%] border-b border-r border-[#8b6f47] px-1 py-1.5 font-bold sm:px-2 sm:py-2">
                          Prac/Oral
                        </th>
                        <th className="w-[17%] border-b border-r border-[#8b6f47] px-1 py-1.5 font-bold sm:px-2 sm:py-2">
                          Obtained
                        </th>
                        <th className="w-[12%] border-b border-[#8b6f47] px-1 py-1.5 font-bold sm:px-2 sm:py-2">
                          Grade
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-[#fffdf9]">
                      {rows.map((row) => (
                        <tr key={row.subject} className="border-b border-[#8b6f47]">
                          <td className="break-words border-r border-[#8b6f47] px-1.5 py-1.5 text-left font-semibold sm:px-3 sm:py-2">
                            {row.subject}
                          </td>
                          <td className="border-r border-[#8b6f47] px-1 py-1.5 tabular-nums sm:px-2 sm:py-2">
                            {row.maxMarks}
                          </td>
                          <td className="border-r border-[#8b6f47] px-1 py-1.5 tabular-nums sm:px-2 sm:py-2">
                            {row.theory}
                          </td>
                          <td className="border-r border-[#8b6f47] px-1 py-1.5 tabular-nums sm:px-2 sm:py-2">
                            {row.practical}
                          </td>
                          <td className="border-r border-[#8b6f47] px-1 py-1.5 font-bold tabular-nums sm:px-2 sm:py-2">
                            {row.obtained !== null ? row.obtained : "—"}
                          </td>
                          <td className="px-1 py-1.5 font-bold text-[#1a3a6c] sm:px-2 sm:py-2">
                            {row.grade}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#dfbe8c] font-bold text-[#2b1e10]">
                        <td colSpan={6} className="px-2 py-1.5 text-right text-xs sm:px-3 sm:py-2 sm:text-base">
                          Grand Total: {grandTotal} / {grandMax}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
                  <div className="rounded-lg border border-[#c9b38c] bg-[#fffdf9] p-2.5">
                    <p className="text-xs font-semibold text-[#6d5a43]">Total Marks</p>
                    <p className="mt-0.5 text-base font-bold text-[#1c2430] tabular-nums">
                      {grandTotal} / {grandMax}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#c9b38c] bg-[#fffdf9] p-2.5">
                    <p className="text-xs font-semibold text-[#6d5a43]">Percentage</p>
                    <p className="mt-0.5 text-base font-bold text-[#1c2430] tabular-nums">
                      {percentage.toFixed(2)}%
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#c9b38c] bg-[#fffdf9] p-2.5">
                    <p className="text-xs font-semibold text-[#6d5a43]">Result</p>
                    <p className="mt-0.5 text-sm font-bold text-[#0f6b52]">
                      {divisionLabel(percentage)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#c9b38c] bg-[#fffdf9] p-2.5">
                    <p className="text-xs font-semibold text-[#6d5a43]">
                      {isUpToEighth ? "Overall Grade" : "Class Rank"}
                    </p>
                    <p className="mt-0.5 text-base font-bold text-[#1a3a6c]">
                      {isUpToEighth ? gradeFromPct(percentage) : ordinalRank(studentRank)}
                    </p>
                  </div>
                </div>

                <div className="mt-10 grid grid-cols-2 gap-8 px-4 pb-2 text-center text-sm">
                  <div className="flex flex-col items-center">
                    <img
                      src="/exam-incharge-sign.png"
                      alt="Exam In-Charge Signature"
                      className="mb-1 h-14 w-auto object-contain"
                    />
                    <div className="w-40 border-t border-[#4a3520] pt-1 font-semibold text-[#2b1e10]">
                      Exam In-Charge
                    </div>
                  </div>
                  <div className="flex flex-col items-center">
                    <img
                      src="/principal-sign.png"
                      alt="Principal Signature"
                      className="mb-1 h-14 w-auto object-contain"
                    />
                    <div className="w-40 border-t border-[#4a3520] pt-1 font-semibold text-[#2b1e10]">
                      Principal &amp; Seal
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
