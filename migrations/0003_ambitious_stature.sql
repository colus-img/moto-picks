CREATE TABLE `ai_scores` (
	`session_id` text NOT NULL,
	`points` integer NOT NULL,
	`hit_count` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ai_scores_session_unique` ON `ai_scores` (`session_id`);--> statement-breakpoint
CREATE TABLE `prediction_scores` (
	`user_id` text NOT NULL,
	`session_id` text NOT NULL,
	`points` integer NOT NULL,
	`hit_count` integer DEFAULT 0 NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `prediction_scores_user_session_unique` ON `prediction_scores` (`user_id`,`session_id`);--> statement-breakpoint
ALTER TABLE `predictions` ADD `created_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `result_finalized_at` integer;