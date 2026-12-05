import { createServerFn } from "@tanstack/react-start";
import type {
  ActivityEntry,
  ClassRoom,
  DraftMark,
  ExamTest,
  HalfYearlySubject,
  School,
  Session,
  StaffMember,
  Student,
} from "@/lib/hajiri/data";

export type SyncableData = {
  school: School;
  classes: ClassRoom[];
  students: Student[];
  sessions: Session[];
  drafts: Record<string, DraftMark[]>;
  exams: ExamTest[];
  halfYearly?: HalfYearlySubject[];
  principalCode: string;
  staff: StaffMember[];
  activityLog: ActivityEntry[];
  holidays?: string[];
  holidayReasons?: Record<string, string>;
  resultPortalLive?: boolean;
  resultPortalMessage?: string;
};

export type DeletedIds = {
  students?: string[];
  classes?: string[];
  exams?: string[];
  staff?: string[];
};

export type SyncPullResult = {
  source: "neon" | "pglite";
  unchanged?: boolean;
  data: SyncableData | null;
  updatedAt: string | null;
};

export type SyncPushResult = {
  ok: boolean;
  source: "neon" | "pglite";
  updatedAt: string;
  data?: SyncableData;
};

const STATE_ROW_ID = "default";

function mergeById<T extends { id: string }>(
  remoteList: T[] = [],
  localList: T[] = [],
  deletedIds: string[] = [],
): T[] {
  const deleted = new Set(deletedIds);
  const map = new Map<string, T>();
  for (const item of remoteList) {
    if (!deleted.has(item.id)) map.set(item.id, item);
  }
  for (const item of localList) {
    if (!deleted.has(item.id)) map.set(item.id, item);
  }
  return [...map.values()];
}

function mergeSessions(remoteList: Session[] = [], localList: Session[] = []): Session[] {
  const map = new Map<string, Session>();
  for (const item of remoteList) map.set(item.id, item);
  for (const item of localList) {
    const existing = map.get(item.id);
    if (!existing || item.savedAt >= existing.savedAt) {
      map.set(item.id, item);
    }
  }
  return [...map.values()];
}

function mergeExams(
  remoteList: ExamTest[] = [],
  localList: ExamTest[] = [],
  deletedIds: string[] = [],
): ExamTest[] {
  const deleted = new Set(deletedIds);
  const map = new Map<string, ExamTest>();
  for (const item of remoteList) {
    if (!deleted.has(item.id)) map.set(item.id, item);
  }
  for (const item of localList) {
    if (deleted.has(item.id)) continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      const scoreMap = new Map((existing.scores ?? []).map((s) => [s.studentId, s]));
      for (const s of item.scores ?? []) {
        const prev = scoreMap.get(s.studentId);
        const curMarks = (s.marks ?? "").trim();
        const prevMarks = (prev?.marks ?? "").trim();
        if (!prev || curMarks !== "" || !prevMarks) {
          scoreMap.set(s.studentId, s);
        }
      }
      map.set(item.id, { ...existing, ...item, scores: [...scoreMap.values()] });
    }
  }
  return [...map.values()];
}

function mergeHalfYearly(
  remoteList: HalfYearlySubject[] = [],
  localList: HalfYearlySubject[] = [],
): HalfYearlySubject[] {
  const map = new Map<string, HalfYearlySubject>();
  for (const item of remoteList) map.set(item.id, item);
  for (const item of localList) {
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      const scoreMap = new Map((existing.scores ?? []).map((s) => [s.studentId, s]));
      for (const s of item.scores ?? []) {
        const prev = scoreMap.get(s.studentId);
        if (!prev) {
          scoreMap.set(s.studentId, s);
        } else {
          const curTheory = (s.theory ?? "").trim();
          const curPractical = (s.practical ?? "").trim();
          scoreMap.set(s.studentId, {
            ...prev,
            ...s,
            theory: curTheory !== "" ? s.theory : (prev.theory ?? ""),
            practical: curPractical !== "" ? s.practical : (prev.practical ?? ""),
          });
        }
      }
      map.set(item.id, { ...existing, ...item, scores: [...scoreMap.values()] });
    }
  }
  return [...map.values()];
}

function mergeLogs(remoteLogs: ActivityEntry[] = [], localLogs: ActivityEntry[] = []): ActivityEntry[] {
  const map = new Map<string, ActivityEntry>();
  for (const l of [...localLogs, ...remoteLogs]) {
    if (!map.has(l.id)) map.set(l.id, l);
  }
  return [...map.values()]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, 150);
}

