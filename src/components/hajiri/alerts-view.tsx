import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { absenceMessage, absenteesOn, formatLong, formatPhone, formatTime, isSamplePhone, todayISO, whatsAppUrl } from "@/lib/hajiri/data";
import { useHajiri } from "@/lib/hajiri/store";
import { buttonClass } from "@/components/hajiri/ui";

export function AlertsView({ initialDate }: { initialDate?: string }) {
  const school = useHajiri((state) => state.school);
  const allClasses = useHajiri((state) => state.classes);
  const currentUser = useHajiri((state) => state.currentUser);
  const classes =
    !currentUser || currentUser.isPrincipal
      ? allClasses
      : allClasses.filter((c) => (currentUser.assignedClassIds ?? []).includes(c.id));
  const students = useHajiri((state) => state.students);
  const sessions = useHajiri((state) => state.sessions);
  const markAlertOpened = useHajiri((state) => state.markAlertOpened);
  const [date, setDate] = useState(() => initialDate || todayISO());

  useEffect(() => {
    if (initialDate) setDate(initialDate);
  }, [initialDate]);

  const absentees = absenteesOn({ classes, students, sessions }, date);
  const pending = absentees.filter((item) => !item.alertedAt && whatsAppUrl(item.parentPhone, "x"));
  const next = pending[0];

  return (
    <section className="mx-auto max-w-3xl px-4 py-5 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm text-muted">Parent WhatsApp</p>
          <h1 className="mt-1 text-3xl">Absence messages</h1>
        </div>
        <label className="block">
          <span className="mb-1 block text-xs font-semibold text-muted">Date</span>
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value || todayISO())}
            className="h-11 rounded-lg border border-line bg-page px-3 text-base text-ink outline-none focus:border-stamp"
          />
        </label>
      </div>

      <p className="mt-4 max-w-2xl text-sm text-muted">
        Each button opens WhatsApp with the note already written. You still tap Send inside WhatsApp —
        that is what reaches the parent. Sample numbers in the demo are not real families. Replace them
        before you send.
      </p>

      {absentees.length === 0 ? (
        <div className="mt-6 rounded-card border border-line bg-page px-4 py-6">
          <p className="font-semibold">No absentees saved for {formatLong(date)}.</p>
          <p className="mt-1 text-sm text-muted">
            Mark a class and save the register. Only saved absences appear here.
          </p>
          <Link to="/" className="mt-3 inline-flex min-h-11 items-center font-semibold text-stamp">
            Open the register
          </Link>
        </div>
      ) : (
        <>
          {next ? (
            <a
              href={whatsAppUrl(next.parentPhone, absenceMessage(school, next, date)) ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => markAlertOpened(next.sessionId, next.studentId)}
              className={`${buttonClass("clay")} mt-5`}
            >
              Open next parent · {next.name}
            </a>
          ) : (
            <p className="mt-5 text-sm font-semibold text-stamp">
              Every saved absence for this day has opened a WhatsApp chat.
            </p>
          )}

          <ul className="mt-4 flex flex-col gap-3">
            {absentees.map((item) => {
              const message = absenceMessage(school, item, date);
              const href = whatsAppUrl(item.parentPhone, message);
              return (
                <li key={`${item.sessionId}-${item.studentId}`} className="rounded-card border border-line bg-page p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-xl">{item.name}</h2>
                      <p className="text-sm text-muted">
                        {item.className} · roll {item.roll} · {item.teacher}
                      </p>
                    </div>
                    <p className="text-xs font-semibold text-muted">
                      {item.alertedAt ? `WhatsApp opened ${formatTime(item.alertedAt)}` : "Not sent"}
                    </p>
                  </div>
                  <p className="mt-3 text-sm">
                    {item.parentName}
                    {href ? ` · ${formatPhone(item.parentPhone)}` : " · no usable WhatsApp number"}
                    {isSamplePhone(item.parentPhone) ? " · sample number" : ""}
                  </p>
                  <pre className="mt-3 overflow-x-auto rounded-lg bg-paper px-3 py-3 text-sm leading-relaxed whitespace-pre-wrap text-ink">
                    {message}
                  </pre>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markAlertOpened(item.sessionId, item.studentId)}
                        className={buttonClass("primary")}
                      >
                        Send on WhatsApp
                      </a>
                    ) : (
                      <Link to="/students" className={buttonClass("ghost")}>
                        Add a WhatsApp number
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
