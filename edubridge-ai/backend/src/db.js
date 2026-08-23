import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = process.env.DB_PATH || path.join(__dirname, "..", "edubridge.sqlite");

export const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'student', -- student | teacher
  preferred_language TEXT NOT NULL DEFAULT 'en',
  skill_level TEXT NOT NULL DEFAULT 'beginner', -- beginner | intermediate | advanced
  career_goal TEXT,
  daily_time_minutes INTEGER DEFAULT 30,
  xp INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  oauth_provider TEXT DEFAULT 'local', -- local | github | google
  oauth_id TEXT,
  oauth_access_token TEXT,
  avatar_url TEXT,
  github_username TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Safe migrations for OAuth & 2FA columns if database already existed
const userCols = db.pragma("table_info(users)").map((c) => c.name);
if (!userCols.includes("oauth_provider")) db.exec("ALTER TABLE users ADD COLUMN oauth_provider TEXT DEFAULT 'local'");
if (!userCols.includes("oauth_id")) db.exec("ALTER TABLE users ADD COLUMN oauth_id TEXT");
if (!userCols.includes("oauth_access_token")) db.exec("ALTER TABLE users ADD COLUMN oauth_access_token TEXT");
if (!userCols.includes("avatar_url")) db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT");
if (!userCols.includes("github_username")) db.exec("ALTER TABLE users ADD COLUMN github_username TEXT");
if (!userCols.includes("phone")) db.exec("ALTER TABLE users ADD COLUMN phone TEXT DEFAULT '+91 98765 43210'");

db.exec(`
CREATE TABLE IF NOT EXISTS otps (
  id TEXT PRIMARY KEY,
  identifier TEXT NOT NULL,
  phone TEXT,
  code TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS topics (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  module TEXT NOT NULL,
  title TEXT NOT NULL,
  order_index INTEGER NOT NULL,
  description TEXT,
  youtube_url TEXT
);

CREATE TABLE IF NOT EXISTS concepts (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL REFERENCES topics(id),
  title TEXT NOT NULL,
  description TEXT,
  starter_code TEXT
);

CREATE TABLE IF NOT EXISTS source_documents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author_org TEXT NOT NULL,
  subject TEXT NOT NULL,
  topic_id TEXT REFERENCES topics(id),
  language TEXT NOT NULL DEFAULT 'en',
  license TEXT,
  url TEXT,
  section TEXT
);

CREATE TABLE IF NOT EXISTS source_chunks (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL REFERENCES source_documents(id),
  concept_id TEXT REFERENCES concepts(id),
  topic_id TEXT REFERENCES topics(id),
  language TEXT NOT NULL DEFAULT 'en',
  level TEXT NOT NULL DEFAULT 'beginner', -- beginner | intermediate | advanced
  content TEXT NOT NULL,
  keywords TEXT -- comma separated, used for naive retrieval
);

CREATE TABLE IF NOT EXISTS practice_questions (
  id TEXT PRIMARY KEY,
  topic_id TEXT NOT NULL REFERENCES topics(id),
  concept_id TEXT NOT NULL REFERENCES concepts(id),
  difficulty TEXT NOT NULL DEFAULT 'easy', -- easy | medium | hard
  level_order INTEGER NOT NULL DEFAULT 1,
  prompt TEXT NOT NULL,
  choices TEXT NOT NULL, -- json array
  correct_answer TEXT NOT NULL,
  explanation TEXT
);

CREATE TABLE IF NOT EXISTS practice_attempts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  question_id TEXT NOT NULL REFERENCES practice_questions(id),
  topic_id TEXT NOT NULL REFERENCES topics(id),
  concept_id TEXT NOT NULL REFERENCES concepts(id),
  selected_answer TEXT,
  is_correct INTEGER NOT NULL,
  time_taken_seconds INTEGER,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS mastery (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  topic_id TEXT NOT NULL REFERENCES topics(id),
  content_completed INTEGER NOT NULL DEFAULT 0, -- 0/1
  video_progress_pct INTEGER NOT NULL DEFAULT 0,
  practiced_pct INTEGER NOT NULL DEFAULT 0,
  practice_accuracy_pct INTEGER NOT NULL DEFAULT 0,
  mastery_status TEXT NOT NULL DEFAULT 'not_started', -- not_started | developing | mastered
  mastery_score INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, topic_id)
);

CREATE TABLE IF NOT EXISTS learning_gaps (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  topic_id TEXT NOT NULL REFERENCES topics(id),
  concept_id TEXT NOT NULL REFERENCES concepts(id),
  severity TEXT NOT NULL DEFAULT 'medium', -- low | medium | high
  confidence TEXT NOT NULL DEFAULT 'medium', -- low | medium | high
  wrong_count INTEGER NOT NULL DEFAULT 0,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  evidence_summary TEXT,
  recommended_actions TEXT, -- json array of strings
  status TEXT NOT NULL DEFAULT 'active', -- active | resolved
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, concept_id)
);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  topic_id TEXT REFERENCES topics(id),
  concept_id TEXT REFERENCES concepts(id),
  role TEXT NOT NULL, -- user | assistant
  message TEXT NOT NULL,
  language TEXT NOT NULL DEFAULT 'en',
  action TEXT, -- explain_simply | step_by_step | analogy | example | code | quiz_me | debug | why_struggling ...
  sources_json TEXT, -- json array of {sourceId,title,section,url}
  grounded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS roadmap_nodes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  topic_id TEXT NOT NULL REFERENCES topics(id),
  status TEXT NOT NULL DEFAULT 'locked', -- locked | current | completed | gap
  order_index INTEGER NOT NULL,
  UNIQUE(user_id, topic_id)
);

CREATE TABLE IF NOT EXISTS teacher_students (
  id TEXT PRIMARY KEY,
  teacher_id TEXT NOT NULL REFERENCES users(id),
  student_id TEXT NOT NULL REFERENCES users(id),
  UNIQUE(teacher_id, student_id)
);

CREATE TABLE IF NOT EXISTS user_badges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  badge_id TEXT NOT NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'rare', -- common | rare | epic | legendary | mythic
  icon TEXT NOT NULL,
  description TEXT NOT NULL,
  xp_reward INTEGER NOT NULL DEFAULT 50,
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, badge_id)
);
`);

export default db;
