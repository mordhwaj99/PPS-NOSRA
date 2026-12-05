import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
  canonicalPhone,
  createSeed,
  MAX_STUDENTS_PER_CLASS,
  isSundayISO,
  sessionKey,
  type ActivityEntry,
  type ClassRoom,
  type DraftMark,
  type ExamTest,
  type HalfYearlySubject,
  type Mark,
  type Role,
  type School,
  type SchoolData,
  type Session,
  type StaffMember,
  type Student,
} from "@/lib/hajiri/data";
import {
  fetchHajiriState,
  pushHajiriState,
  type DeletedIds,
  type SyncableData,
} from "@/lib/hajiri/sync";

export type SyncStatus = "idle" | "syncing" | "synced" | "local-only" | "error";

export type LoggedInUser = {
  id: string;
  name: string;
  code: string;
  isPrincipal: boolean;
  assignedClassIds: string[];
};

type HajiriState = SchoolData & {
  hydrated: boolean;
  notice: string | null;
  syncStatus: SyncStatus;
  dbSource: "neon" | "pglite" | null;
  lastSyncedAt: string | null;
  pendingSync: boolean;
  currentUser: LoggedInUser | null;
  setHydrated: () => void;
  setNotice: (notice: string | null) => void;
  setRole: (role: Role) => void;
  loginWithCode: (rawCode: string) => string | null;
  logout: () => void;
  setPrincipalCode: (newCode: string) => string | null;
  addStaffMember: (name: string, customCode?: string) => string | null;
  generateStaffCodes: (targetCount: number) => void;
  updateStaffMember: (
    id: string,
    patch: Partial<Pick<StaffMember, "name" | "code" | "active" | "assignedClassIds">>,
  ) => string | null;
  removeStaffMember: (id: string) => void;
  setSchool: (patch: Partial<School>) => void;
  setDraft: (classId: string, date: string, marks: DraftMark[]) => void;
  saveSession: (classId: string, date: string, marks: DraftMark[]) => void;
  markAlertOpened: (sessionId: string, studentId: string) => void;
  addExamTest: (input: {
    classId: string;
    subject: string;
    testName: string;
    maxMarks: string;
    date: string;
  }) => string | null;
  setExamScore: (examId: string, studentId: string, marks: string) => void;
  markExamSent: (examId: string, studentId: string) => void;
  removeExamTest: (examId: string) => void;
  setHalfYearlyMax: (classId: string, subject: string, maxMarks: string) => void;
  setHalfYearlyHasPractical: (classId: string, subject: string, hasPractical: boolean) => void;
  setHalfYearlyScore: (
    classId: string,
    subject: string,
    studentId: string,
    patch: { theory?: string; practical?: string },
  ) => void;
  addClass: (name: string, teacher: string) => void;
  updateClass: (id: string, patch: Partial<Pick<ClassRoom, "name" | "teacher" | "subjects">>) => void;
  removeClass: (id: string) => void;
  addStudent: (input: Omit<Student, "id">) => string | null;
  updateStudent: (
    id: string,
    patch: Partial<Omit<Student, "id" | "classId">> & { classId?: string },
  ) => string | null;
  removeStudent: (id: string) => void;
  importStudentFields: (
    updates: { studentId: string; srNo?: string; parentName?: string; parentPhone?: string }[],
  ) => string | null;
  toggleHoliday: (date: string, reason?: string) => void;
  setResultPortal: (patch: { live?: boolean; message?: string }) => void;
  restoreSample: () => void;
  pullFromServer: () => Promise<void>;
  pushToServer: () => Promise<void>;
};

function memoryStorage(): Storage {
  const bag = new Map<string, string>();
  return {
    get length() {
      return bag.size;
    },
    clear: () => bag.clear(),
    getItem: (key) => bag.get(key) ?? null,
    key: (index) => [...bag.keys()][index] ?? null,
    removeItem: (key) => {
      bag.delete(key);
    },
    setItem: (key, value) => {
      bag.set(key, value);
    },
  };
}

function snapshotMarks(
  students: Student[],
  classId: string,
  drafts: DraftMark[],
): Mark[] {
  const room = students
    .filter((student) => student.classId === classId)
    .sort((a, b) => a.roll - b.roll || a.name.localeCompare(b.name));
  const chosen = new Map(drafts.map((mark) => [mark.studentId, mark.status]));
  return room.map((student) => ({
    studentId: student.id,
    status: chosen.get(student.id) ?? "present",
    name: student.name,
    roll: student.roll,
    parentName: student.parentName,
    parentPhone: student.parentPhone,
  }));
}

export function canEditExam(user: LoggedInUser | null, exam: ExamTest): boolean {
  if (!user) return false;
  if (user.isPrincipal) return true;
  if (!exam.createdById) return true;
  return exam.createdById === user.id;
}

export function canViewExam(user: LoggedInUser | null, exam: ExamTest): boolean {
  if (!user) return false;
  if (user.isPrincipal) return true;
  if (exam.createdById === user.id) return true;
  return (user.assignedClassIds ?? []).includes(exam.classId);
}

function canManageClass(user: LoggedInUser | null, classId: string): boolean {
  if (!user) return false;
  if (user.isPrincipal) return true;
  return (user.assignedClassIds ?? []).includes(classId);
}

function srTaken(students: Student[], srNo: string, exceptId?: string): boolean {
  const clean = srNo.trim().toLowerCase();
  if (!clean) return false;
  return students.some(
    (student) => (student.srNo ?? "").trim().toLowerCase() === clean && student.id !== exceptId,
  );
}

function rollTaken(students: Student[], classId: string, roll: number, exceptId?: string): boolean {
  return students.some(
    (student) => student.classId === classId && student.roll === roll && student.id !== exceptId,
  );
}

function pickSyncable(state: HajiriState): SyncableData {
  return {
    school: state.school,
    classes: state.classes,
    students: state.students,
    sessions: state.sessions,
    drafts: state.drafts,
    exams: state.exams ?? [],
    halfYearly: state.halfYearly ?? [],
    principalCode: state.principalCode ?? "9999",
    staff: state.staff ?? [],
    activityLog: (state.activityLog ?? []).slice(0, 150),
    holidays: state.holidays ?? [],
    holidayReasons: state.holidayReasons ?? {},
    resultPortalLive: state.resultPortalLive ?? true,
    resultPortalMessage: state.resultPortalMessage ?? "",
  };
}

