CREATE TABLE `brokers` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`url` text NOT NULL,
	`context_url` text,
	`updated_at` integer NOT NULL
);
