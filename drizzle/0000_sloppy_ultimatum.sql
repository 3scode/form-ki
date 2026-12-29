CREATE TABLE "students" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nisn" varchar(10) NOT NULL,
	"name" varchar(150) NOT NULL,
	"class" varchar(50) NOT NULL,
	"major" varchar(10) NOT NULL,
	"password" varchar(6) NOT NULL,
	"login_token" varchar(64) NOT NULL,
	"is_submitted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "students_major_check" CHECK ("students"."major" in ('TKR', 'TPL', 'TSM', 'TKJ', 'TEI', 'FKK'))
);
--> statement-breakpoint
CREATE TABLE "submissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"photo_url" text NOT NULL,
	"answer_history" text NOT NULL,
	"answer_benefit" text NOT NULL,
	"answer_result" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_student_id_students_id_fk" FOREIGN KEY ("student_id") REFERENCES "public"."students"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "students_nisn_key" ON "students" USING btree ("nisn");--> statement-breakpoint
CREATE UNIQUE INDEX "students_login_token_key" ON "students" USING btree ("login_token");--> statement-breakpoint
CREATE INDEX "students_class_idx" ON "students" USING btree ("class");--> statement-breakpoint
CREATE INDEX "students_major_idx" ON "students" USING btree ("major");--> statement-breakpoint
CREATE UNIQUE INDEX "submissions_student_id_key" ON "submissions" USING btree ("student_id");--> statement-breakpoint
CREATE INDEX "submissions_student_idx" ON "submissions" USING btree ("student_id");