function makeLogEntry(
  user: LoggedInUser | null,
  action: string,
  detail: string,
): ActivityEntry {
  return {
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    at: new Date().toISOString(),
    actorId: user?.id ?? "unknown",
    actorName: user?.name ?? "Unknown user",
    actorCode: user?.code ?? "----",
    action,
    detail,
  };
}

function prependLog(
  existing: ActivityEntry[] | undefined,
  user: LoggedInUser | null,
  action: string,
  detail: string,
): ActivityEntry[] {
  return [makeLogEntry(user, action, detail), ...(existing ?? [])].slice(0, 150);
}

function generateUniqueCode(used: Set<string>): string {
  for (let i = 0; i < 200; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!used.has(code)) {
      used.add(code);
      return code;
    }
  }
  return String(Math.floor(10000 + Math.random() * 90000));
}

type DirtyTracker = {
  full: boolean;
  school: boolean;
  classes: boolean;
  principalCode: boolean;
  staff: boolean;
  holidays: boolean;
  resultPortal: boolean;
  studentIds: Set<string>;
  sessionIds: Set<string>;
  draftKeys: Set<string>;
  examIds: Set<string>;
  halfYearlyIds: Set<string>;
  logIds: Set<string>;
};

function makeEmptyDirty(): DirtyTracker {
  return {
    full: false,
    school: false,
    classes: false,
    principalCode: false,
    staff: false,
    holidays: false,
    resultPortal: false,
    studentIds: new Set(),
    sessionIds: new Set(),
    draftKeys: new Set(),
    examIds: new Set(),
    halfYearlyIds: new Set(),
    logIds: new Set(),
  };
}

function hasAnyDirty(d: DirtyTracker): boolean {
  return (
    d.full ||
    d.school ||
    d.classes ||
    d.principalCode ||
    d.staff ||
    d.holidays ||
    d.resultPortal ||
    d.studentIds.size > 0 ||
    d.sessionIds.size > 0 ||
    d.draftKeys.size > 0 ||
    d.examIds.size > 0 ||
    d.halfYearlyIds.size > 0 ||
    d.logIds.size > 0
  );
}

function cloneDirty(d: DirtyTracker): DirtyTracker {
  return {
    full: d.full,
    school: d.school,
    classes: d.classes,
    principalCode: d.principalCode,
    staff: d.staff,
    holidays: d.holidays,
    resultPortal: d.resultPortal,
    studentIds: new Set(d.studentIds),
    sessionIds: new Set(d.sessionIds),
    draftKeys: new Set(d.draftKeys),
    examIds: new Set(d.examIds),
    halfYearlyIds: new Set(d.halfYearlyIds),
    logIds: new Set(d.logIds),
  };
}

function subtractDirty(target: DirtyTracker, pushed: DirtyTracker) {
  if (pushed.full) target.full = false;
  if (pushed.school) target.school = false;
  if (pushed.classes) target.classes = false;
  if (pushed.principalCode) target.principalCode = false;
  if (pushed.staff) target.staff = false;
  if (pushed.holidays) target.holidays = false;
  if (pushed.resultPortal) target.resultPortal = false;
  for (const id of pushed.studentIds) target.studentIds.delete(id);
  for (const id of pushed.sessionIds) target.sessionIds.delete(id);
  for (const k of pushed.draftKeys) target.draftKeys.delete(k);
  for (const id of pushed.examIds) target.examIds.delete(id);
  for (const id of pushed.halfYearlyIds) target.halfYearlyIds.delete(id);
  for (const id of pushed.logIds) target.logIds.delete(id);
}

function buildDeltaPayload(state: HajiriState, snap: DirtyTracker): Partial<SyncableData> {
  if (snap.full) return pickSyncable(state);
  const patch: Partial<SyncableData> = {};
  if (snap.school) patch.school = state.school;
  if (snap.classes) patch.classes = state.classes;
  if (snap.principalCode) patch.principalCode = state.principalCode ?? "9999";
  if (snap.staff) patch.staff = state.staff ?? [];
  if (snap.holidays) {
    patch.holidays = state.holidays ?? [];
    patch.holidayReasons = state.holidayReasons ?? {};
  }
  if (snap.resultPortal) {
    patch.resultPortalLive = state.resultPortalLive ?? true;
    patch.resultPortalMessage = state.resultPortalMessage ?? "";
  }
  if (snap.studentIds.size > 0) {
    patch.students = state.students.filter((s) => snap.studentIds.has(s.id));
  }
  if (snap.sessionIds.size > 0) {
    patch.sessions = state.sessions.filter((s) => snap.sessionIds.has(s.id));
  }
  if (snap.draftKeys.size > 0) {
    const drafts: Record<string, DraftMark[]> = {};
    for (const k of snap.draftKeys) {
      if (state.drafts[k]) drafts[k] = state.drafts[k];
    }
    patch.drafts = drafts;
  }
  if (snap.examIds.size > 0) {
    patch.exams = (state.exams ?? []).filter((e) => snap.examIds.has(e.id));
  }
  if (snap.halfYearlyIds.size > 0) {
    patch.halfYearly = (state.halfYearly ?? []).filter((h) => snap.halfYearlyIds.has(h.id));
  }
  if (snap.logIds.size > 0) {
    patch.activityLog = (state.activityLog ?? []).filter((l) => snap.logIds.has(l.id));
  }
  return patch;
}

let applyingRemote = false;
let initialPullDone = false;
let pushInFlight = false;
let mutationSeq = 0;
let hasPendingLocalChanges = false;
const dirty: DirtyTracker = makeEmptyDirty();
const pendingDeleted: Required<DeletedIds> = { students: [], classes: [], exams: [], staff: [] };
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let lastKnownSignature = "";

function markLogDirty(logs: ActivityEntry[] | undefined) {
  if (logs && logs[0]) dirty.logIds.add(logs[0].id);
}

const seed = createSeed();

