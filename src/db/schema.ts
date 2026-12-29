import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const students = pgTable(
  "students",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    nisn: varchar("nisn", { length: 10 }).notNull(),
    name: varchar("name", { length: 150 }).notNull(),
    class: varchar("class", { length: 50 }).notNull(),
    major: varchar("major", { length: 10 }).notNull(),
    password: varchar("password", { length: 6 }).notNull(),
    loginToken: varchar("login_token", { length: 64 }).notNull(),
    isSubmitted: boolean("is_submitted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("students_nisn_key").on(table.nisn),
    uniqueIndex("students_login_token_key").on(table.loginToken),
    index("students_class_idx").on(table.class),
    index("students_major_idx").on(table.major),
    check(
      "students_major_check",
      sql`${table.major} in ('TKR', 'TPL', 'TSM', 'TKJ', 'TEI', 'FKK')`,
    ),
  ],
);

export const submissions = pgTable(
  "submissions",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    studentId: uuid("student_id")
      .notNull()
      .references(() => students.id, { onDelete: "cascade" }),
    photoUrl: text("photo_url").notNull(),
    answerHistory: text("answer_history").notNull(),
    answerBenefit: text("answer_benefit").notNull(),
    answerResult: text("answer_result").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("submissions_student_id_key").on(table.studentId),
    index("submissions_student_idx").on(table.studentId),
  ],
);

export type StudentRow = typeof students.$inferSelect;
export type NewStudentRow = typeof students.$inferInsert;
export type SubmissionRow = typeof submissions.$inferSelect;
