import { and, asc, eq, inArray, ne, sql } from "drizzle-orm";
import { deletePhotos } from "./cloudinary";
import { db } from "@db";
import { students, submissions, type StudentRow, type SubmissionRow } from "@db/schema";
import type { Database, Major, Student, Submission } from "./types";

function toStudent(row: StudentRow): Student {
  return {
    id: row.id,
    nisn: row.nisn,
    name: row.name,
    class: row.class,
    major: row.major as Major,
    password: row.password,
    login_token: row.loginToken,
    is_submitted: row.isSubmitted,
    created_at: row.createdAt.toISOString(),
  };
}

function toSubmission(row: SubmissionRow): Submission {
  return {
    id: row.id,
    student_id: row.studentId,
    photo_url: row.photoUrl,
    answer_history: row.answerHistory,
    answer_benefit: row.answerBenefit,
    answer_result: row.answerResult,
    created_at: row.createdAt.toISOString(),
  };
}

/** Data siswa sudah terhapus, jadi kegagalan Cloudinary hanya dicatat. */
async function purgePhotoFiles(urls: string[]): Promise<void> {
  if (urls.length === 0) return;
  try {
    await deletePhotos(urls);
  } catch (error) {
    console.error("Gagal menghapus foto dari Cloudinary:", error);
  }
}

function chunk<T>(items: T[], size: number): T[][] {
  const batches: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    batches.push(items.slice(index, index + size));
  }
  return batches;
}

export async function readDb(): Promise<Database> {
  const [studentRows, submissionRows] = await Promise.all([
    db.select().from(students).orderBy(asc(students.createdAt)),
    db.select().from(submissions),
  ]);

  return {
    students: studentRows.map(toStudent),
    submissions: submissionRows.map(toSubmission),
  };
}

export type RosterImportRow = {
  nisn: string;
  name: string;
  className: string;
  major: Major;
};

/**
 * Insert siswa baru dan perbarui siswa lama berdasarkan NISN. Password, token
 * QR, status pengisian, dan tanggal dibuat milik siswa lama dipertahankan.
 */
export async function importStudents(
  rows: RosterImportRow[],
): Promise<{ inserted: number; updated: number }> {
  if (rows.length === 0) return { inserted: 0, updated: 0 };

  const existingRows: Array<Pick<StudentRow, "id" | "nisn">> = [];
  // Dipecah supaya daftar NISN tidak melebihi batas parameter query.
  for (const batch of chunk(rows.map((row) => row.nisn), 500)) {
    const found = await db
      .select({ id: students.id, nisn: students.nisn })
      .from(students)
      .where(inArray(students.nisn, batch));
    existingRows.push(...found);
  }

  const byNisn = new Map(existingRows.map((row) => [row.nisn, row]));

  await db.transaction(async (tx) => {
    const newRows = rows
      .filter((row) => !byNisn.has(row.nisn))
      .map((row) => ({
        nisn: row.nisn,
        name: row.name,
        class: row.className,
        major: row.major,
        password: sql`lpad((floor(random() * 900000) + 100000)::text, 6, '0')`,
        loginToken: sql`md5(random()::text || clock_timestamp()::text)`,
      }));

    const updatedRows = rows
      .filter((row) => byNisn.has(row.nisn))
      .map((row) => ({
        nisn: row.nisn,
        name: row.name,
        class: row.className,
        major: row.major,
      }));

    if (newRows.length > 0) await tx.insert(students).values(newRows);
    for (const row of updatedRows) {
      await tx
        .update(students)
        .set({ name: row.name, class: row.class, major: row.major })
        .where(eq(students.nisn, row.nisn));
    }
  });

  const updated = rows.filter((row) => byNisn.has(row.nisn)).length;
  return { inserted: rows.length - updated, updated };
}

export type StudentInput = {
  nisn: string;
  name: string;
  class: string;
  major: Major;
};

export type StudentMutation =
  | { ok: true; student: Student }
  | { ok: false; reason: "duplicate-nisn" | "not-found" };

function studentTokenPair() {
  return {
    password: sql`lpad((floor(random() * 900000) + 100000)::text, 6, '0')`,
    loginToken: sql`md5(random()::text || clock_timestamp()::text)`,
  };
}

/** Siswa baru dapat password 6 digit dan token QR baru; status mulai dari belum mengisi. */
export async function createStudent(input: StudentInput): Promise<StudentMutation> {
  const existing = await db
    .select({ id: students.id })
    .from(students)
    .where(eq(students.nisn, input.nisn))
    .limit(1);
  if (existing.length > 0) return { ok: false, reason: "duplicate-nisn" };

  try {
    const [row] = await db
      .insert(students)
      .values({ ...input, ...studentTokenPair() })
      .returning();
    return { ok: true, student: toStudent(row) };
  } catch (error) {
    if (error instanceof Error && error.message.includes("students_nisn_key")) {
      return { ok: false, reason: "duplicate-nisn" };
    }
    throw error;
  }
}

