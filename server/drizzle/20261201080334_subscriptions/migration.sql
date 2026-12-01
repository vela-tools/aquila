CREATE TABLE `subscriptions` (
	`broker_id` text NOT NULL,
	`subscription_id` text NOT NULL,
	`relay_id` text NOT NULL UNIQUE,
	`endpoint` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `subscriptions_pk` PRIMARY KEY(`broker_id`, `subscription_id`)
);
