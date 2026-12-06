PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_predictions` (
	`user_id` text NOT NULL,
	`session_id` text NOT NULL,
	`first_rider_id` text NOT NULL,
	`second_rider_id` text NOT NULL,
	`third_rider_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	`created_at` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_predictions`("user_id", "session_id", "first_rider_id", "second_rider_id", "third_rider_id", "updated_at", "created_at") SELECT "user_id", "session_id", "first_rider_id", "second_rider_id", "third_rider_id", "updated_at", "created_at" FROM `predictions`;--> statement-breakpoint
DROP TABLE `predictions`;--> statement-breakpoint
ALTER TABLE `__new_predictions` RENAME TO `predictions`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `predictions_user_session_unique` ON `predictions` (`user_id`,`session_id`);