CREATE TABLE `session_set_logs` (
	`session_id` text NOT NULL,
	`step_index` integer NOT NULL,
	`status` text NOT NULL,
	`exercise_id` text NOT NULL,
	`origin_kind` text NOT NULL,
	`exercise_step_id` text,
	`block_path` text,
	`rounds` text,
	`set_number` integer NOT NULL,
	`reps` integer,
	`weight_kg` real,
	`distance_m` real,
	`rpe` real,
	`duration_ms` integer,
	`rest_taken_ms` integer,
	`completed_at` integer NOT NULL,
	PRIMARY KEY(`session_id`, `step_index`)
);
--> statement-breakpoint
CREATE INDEX `session_set_logs_exercise_id_completed_at_idx` ON `session_set_logs` (`exercise_id`,`completed_at`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`routine_id` text,
	`routine_name` text,
	`started_at` integer NOT NULL,
	`ended_at` integer NOT NULL,
	`end_reason` text NOT NULL,
	`total_ms` integer NOT NULL,
	`active_ms` integer NOT NULL,
	`work_ms` integer,
	`rest_ms` integer
);
--> statement-breakpoint
CREATE INDEX `sessions_started_at_id_idx` ON `sessions` (`started_at`,`id`);--> statement-breakpoint
CREATE INDEX `sessions_routine_id_started_at_idx` ON `sessions` (`routine_id`,`started_at`);