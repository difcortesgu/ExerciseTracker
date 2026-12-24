CREATE TABLE `workout_journal` (
	`id` integer PRIMARY KEY NOT NULL,
	`version` integer NOT NULL,
	`header` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_journal_entries` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`payload` text NOT NULL
);