function mergeStates(
  remote: SyncableData | null,
  patch: Partial<SyncableData>,
  deleted?: DeletedIds,
  isPrincipal = false,
  allowedClassIds: string[] = [],
): SyncableData {
  if (!remote) {
    return patch as SyncableData;
  }

  const allowed = new Set(allowedClassIds);
  const allowClass = (classId?: string) => isPrincipal || (Boolean(classId) && allowed.has(classId!));

  const incomingStudents = (patch.students ?? []).filter((s) => allowClass(s.classId));
  const deletedStudentIds = (deleted?.students ?? []).filter((id) => {
    if (isPrincipal) return true;
    const existing = remote.students.find((s) => s.id === id);
    return existing ? allowed.has(existing.classId) : false;
  });

  const incomingSessions = (patch.sessions ?? []).filter((s) => allowClass(s.classId));

  const incomingDrafts: Record<string, DraftMark[]> = {};
  if (patch.drafts) {
    for (const [key, val] of Object.entries(patch.drafts)) {
      const clsId = key.split("|")[0];
      if (allowClass(clsId)) incomingDrafts[key] = val;
    }
  }

  const incomingExams = patch.exams ?? [];
  const deletedExamIds = deleted?.exams ?? [];
  const incomingHalfYearly = patch.halfYearly ?? [];

  return {
    school: isPrincipal && patch.school ? patch.school : remote.school,
    classes:
      isPrincipal && (patch.classes || deleted?.classes?.length)
        ? mergeById(remote.classes, patch.classes ?? [], deleted?.classes)
        : remote.classes,
    students:
      incomingStudents.length > 0 || deletedStudentIds.length > 0
        ? mergeById(remote.students, incomingStudents, deletedStudentIds)
        : remote.students,
    sessions:
      incomingSessions.length > 0
        ? mergeSessions(remote.sessions, incomingSessions)
        : remote.sessions,
    drafts:
      Object.keys(incomingDrafts).length > 0
        ? { ...(remote.drafts ?? {}), ...incomingDrafts }
        : remote.drafts,
    exams:
      incomingExams.length > 0 || deletedExamIds.length > 0
        ? mergeExams(remote.exams, incomingExams, deletedExamIds)
        : (remote.exams ?? []),
    halfYearly:
      incomingHalfYearly.length > 0
        ? mergeHalfYearly(remote.halfYearly, incomingHalfYearly)
        : (remote.halfYearly ?? []),
    principalCode: isPrincipal && patch.principalCode ? patch.principalCode : remote.principalCode,
    staff:
      isPrincipal && (patch.staff || deleted?.staff?.length)
        ? mergeById(remote.staff, patch.staff ?? [], deleted?.staff)
        : remote.staff,
    activityLog:
      patch.activityLog && patch.activityLog.length > 0
        ? mergeLogs(remote.activityLog, patch.activityLog)
        : remote.activityLog,
    holidays:
      isPrincipal && patch.holidays !== undefined
        ? patch.holidays
        : (remote.holidays ?? []),
    holidayReasons:
      isPrincipal && patch.holidayReasons !== undefined
        ? patch.holidayReasons
        : (remote.holidayReasons ?? {}),
    resultPortalLive:
      isPrincipal && patch.resultPortalLive !== undefined
        ? patch.resultPortalLive
        : (remote.resultPortalLive ?? true),
    resultPortalMessage:
      isPrincipal && patch.resultPortalMessage !== undefined
        ? patch.resultPortalMessage
        : (remote.resultPortalMessage ?? ""),
  };
}

export const fetchHajiriState = createServerFn({ method: "POST" })
  .inputValidator((payload?: { sinceUpdatedAt?: string | null }) => payload ?? {})
  .handler(async ({ data: input }): Promise<SyncPullResult> => {
    const { getSql, dbSource } = await import("@/lib/db");
    const sql = await getSql();
    const since = input?.sinceUpdatedAt ?? null;
    if (since) {
      const meta = await sql<{ updated_at: string }>`
        select updated_at::text as updated_at
        from hajiri_state
        where id = ${STATE_ROW_ID}
        limit 1
      `;
      if (meta.length === 0) {
        return { source: dbSource, data: null, updatedAt: null };
      }
      if (meta[0].updated_at === since) {
        return { source: dbSource, unchanged: true, data: null, updatedAt: meta[0].updated_at };
      }
    }
    const rows = await sql<{ data: SyncableData; updated_at: string }>`
      select data, updated_at::text as updated_at
      from hajiri_state
      where id = ${STATE_ROW_ID}
      limit 1
    `;
    if (rows.length === 0) {
      return { source: dbSource, data: null, updatedAt: null };
    }
    return {
      source: dbSource,
      data: rows[0].data,
      updatedAt: rows[0].updated_at,
    };
  });

export const pushHajiriState = createServerFn({ method: "POST" })
  .inputValidator(
    (payload: {
      data: Partial<SyncableData>;
      deleted?: DeletedIds;
      isPrincipal?: boolean;
      allowedClassIds?: string[];
      clientUpdatedAt?: string | null;
    }) => payload,
  )
  .handler(async ({ data: input }): Promise<SyncPushResult> => {
    const { getSql, dbSource } = await import("@/lib/db");
    const sql = await getSql();
    const existingRows = await sql<{ data: SyncableData; updated_at: string }>`
      select data, updated_at::text as updated_at from hajiri_state where id = ${STATE_ROW_ID} limit 1
    `;
    const remote = existingRows[0]?.data ?? null;
    const prevUpdatedAt = existingRows[0]?.updated_at ?? null;
    const raw = input as unknown as {
      data?: Partial<SyncableData>;
      deleted?: DeletedIds;
      isPrincipal?: boolean;
      allowedClassIds?: string[];
      clientUpdatedAt?: string | null;
    } & Partial<SyncableData>;
    const localPatch: Partial<SyncableData> = raw.data ?? (raw as Partial<SyncableData>);
    const merged = mergeStates(
      remote,
      localPatch,
      raw.deleted,
      Boolean(raw.isPrincipal),
      raw.allowedClassIds ?? [],
    );
    const json = JSON.stringify(merged);
    const rows = await sql<{ updated_at: string }>`
      insert into hajiri_state (id, data, updated_at)
      values (${STATE_ROW_ID}, ${json}::jsonb, now())
      on conflict (id) do update
        set data = excluded.data,
            updated_at = now()
      returning updated_at::text as updated_at
    `;
    const noRemoteConflict = Boolean(
      remote && raw.clientUpdatedAt && prevUpdatedAt && raw.clientUpdatedAt === prevUpdatedAt,
    );
    return {
      ok: true,
      source: dbSource,
      updatedAt: rows[0]?.updated_at ?? new Date().toISOString(),
      ...(noRemoteConflict ? {} : { data: merged }),
    };
  });