export const useHajiri = create<HajiriState>()(
  persist(
    (set, get) => ({
      ...seed,
      hydrated: false,
      notice: null,
      syncStatus: "idle",
      dbSource: null,
      lastSyncedAt: null,
      pendingSync: false,
      currentUser: null,
      setHydrated: () => set({ hydrated: true }),
      setNotice: (notice) => set({ notice }),
      setRole: (role) => set({ role }),
      loginWithCode: (rawCode) => {
        const code = rawCode.trim();
        if (!code) return "Please enter your login code.";
        const state = get();
        const pCode = (state.principalCode ?? "9999").trim();
        if (code === pCode) {
          set({
            currentUser: {
              id: "principal",
              name: state.school.principalName || "Principal",
              code: pCode,
              isPrincipal: true,
              assignedClassIds: [],
            },
            role: "principal",
            notice: `Welcome, ${state.school.principalName || "Principal"}`,
          });
          return null;
        }
        const member = (state.staff ?? []).find((s) => s.code.trim() === code);
        if (!member) {
          return "Invalid code. Please check with the Principal.";
        }
        if (!member.active) {
          return "This code has been disabled by the Principal.";
        }
        set({
          currentUser: {
            id: member.id,
            name: member.name,
            code: member.code,
            isPrincipal: false,
            assignedClassIds: member.assignedClassIds ?? [],
          },
          role: "teacher",
          notice: `Logged in as ${member.name}`,
        });
        return null;
      },
      logout: () => set({ currentUser: null, role: "teacher" }),
      setPrincipalCode: (newCode) => {
        const trimmed = newCode.trim();
        if (trimmed.length < 4) return "Principal code must be at least 4 digits/characters.";
        const state = get();
        if ((state.staff ?? []).some((s) => s.code.trim() === trimmed)) {
          return "That code is already assigned to a staff member.";
        }
        set((s) => ({
          principalCode: trimmed,
          currentUser: s.currentUser?.isPrincipal
            ? { ...s.currentUser, code: trimmed }
            : s.currentUser,
          activityLog: prependLog(
            s.activityLog,
            s.currentUser,
            "Principal code updated",
            "Changed Principal login code",
          ),
          notice: "Principal login code updated.",
        }));
        dirty.principalCode = true;
        markLogDirty(get().activityLog);
        return null;
      },
      addStaffMember: (name, customCode) => {
        const trimmedName = name.trim();
        if (!trimmedName) return "Staff name is required.";
        const state = get();
        const used = new Set<string>([
          (state.principalCode ?? "9999").trim(),
          ...(state.staff ?? []).map((s) => s.code.trim()),
        ]);
        const code = customCode?.trim() || generateUniqueCode(used);
        if (code.length < 4) return "Code must be at least 4 characters.";
        if (used.has(code)) return "That code is already in use.";
        const member: StaffMember = {
          id: `stf-${crypto.randomUUID().slice(0, 8)}`,
          name: trimmedName,
          code,
          active: true,
          createdAt: new Date().toISOString(),
        };
        set((s) => ({
          staff: [...(s.staff ?? []), { ...member, assignedClassIds: [] }],
          activityLog: prependLog(
            s.activityLog,
            s.currentUser,
            "Added staff code",
            `${member.name} (Code: ${member.code})`,
          ),
          notice: `Added ${member.name} with code ${member.code}.`,
        }));
        dirty.staff = true;
        markLogDirty(get().activityLog);
        return null;
      },
      generateStaffCodes: (targetCount) => {
        const state = get();
        const existing = state.staff ?? [];
        const used = new Set<string>([
          (state.principalCode ?? "9999").trim(),
          ...existing.map((s) => s.code.trim()),
        ]);
        const toCreate = Math.max(0, targetCount - existing.length);
        if (toCreate === 0) {
          set({ notice: `You already have ${existing.length} staff codes.` });
          return;
        }
        const added: StaffMember[] = [];
        for (let i = 0; i < toCreate; i++) {
          const num = existing.length + i + 1;
          added.push({
            id: `stf-${crypto.randomUUID().slice(0, 8)}`,
            name: `Staff ${num}`,
            code: generateUniqueCode(used),
            active: true,
            assignedClassIds: [],
            createdAt: new Date().toISOString(),
          });
        }
        set((s) => ({
          staff: [...existing, ...added],
          activityLog: prependLog(
            s.activityLog,
            s.currentUser,
            "Generated staff codes",
            `Created ${added.length} new staff login codes`,
          ),
          notice: `${added.length} new staff codes created.`,
        }));
        dirty.staff = true;
        markLogDirty(get().activityLog);
      },
      updateStaffMember: (id, patch) => {
        const state = get();
        const existing = state.staff ?? [];
        const target = existing.find((s) => s.id === id);
        if (!target) return "Staff member not found.";
        const nextName = (patch.name ?? target.name).trim();
        const nextCode = (patch.code ?? target.code).trim();
        if (!nextName) return "Name cannot be empty.";
        if (nextCode.length < 4) return "Code must be at least 4 characters.";
        const conflict =
          nextCode === (state.principalCode ?? "9999").trim() ||
          existing.some((s) => s.id !== id && s.code.trim() === nextCode);
        if (conflict) return "That code is already in use.";
        const nextClasses = patch.assignedClassIds ?? target.assignedClassIds ?? [];
        set((s) => ({
          staff: existing.map((m) =>
            m.id === id
              ? {
                  ...m,
                  name: nextName,
                  code: nextCode,
                  active: patch.active ?? m.active,
                  assignedClassIds: nextClasses,
                }
              : m,
          ),
          currentUser:
            s.currentUser && s.currentUser.id === id
              ? { ...s.currentUser, name: nextName, code: nextCode, assignedClassIds: nextClasses }
              : s.currentUser,
          activityLog: prependLog(
            s.activityLog,
            s.currentUser,
            "Updated staff code",
            `${nextName} (Code: ${nextCode}, Classes: ${nextClasses.length})`,
          ),
        }));
        dirty.staff = true;
        markLogDirty(get().activityLog);
        return null;
      },
      removeStaffMember: (id) => {
        pendingDeleted.staff.push(id);
        dirty.staff = true;
        const state = get();
        const target = (state.staff ?? []).find((s) => s.id === id);
        set((s) => ({
          staff: (s.staff ?? []).filter((m) => m.id !== id),
          activityLog: target
            ? prependLog(
                s.activityLog,
                s.currentUser,
                "Removed staff code",
                `${target.name} (Code: ${target.code})`,
              )
            : s.activityLog,
          notice: "Staff code removed.",
        }));
        markLogDirty(get().activityLog);
      },
      setSchool: (patch) => {
        dirty.school = true;
        set((state) => {
          const nextSchool = { ...state.school, ...patch };
          const nextUser =
            patch.principalName !== undefined && state.currentUser?.isPrincipal
              ? { ...state.currentUser, name: patch.principalName.trim() || "Principal" }
              : state.currentUser;
          return {
            school: nextSchool,
            currentUser: nextUser,
            activityLog: prependLog(
              state.activityLog,
              nextUser,
              "Updated school settings",
              Object.keys(patch).join(", "),
            ),
          };
        });
        markLogDirty(get().activityLog);
      },
      setDraft: (classId, date, marks) => {
        dirty.draftKeys.add(sessionKey(classId, date));
        set((state) => ({
          drafts: { ...state.drafts, [sessionKey(classId, date)]: marks },
        }));
      },
      toggleHoliday: (date, reason) => {
        const state = get();
        if (!state.currentUser?.isPrincipal) {
          set({ notice: "Only Principal can mark a school holiday/leave." });
          return;
        }
        const existing = state.holidays ?? [];
        const existingReasons = state.holidayReasons ?? {};
        const isSet = existing.includes(date);
        const next = isSet ? existing.filter((d) => d !== date) : [...existing, date];
        const nextReasons = { ...existingReasons };
        const cleanReason = (reason ?? "").trim() || "HOLIDAY";
        if (isSet) {
          delete nextReasons[date];
        } else {
          nextReasons[date] = cleanReason;
        }
        dirty.holidays = true;
        set({
          holidays: next,
          holidayReasons: nextReasons,
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            isSet ? "Removed school leave" : "Marked school leave",
            isSet ? date : `${date} (${cleanReason})`,
          ),
          notice: isSet
            ? `${date} holiday removed.`
            : `${date} marked as School Leave (${cleanReason}).`,
        });
        markLogDirty(get().activityLog);
        void get().pushToServer();
      },
      setResultPortal: (patch) => {
        const state = get();
        if (!state.currentUser?.isPrincipal) {
          set({ notice: "Only Principal can control the Parents Result link." });
          return;
        }
        const nextLive = patch.live !== undefined ? patch.live : (state.resultPortalLive ?? true);
        const nextMsg = patch.message !== undefined ? patch.message : (state.resultPortalMessage ?? "");
        dirty.resultPortal = true;
        set({
          resultPortalLive: nextLive,
          resultPortalMessage: nextMsg,
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Updated Parents Result Portal",
            `Link: ${nextLive ? "LIVE" : "OFF"}${nextMsg ? ` · ${nextMsg}` : ""}`,
          ),
          notice: `Parents Result link is now ${nextLive ? "LIVE" : "OFF"}.`,
        });
        markLogDirty(get().activityLog);
        void get().pushToServer();
      },
      saveSession: (classId, date, marks) => {
        const state = get();
        if (isSundayISO(date)) {
          set({ notice: "Sunday is an automatic holiday. No attendance needed." });
          return;
        }
        if ((state.holidays ?? []).includes(date)) {
          set({ notice: "Today is marked as School Leave by Principal." });
          return;
        }
        if (!canManageClass(state.currentUser, classId)) {
          set({ notice: "You can only mark attendance for your assigned class." });
          return;
        }
        const room = state.classes.find((item) => item.id === classId);
        if (!room) {
          set({ notice: "That class is no longer on the register." });
          return;
        }
        const roomStudents = state.students.filter((student) => student.classId === classId);
        if (roomStudents.length === 0) {
          set({ notice: "Add students before saving this class." });
          return;
        }
        const id = sessionKey(classId, date);
        const existing = state.sessions.find((session) => session.id === id);
        const savedMarks = snapshotMarks(state.students, classId, marks);
        const absentIds = new Set(
          savedMarks.filter((mark) => mark.status === "absent").map((mark) => mark.studentId),
        );
        const next: Session = {
          id,
          classId,
          className: room.name,
          teacher: room.teacher,
          date,
          savedAt: new Date().toISOString(),
          marks: savedMarks,
          alerts: (existing?.alerts ?? []).filter((alert) => absentIds.has(alert.studentId)),
        };
        const drafts = { ...state.drafts };
        delete drafts[id];
        const absent = savedMarks.filter((mark) => mark.status === "absent").length;
        const present = savedMarks.filter((mark) => mark.status === "present").length;
        const leave = savedMarks.filter((mark) => mark.status === "leave" || mark.status === "late").length;
        set({
          sessions: [...state.sessions.filter((session) => session.id !== id), next],
          drafts,
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Saved attendance",
            `${room.name} (${date}): ${present} present, ${absent} absent, ${leave} leave`,
          ),
          notice:
            absent === 0
              ? `${room.name} saved. Nobody is absent.`
              : `${room.name} saved. ${absent} ${absent === 1 ? "parent can" : "parents can"} be told on WhatsApp.`,
        });
        dirty.sessionIds.add(id);
        dirty.draftKeys.add(id);
        markLogDirty(get().activityLog);
      },
      markAlertOpened: (sessionId, studentId) => {
        dirty.sessionIds.add(sessionId);
        set((state) => {
          const session = state.sessions.find((s) => s.id === sessionId);
          const student = session?.marks.find((m) => m.studentId === studentId);
          return {
            sessions: state.sessions.map((s) => {
              if (s.id !== sessionId) return s;
              const alerts = s.alerts.filter((alert) => alert.studentId !== studentId);
              alerts.push({ studentId, openedAt: new Date().toISOString() });
              return { ...s, alerts };
            }),
            activityLog: prependLog(
              state.activityLog,
              state.currentUser,
              "Sent absence alert",
              `${student?.name ?? studentId} (${session?.className ?? sessionId})`,
            ),
          };
        });
        markLogDirty(get().activityLog);
      },
      addExamTest: (input) => {
        const state = get();
        const room = state.classes.find((c) => c.id === input.classId);
        if (!room) return null;
        const subject = input.subject.trim();
        const testName = input.testName.trim();
        const maxMarks = input.maxMarks.trim();
        if (!subject || !testName || !maxMarks) {
          set({ notice: "Subject, test name, and maximum marks are required." });
          return null;
        }
        const id = `exam-${crypto.randomUUID().slice(0, 8)}`;
        const next: ExamTest = {
          id,
          classId: room.id,
          className: room.name,
          teacher: room.teacher,
          subject,
          testName,
          maxMarks,
          date: input.date,
          createdById: state.currentUser?.id,
          createdByName: state.currentUser?.name,
          createdAt: new Date().toISOString(),
          scores: [],
        };
        mutationSeq += 1;
        set({
          exams: [next, ...(state.exams ?? [])],
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Added exam test",
            `${room.name} — ${subject} (${testName}, Max ${maxMarks})`,
          ),
          notice: `${testName} (${subject}) added for ${room.name}.`,
        });
        dirty.examIds.add(id);
        markLogDirty(get().activityLog);
        return id;
      },
      setExamScore: (examId, studentId, marks) => {
        dirty.examIds.add(examId);
        set((state) => {
          const exam = (state.exams ?? []).find((e) => e.id === examId);
          if (exam && !canEditExam(state.currentUser, exam)) {
            return { notice: "Only the teacher who created this test or Principal can edit marks." };
          }
          const student = state.students.find((s) => s.id === studentId);
          return {
            exams: (state.exams ?? []).map((e) => {
              if (e.id !== examId) return e;
              const existing = e.scores.find((s) => s.studentId === studentId);
              const rest = e.scores.filter((s) => s.studentId !== studentId);
              return {
                ...e,
                scores: [...rest, { studentId, marks, sentAt: existing?.sentAt }],
              };
            }),
            activityLog: prependLog(
              state.activityLog,
              state.currentUser,
              "Updated exam marks",
              `${student?.name ?? studentId}: ${marks || "cleared"} in ${exam?.subject ?? ""} (${exam?.testName ?? examId})`,
            ),
          };
        });
        markLogDirty(get().activityLog);
      },
      markExamSent: (examId, studentId) => {
        dirty.examIds.add(examId);
        set((state) => ({
          exams: (state.exams ?? []).map((exam) => {
            if (exam.id === examId && !canEditExam(state.currentUser, exam)) return exam;
            if (exam.id !== examId) return exam;
            const existing = exam.scores.find((s) => s.studentId === studentId);
            const rest = exam.scores.filter((s) => s.studentId !== studentId);
            return {
              ...exam,
              scores: [
                ...rest,
                { studentId, marks: existing?.marks ?? "", sentAt: new Date().toISOString() },
              ],
            };
          }),
        }));
      },
      setHalfYearlyMax: (classId, subject, maxMarks) => {
        dirty.halfYearlyIds.add(`${classId}__${subject}`);
        set((state) => {
          const id = `${classId}__${subject}`;
          const list = state.halfYearly ?? [];
          const existing = list.find((item) => item.id === id);
          const next: HalfYearlySubject = existing
            ? { ...existing, maxMarks }
            : { id, classId, subject, maxMarks, scores: [] };
          return {
            halfYearly: [...list.filter((item) => item.id !== id), next],
            activityLog: prependLog(
              state.activityLog,
              state.currentUser,
              "Updated Half Yearly max marks",
              `${subject}: Max ${maxMarks}`,
            ),
          };
        });
        markLogDirty(get().activityLog);
      },
      setHalfYearlyHasPractical: (classId, subject, hasPractical) => {
        dirty.halfYearlyIds.add(`${classId}__${subject}`);
        set((state) => {
          const id = `${classId}__${subject}`;
          const list = state.halfYearly ?? [];
          const existing = list.find((item) => item.id === id);
          const next: HalfYearlySubject = existing
            ? { ...existing, hasPractical }
            : { id, classId, subject, maxMarks: "100", hasPractical, scores: [] };
          return {
            halfYearly: [...list.filter((item) => item.id !== id), next],
          };
        });
      },
      setHalfYearlyScore: (classId, subject, studentId, patch) => {
        dirty.halfYearlyIds.add(`${classId}__${subject}`);
        set((state) => {
          const id = `${classId}__${subject}`;
          const list = state.halfYearly ?? [];
          const existing = list.find((item) => item.id === id) ?? {
            id,
            classId,
            subject,
            maxMarks: "100",
            scores: [],
          };
          const prevScore = existing.scores.find((s) => s.studentId === studentId) ?? {
            studentId,
            theory: "",
            practical: "",
          };
          const nextScore = {
            studentId,
            theory: patch.theory !== undefined ? patch.theory : prevScore.theory,
            practical: patch.practical !== undefined ? patch.practical : prevScore.practical,
          };
          const nextEntry: HalfYearlySubject = {
            ...existing,
            scores: [...existing.scores.filter((s) => s.studentId !== studentId), nextScore],
          };
          const stu = state.students.find((s) => s.id === studentId);
          return {
            halfYearly: [...list.filter((item) => item.id !== id), nextEntry],
            activityLog: prependLog(
              state.activityLog,
              state.currentUser,
              "Updated Half Yearly marks",
              `${stu?.name ?? studentId} (${subject}): T=${nextScore.theory || 0}, P=${nextScore.practical || 0}`,
            ),
          };
        });
        markLogDirty(get().activityLog);
      },
      removeExamTest: (examId) => {
        pendingDeleted.exams.push(examId);
        set((state) => {
          const exam = (state.exams ?? []).find((e) => e.id === examId);
          if (exam && !canEditExam(state.currentUser, exam)) {
            return { notice: "Only the teacher who created this test or Principal can delete it." };
          }
          return {
            exams: (state.exams ?? []).filter((e) => e.id !== examId),
            activityLog: prependLog(
              state.activityLog,
              state.currentUser,
              "Removed exam test",
              `${exam?.className ?? ""} ${exam?.subject ?? ""} (${exam?.testName ?? examId})`,
            ),
            notice: "Test removed.",
          };
        });
        markLogDirty(get().activityLog);
      },
      addClass: (name, teacher) => {
        if (!get().currentUser?.isPrincipal) {
          set({ notice: "Only Principal can add classes." });
          return;
        }
        const trimmed = name.trim();
        const teacherName = teacher.trim();
        if (!trimmed || !teacherName) {
          set({ notice: "Class name and teacher are both required." });
          return;
        }
        const id = `cls-${crypto.randomUUID().slice(0, 8)}`;
        set((state) => ({
          classes: [...state.classes, { id, name: trimmed, teacher: teacherName }],
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Added class",
            `${trimmed} (Teacher: ${teacherName})`,
          ),
          notice: `${trimmed} added.`,
        }));
        dirty.classes = true;
        markLogDirty(get().activityLog);
      },
      updateClass: (id, patch) => {
        dirty.classes = true;
        set((state) => {
          if (!state.currentUser?.isPrincipal) {
            return { notice: "Only Principal can edit class details or subjects." };
          }
          const target = state.classes.find((r) => r.id === id);
          return {
            classes: state.classes.map((room) => (room.id === id ? { ...room, ...patch } : room)),
            activityLog: prependLog(
              state.activityLog,
              state.currentUser,
              patch.subjects ? "Updated class subjects" : "Updated class",
              `${patch.name ?? target?.name ?? id}${patch.subjects ? `: ${patch.subjects.join(", ")}` : ""}`,
            ),
          };
        });
        markLogDirty(get().activityLog);
      },
      removeClass: (id) => {
        const state = get();
        if (!state.currentUser?.isPrincipal) {
          set({ notice: "Only Principal can remove classes." });
          return;
        }
        if (state.students.some((student) => student.classId === id)) {
          set({ notice: "Move or remove the students in this class first." });
          return;
        }
        pendingDeleted.classes.push(id);
        dirty.classes = true;
        const room = state.classes.find((c) => c.id === id);
        set({
          classes: state.classes.filter((r) => r.id !== id),
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Removed class",
            room?.name ?? id,
          ),
          notice: "Class removed. Older Excel rows stay in saved registers.",
        });
        markLogDirty(get().activityLog);
      },
      addStudent: (input) => {
        if (!canManageClass(get().currentUser, input.classId)) {
          return "You can only add students to your assigned class.";
        }
        const name = input.name.trim();
        const parentName = input.parentName.trim();
        const phone = canonicalPhone(input.parentPhone) ?? digitsFallback(input.parentPhone);
        if (!name || !parentName) return "Student and parent names are required.";
        if (!Number.isInteger(input.roll) || input.roll < 1 || input.roll > 100000) {
          return "Roll number should be between 1 and 100000.";
        }
        if (!get().classes.some((room) => room.id === input.classId)) return "Choose a class.";
        if (get().students.filter((s) => s.classId === input.classId).length >= MAX_STUDENTS_PER_CLASS) {
          return `Trial limit: Maximum ${MAX_STUDENTS_PER_CLASS} students allowed per class.`;
        }
        if (rollTaken(get().students, input.classId, input.roll)) {
          return "That roll number is already used in this class.";
        }
        const srNo = (input.srNo ?? "").trim();
        if (srNo && srTaken(get().students, srNo)) {
          return "That SR No. is already assigned to another student.";
        }
        if (!phone) return "Enter a WhatsApp number with country code, for example 919812345678.";
        const id = `stu-${crypto.randomUUID().slice(0, 8)}`;
        set((state) => ({
          students: [
            ...state.students,
            { id, classId: input.classId, roll: input.roll, srNo: srNo || undefined, name, parentName, parentPhone: phone },
          ],
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Added student",
            `${name} (Roll ${input.roll})`,
          ),
          notice: `${name} added to the register.`,
        }));
        dirty.studentIds.add(id);
        markLogDirty(get().activityLog);
        return null;
      },
      updateStudent: (id, patch) => {
        const state = get();
        const current = state.students.find((student) => student.id === id);
        if (!current) return "That student is no longer on the register.";
        if (!canManageClass(state.currentUser, current.classId)) {
          return "You can only edit students in your assigned class.";
        }
        const next = {
          ...current,
          ...patch,
          name: (patch.name ?? current.name).trim(),
          parentName: (patch.parentName ?? current.parentName).trim(),
          roll: patch.roll ?? current.roll,
          srNo: (patch.srNo !== undefined ? patch.srNo : (current.srNo ?? "")).trim() || undefined,
          classId: patch.classId ?? current.classId,
          parentPhone: patch.parentPhone ?? current.parentPhone,
        };
        const phone = canonicalPhone(next.parentPhone);
        if (!next.name || !next.parentName) return "Student and parent names are required.";
        if (!Number.isInteger(next.roll) || next.roll < 1 || next.roll > 100000) {
          return "Roll number should be between 1 and 100000.";
        }
        if (
          next.classId !== current.classId &&
          state.students.filter((s) => s.classId === next.classId).length >= MAX_STUDENTS_PER_CLASS
        ) {
          return `Trial limit: Maximum ${MAX_STUDENTS_PER_CLASS} students allowed per class.`;
        }
        if (rollTaken(state.students, next.classId, next.roll, id)) {
          return "That roll number is already used in this class.";
        }
        if (next.srNo && srTaken(state.students, next.srNo, id)) {
          return "That SR No. is already assigned to another student.";
        }
        if (!phone) return "Enter a WhatsApp number with country code, for example 919812345678.";
        set({
          students: state.students.map((student) =>
            student.id === id ? { ...next, parentPhone: phone } : student,
          ),
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Updated student",
            `${next.name} (Roll ${next.roll})`,
          ),
          notice: `${next.name} updated.`,
        });
        dirty.studentIds.add(id);
        markLogDirty(get().activityLog);
        return null;
      },
      removeStudent: (id) => {
        pendingDeleted.students.push(id);
        set((state) => {
          const stu = state.students.find((s) => s.id === id);
          if (stu && !canManageClass(state.currentUser, stu.classId)) {
            return { notice: "You can only remove students from your assigned class." };
          }
          return {
            students: state.students.filter((student) => student.id !== id),
            activityLog: prependLog(
              state.activityLog,
              state.currentUser,
              "Removed student",
              stu ? `${stu.name} (Roll ${stu.roll})` : id,
            ),
            notice: "Student removed from the live register. Saved days keep their old row.",
          };
        });
        markLogDirty(get().activityLog);
      },
      importStudentFields: (updates) => {
        if (updates.length === 0) return "No changes to import.";
        const state = get();
        const byId = new Map(state.students.map((s) => [s.id, s]));
        for (const u of updates) {
          const cur = byId.get(u.studentId);
          if (!cur) return "One of the matched students was not found.";
          if (!canManageClass(state.currentUser, cur.classId)) {
            return "You can only import data for your assigned classes.";
          }
        }
        // Check SR uniqueness across the whole school including this batch
        const nextSrById = new Map<string, string>();
        for (const s of state.students) {
          if (s.srNo) nextSrById.set(s.id, s.srNo.trim().toLowerCase());
        }
        for (const u of updates) {
          if (u.srNo !== undefined) {
            const clean = u.srNo.trim().toLowerCase();
            if (clean) nextSrById.set(u.studentId, clean);
          }
        }
        const seenSr = new Set<string>();
        for (const [sid, sr] of nextSrById.entries()) {
          if (!sr) continue;
          if (seenSr.has(sr)) {
            const stu = byId.get(sid);
            return `Duplicate SR No. "${sr}" (student: ${stu?.name ?? sid}).`;
          }
          seenSr.add(sr);
        }

        const patchMap = new Map(updates.map((u) => [u.studentId, u]));
        const nextStudents = state.students.map((s) => {
          const u = patchMap.get(s.id);
          if (!u) return s;
          const nextPhone = u.parentPhone
            ? (canonicalPhone(u.parentPhone) ?? digitsFallback(u.parentPhone) ?? s.parentPhone)
            : s.parentPhone;
          return {
            ...s,
            srNo: u.srNo !== undefined ? (u.srNo.trim() || undefined) : s.srNo,
            parentName: u.parentName !== undefined && u.parentName.trim() ? u.parentName.trim() : s.parentName,
            parentPhone: nextPhone,
          };
        });
        set({
          students: nextStudents,
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Imported student data (Excel)",
            `Updated ${updates.length} student${updates.length === 1 ? "" : "s"}`,
          ),
          notice: `Imported & synced ${updates.length} student${updates.length === 1 ? "" : "s"}.`,
        });
        for (const u of updates) dirty.studentIds.add(u.studentId);
        markLogDirty(get().activityLog);
        return null;
      },
      restoreSample: () => {
        const fresh = createSeed();
        const state = get();
        set({
          ...fresh,
          principalCode: state.principalCode ?? "9999",
          staff: state.staff ?? [],
          activityLog: prependLog(
            state.activityLog,
            state.currentUser,
            "Restored sample school",
            "Reset classes and students to sample data",
          ),
          hydrated: true,
          notice: "Sample school restored.",
        });
        dirty.full = true;
      },
      pullFromServer: async () => {
        if (typeof window === "undefined") return;
        if (
          hasPendingLocalChanges ||
          hasAnyDirty(dirty) ||
          pendingDeleted.students.length > 0 ||
          pendingDeleted.classes.length > 0 ||
          pendingDeleted.exams.length > 0 ||
          pendingDeleted.staff.length > 0
        ) {
          initialPullDone = true;
          if (syncTimer === null && !pushInFlight) {
            void get().pushToServer();
          }
          return;
        }
        if (get().pendingSync) {
          applyingRemote = true;
          set({ pendingSync: false });
          applyingRemote = false;
        }
        if (initialPullDone && (syncTimer !== null || pushInFlight)) return;
        const seqAtStart = mutationSeq;
        try {
          const res = await fetchHajiriState({ data: { sinceUpdatedAt: initialPullDone ? get().lastSyncedAt : null } });
          if (hasPendingLocalChanges || get().pendingSync || (initialPullDone && (mutationSeq !== seqAtStart || syncTimer !== null || pushInFlight))) {
            return;
          }
          if (res.source === "pglite") {
            initialPullDone = true;
            set({ dbSource: "pglite", syncStatus: "local-only" });
            return;
          }
          if (res.unchanged) {
            initialPullDone = true;
            set({ dbSource: res.source, syncStatus: "synced" });
            return;
          }
          if (res.data) {
            const remoteSig = JSON.stringify(res.data);
            if (remoteSig !== lastKnownSignature) {
              applyingRemote = true;
              lastKnownSignature = remoteSig;
              const prevUser = get().currentUser;
              let nextUser = prevUser;
              if (prevUser?.isPrincipal) {
                nextUser = {
                  ...prevUser,
                  name: res.data.school.principalName?.trim() || "Principal",
                };
              } else if (prevUser && !prevUser.isPrincipal) {
                const match = (res.data.staff ?? []).find((s) => s.id === prevUser.id);
                if (!match || !match.active) {
                  nextUser = null;
                } else {
                  nextUser = {
                    id: match.id,
                    name: match.name,
                    code: match.code,
                    isPrincipal: false,
                    assignedClassIds: match.assignedClassIds ?? [],
                  };
                }
              }
              set({
                school: res.data.school,
                classes: res.data.classes,
                students: res.data.students,
                sessions: res.data.sessions,
                drafts: res.data.drafts,
                exams: res.data.exams ?? [],
                halfYearly: res.data.halfYearly ?? [],
                principalCode: res.data.principalCode ?? "9999",
                staff: res.data.staff ?? [],
                activityLog: res.data.activityLog ?? [],
                holidays: res.data.holidays ?? [],
                holidayReasons: res.data.holidayReasons ?? {},
                resultPortalLive: res.data.resultPortalLive ?? true,
                resultPortalMessage: res.data.resultPortalMessage ?? "",
                currentUser: nextUser,
                dbSource: res.source,
                syncStatus: "synced",
                lastSyncedAt: res.updatedAt ?? new Date().toISOString(),
              });
              applyingRemote = false;
              initialPullDone = true;
            } else {
              initialPullDone = true;
              set({
                dbSource: res.source,
                syncStatus: "synced",
                lastSyncedAt: res.updatedAt ?? get().lastSyncedAt,
              });
            }
          } else {
            initialPullDone = true;
            dirty.full = true;
            lastKnownSignature = JSON.stringify(pickSyncable(get()));
            set({ dbSource: res.source });
            await get().pushToServer();
          }
        } catch {
          applyingRemote = false;
          set({ syncStatus: "error" });
        }
      },
      pushToServer: async () => {
        if (typeof window === "undefined") return;
        if (pushInFlight) return;
        const snap = cloneDirty(dirty);
        const deletedSnapshot: DeletedIds = {
          students: [...pendingDeleted.students],
          classes: [...pendingDeleted.classes],
          exams: [...pendingDeleted.exams],
          staff: [...pendingDeleted.staff],
        };
        const hasDeletes =
          (deletedSnapshot.students?.length ?? 0) > 0 ||
          (deletedSnapshot.classes?.length ?? 0) > 0 ||
          (deletedSnapshot.exams?.length ?? 0) > 0 ||
          (deletedSnapshot.staff?.length ?? 0) > 0;
        if (!hasAnyDirty(snap) && !hasDeletes) {
          return;
        }
        pushInFlight = true;
        const seqAtPush = mutationSeq;
        try {
          set({ syncStatus: "syncing" });
          const stateNow = get();
          const payload = buildDeltaPayload(stateNow, snap);
          const res = await pushHajiriState({
            data: {
              data: payload,
              deleted: deletedSnapshot,
              isPrincipal: Boolean(stateNow.currentUser?.isPrincipal),
              allowedClassIds: stateNow.currentUser?.assignedClassIds ?? [],
              clientUpdatedAt: stateNow.lastSyncedAt,
            },
          });
          subtractDirty(dirty, snap);
          if (deletedSnapshot.students?.length) {
            const delSet = new Set(deletedSnapshot.students);
            pendingDeleted.students = pendingDeleted.students.filter((id) => !delSet.has(id));
          }
          if (deletedSnapshot.classes?.length) {
            const delSet = new Set(deletedSnapshot.classes);
            pendingDeleted.classes = pendingDeleted.classes.filter((id) => !delSet.has(id));
          }
          if (deletedSnapshot.exams?.length) {
            const delSet = new Set(deletedSnapshot.exams);
            pendingDeleted.exams = pendingDeleted.exams.filter((id) => !delSet.has(id));
          }
          if (deletedSnapshot.staff?.length) {
            const delSet = new Set(deletedSnapshot.staff);
            pendingDeleted.staff = pendingDeleted.staff.filter((id) => !delSet.has(id));
          }
          if (mutationSeq === seqAtPush) {
            hasPendingLocalChanges = false;
          }
          const merged = res.data;
          if (!merged) {
            lastKnownSignature = JSON.stringify(pickSyncable(get()));
            set({
              pendingSync: mutationSeq !== seqAtPush,
              dbSource: res.source,
              syncStatus: res.source === "neon" ? "synced" : "local-only",
              lastSyncedAt: res.updatedAt,
            });
            return;
          }
          const mergedSig = JSON.stringify(merged);
          if (mergedSig !== lastKnownSignature && mutationSeq === seqAtPush) {
            applyingRemote = true;
            lastKnownSignature = mergedSig;
            set({
              school: merged.school,
              classes: merged.classes,
              students: merged.students,
              sessions: merged.sessions,
              drafts: merged.drafts,
              exams: merged.exams ?? [],
              halfYearly: merged.halfYearly ?? [],
              principalCode: merged.principalCode ?? "9999",
              staff: merged.staff ?? [],
              activityLog: merged.activityLog ?? [],
              holidays: merged.holidays ?? [],
              holidayReasons: merged.holidayReasons ?? {},
              resultPortalLive: merged.resultPortalLive ?? true,
              resultPortalMessage: merged.resultPortalMessage ?? "",
              pendingSync: mutationSeq !== seqAtPush,
              dbSource: res.source,
              syncStatus: res.source === "neon" ? "synced" : "local-only",
              lastSyncedAt: res.updatedAt,
            });
            applyingRemote = false;
          } else {
            lastKnownSignature = mergedSig;
            set({
              pendingSync: mutationSeq !== seqAtPush,
              dbSource: res.source,
              syncStatus: res.source === "neon" ? "synced" : "local-only",
              lastSyncedAt: res.updatedAt,
            });
          }
        } catch {
          hasPendingLocalChanges = true;
          set({ syncStatus: "error" });
        } finally {
          pushInFlight = false;
          if (hasPendingLocalChanges && mutationSeq !== seqAtPush) {
            setTimeout(() => void get().pushToServer(), 250);
          }
        }
      },
    }),
    {
      name: "hajiri-register-v1",
      storage: createJSONStorage(() =>
        typeof window === "undefined" ? memoryStorage() : localStorage,
      ),
      partialize: (state) => ({
        school: state.school,
        classes: state.classes,
        students: state.students,
        sessions: state.sessions,
        drafts: state.drafts,
        exams: state.exams,
        halfYearly: state.halfYearly,
        principalCode: state.principalCode,
        staff: state.staff,
        activityLog: state.activityLog,
        holidays: state.holidays,
        holidayReasons: state.holidayReasons,
        resultPortalLive: state.resultPortalLive,
        resultPortalMessage: state.resultPortalMessage,
        pendingSync: state.pendingSync,
        currentUser: state.currentUser,
        role: state.role,
      }),
      version: 1,
    },
  ),
);

if (typeof window !== "undefined") {
  useHajiri.subscribe((state) => {
    if (!state.hydrated || !initialPullDone || applyingRemote) return;
    const sig = JSON.stringify(pickSyncable(state));
    if (sig === lastKnownSignature) return;
    mutationSeq += 1;
    hasPendingLocalChanges = true;
    lastKnownSignature = sig;
    if (!state.pendingSync) {
      applyingRemote = true;
      useHajiri.setState({ pendingSync: true });
      applyingRemote = false;
    }
    if (syncTimer !== null) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncTimer = null;
      void useHajiri.getState().pushToServer();
    }, 150);
  });
}

function digitsFallback(raw: string): string | null {
  return canonicalPhone(raw);
}
