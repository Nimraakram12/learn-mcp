-- Rate-limit counters for Better Auth (enabled in step 4's security review).
-- Kept in D1 so every Worker copy shares the same counts.
create table "rateLimit" ("id" text not null primary key, "key" text not null unique, "count" integer not null, "lastRequest" bigint not null);