/** Password, token QR, dan status pengisian tidak diubah lewat edit data siswa. */
export async function updateStudent(
  id: string,
  input: StudentInput,
): Promise<StudentMutation> {
  const duplicate = await db
    .select({ id: students.id })
    .from(students)
    .where(and(eq(students.nisn, input.nisn), ne(students.id, id)))
    .limit(1);
  if (duplicate.length > 0) return { ok: false, reason: "duplicate-nisn" };

  const [row] = await db
    .update(students)
    .set({ nisn: input.nisn, name: input.name, class: input.class, major: input.major })
    .where(eq(students.id, id))
    .returning();

  if (!row) return { ok: false, reason: "not-found" };
  return { ok: true, student: toStudent(row) };
}

/** Mengosongkan tabel siswa; submission ikut terhapus lewat on delete cascade. */
export async function deleteAllStudents(): Promise<number> {
  const photoRows = await db
    .select({ photoUrl: submissions.photoUrl })
    .from(submissions);

  const deleted = await db.delete(students).returning({ id: students.id });

  await purgePhotoFiles(photoRows.map((row) => row.photoUrl));

  return deleted.length;
}

/** Submission siswa ikut terhapus lewat on delete cascade di skema database. */
export async function deleteStudent(id: string): Promise<boolean> {
  const [submission] = await db
    .select({ photoUrl: submissions.photoUrl })
    .from(submissions)
    .where(eq(submissions.studentId, id))
    .limit(1);

  const deleted = await db
    .delete(students)
    .where(eq(students.id, id))
    .returning({ id: students.id });
  if (deleted.length === 0) return false;

  if (submission) await purgePhotoFiles([submission.photoUrl]);
  return true;
}

export type WorksheetAnswers = {
  photo_url: string;
  answer_history: string;
  answer_benefit: string;
  answer_result: string;
};

export type SubmitResult =
  | { ok: true }
  | { ok: false; status: number; error: string };

/**
 * Klaim status "sudah mengisi" lebih dulu dengan update bersyarat supaya dua
 * kiriman bersamaan tidak menghasilkan dua submission.
 */
export async function submitWorksheet(
  studentId: string,
  answers: WorksheetAnswers,
): Promise<SubmitResult> {
  const claimed = await db
    .update(students)
    .set({ isSubmitted: true })
    .where(and(eq(students.id, studentId), eq(students.isSubmitted, false)))
    .returning({ id: students.id });

  if (claimed.length === 0) {
    const [student] = await db
      .select({ id: students.id })
      .from(students)
      .where(eq(students.id, studentId))
      .limit(1);
    if (!student) return { ok: false, status: 401, error: "Data siswa tidak ditemukan." };
    return { ok: false, status: 409, error: "Kamu sudah mengirim lembar kerja sebelumnya." };
  }

  try {
    await db.insert(submissions).values({
      studentId,
      photoUrl: answers.photo_url,
      answerHistory: answers.answer_history,
      answerBenefit: answers.answer_benefit,
      answerResult: answers.answer_result,
    });
  } catch (error) {
    // Batalkan klaim supaya siswa bisa mencoba mengirim ulang.
    await db.update(students).set({ isSubmitted: false }).where(eq(students.id, studentId));
    throw error;
  }

  return { ok: true };
}

/** Cari siswa berdasarkan NISN (login manual) atau token QR (login kartu). */
export async function findStudentByCredentials(
  key: "nisn" | "login_token",
  value: string,
): Promise<Student | null> {
  const column = key === "nisn" ? students.nisn : students.loginToken;
  const [row] = await db.select().from(students).where(eq(column, value)).limit(1);
  return row ? toStudent(row) : null;
}

export function getSubmission(db: Database, studentId: string): Submission | undefined {
  return db.submissions.find((item) => item.student_id === studentId);
}

export function uniqueValues(db: Database, key: "class"): string[];
export function uniqueValues(db: Database, key: "major"): Major[];
export function uniqueValues<T extends "class" | "major">(
  db: Database,
  key: T,
): T extends "class" ? string[] : Major[] {
  return [...new Set(db.students.map((student) => student[key] as string))].sort((a, b) =>
    a.localeCompare(b, "id"),
  ) as T extends "class" ? string[] : Major[];
}
