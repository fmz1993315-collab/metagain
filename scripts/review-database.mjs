import { readFileSync } from "node:fs";

const sql = readFileSync("apps/api/db/migrations/001_init.sql", "utf8");

const required = [
  "CREATE EXTENSION IF NOT EXISTS postgis",
  "CREATE TABLE users",
  "CREATE TABLE profiles",
  "CREATE TABLE photos",
  "CREATE TABLE preferences",
  "CREATE TABLE privacy_settings",
  "CREATE TABLE location_events",
  "GEOGRAPHY(Point, 4326)",
  "CREATE TABLE signal_pairs",
  "CREATE TABLE signal_encounters",
  "meeting_point GEOGRAPHY(Point, 4326)",
  "CREATE TABLE chat_threads",
  "CREATE TABLE greetings",
  "chat_thread_id UUID REFERENCES chat_threads",
  "CREATE TABLE chat_messages",
  "CREATE TABLE block_rules",
  "CREATE TABLE reports",
  "USING GIST(point)",
  "USING GIST(meeting_point)",
  "CHECK (signal_list_min >= 3)",
  "CHECK (greeting_min >= 5)"
];

for (const term of required) {
  if (!sql.includes(term)) {
    throw new Error(`Database migration missing: ${term}`);
  }
}

const forbiddenPlaintextColumns = [
  /\bphone\s+TEXT\b/i,
  /\bemail\s+TEXT\b/i,
  /\bcontact_name\b/i,
  /\bcontact_phone\b/i
];

for (const pattern of forbiddenPlaintextColumns) {
  if (pattern.test(sql)) {
    throw new Error(`Migration appears to store plaintext contact data: ${pattern}`);
  }
}

console.log("Database review passed.");
