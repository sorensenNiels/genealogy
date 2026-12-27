-- "Friend" as a built-in association role: the link between someone in the
-- tree and a friend whose own family is recorded alongside it. Protected:
-- the tree chart's friends badge and side panel look for this exact key.
-- "other" moves down a place so it stays last.
UPDATE "configurable_options" SET "sort_order" = 5 WHERE "topic" = 'association_role' AND "key" = 'other';--> statement-breakpoint
INSERT INTO "configurable_options" ("topic", "key", "label", "sort_order", "is_protected") VALUES
('association_role', 'friend', 'Friend', 4, true);
