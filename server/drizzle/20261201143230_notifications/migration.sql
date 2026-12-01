CREATE TABLE `notifications` (
	`id` text PRIMARY KEY,
	`broker_id` text NOT NULL,
	`subscription_id` text NOT NULL,
	`received_at` integer NOT NULL,
	`notified_at` integer,
	`status` text NOT NULL,
	`response_status` integer,
	`error` text,
	`payload` text
);
--> statement-breakpoint
CREATE INDEX `notifications_subscription_idx` ON `notifications` (`broker_id`,`subscription_id`,`received_at`);