-- Migration 119: Project Chat V1
-- One chat per project, with messages, read tracking, and mentions.

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLE: project_chat_conversations
-- One active conversation per project (enforced by UNIQUE constraint).
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS project_chat_conversations (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, project_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_conv_company_project
  ON project_chat_conversations(company_id, project_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLE: project_chat_messages
-- Core message storage for project chat.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS project_chat_messages (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  conversation_id TEXT NOT NULL,
  sender_user_id TEXT NOT NULL,
  message_text TEXT NOT NULL,
  related_task_id TEXT,
  has_attachments INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  deleted_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_chat_msg_company
  ON project_chat_messages(company_id);

CREATE INDEX IF NOT EXISTS idx_chat_msg_project_created
  ON project_chat_messages(project_id, created_at);

CREATE INDEX IF NOT EXISTS idx_chat_msg_conversation
  ON project_chat_messages(conversation_id, created_at);

CREATE INDEX IF NOT EXISTS idx_chat_msg_sender
  ON project_chat_messages(sender_user_id);

CREATE INDEX IF NOT EXISTS idx_chat_msg_company_project
  ON project_chat_messages(company_id, project_id, created_at);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLE: project_chat_reads
-- Per-user read position tracking (one row per user per project).
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS project_chat_reads (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  last_read_message_id TEXT,
  last_read_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(company_id, project_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_chat_reads_user_project
  ON project_chat_reads(company_id, user_id, project_id);

-- ═══════════════════════════════════════════════════════════════════════════════
-- TABLE: project_chat_mentions
-- Tracks @mentions for notification delivery and lookup.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE TABLE IF NOT EXISTS project_chat_mentions (
  id TEXT PRIMARY KEY,
  company_id TEXT NOT NULL,
  message_id TEXT NOT NULL,
  mentioned_user_id TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_chat_mentions_message
  ON project_chat_mentions(message_id);

CREATE INDEX IF NOT EXISTS idx_chat_mentions_user
  ON project_chat_mentions(company_id, mentioned_user_id, created_at);

-- ═══════════════════════════════════════════════════════════════════════════════
-- NOTE: documents.message_id column already exists (added in 118b FK fix).
-- Just ensure the index exists.
-- ═══════════════════════════════════════════════════════════════════════════════

CREATE INDEX IF NOT EXISTS idx_documents_message_id
  ON documents(message_id);
