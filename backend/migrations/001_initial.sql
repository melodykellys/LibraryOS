DO $$
BEGIN
  IF to_regclass('public.users') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'users'
        AND column_name = 'name'
    ) THEN
      CREATE SCHEMA IF NOT EXISTS studyos_legacy;
      ALTER TABLE public.users SET SCHEMA studyos_legacy;
    ELSE
      RAISE EXCEPTION 'Unexpected existing public.users table; refusing to alter it';
    END IF;
  END IF;

  IF to_regclass('public.files') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'files'
        AND column_name = 'storage_path'
    ) THEN
      CREATE SCHEMA IF NOT EXISTS studyos_legacy;
      ALTER TABLE public.files SET SCHEMA studyos_legacy;
    ELSE
      RAISE EXCEPTION 'Unexpected existing public.files table; refusing to alter it';
    END IF;
  END IF;

  IF to_regclass('public.activity') IS NOT NULL THEN
    IF EXISTS (
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'activity'
        AND column_name = 'actor_name'
    ) THEN
      CREATE SCHEMA IF NOT EXISTS studyos_legacy;
      ALTER TABLE public.activity SET SCHEMA studyos_legacy;
    ELSE
      RAISE EXCEPTION 'Unexpected existing public.activity table; refusing to alter it';
    END IF;
  END IF;
END
$$;

CREATE TABLE users (
  id UUID PRIMARY KEY,
  display_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  google_subject TEXT UNIQUE,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_disabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_have_auth_method CHECK (password_hash IS NOT NULL OR google_subject IS NOT NULL)
);

CREATE TABLE files (
  id UUID PRIMARY KEY,
  exam TEXT NOT NULL CHECK (exam IN ('NECO', 'WAEC', 'JAMB', 'BECE')),
  type TEXT NOT NULL CHECK (type IN ('json', 'pdf')),
  subject TEXT NOT NULL,
  file_name TEXT NOT NULL,
  storage_key TEXT NOT NULL UNIQUE,
  uploader_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  question_count INTEGER CHECK (question_count IS NULL OR question_count >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deleted')),
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX files_exam_type_status_uploaded_idx
  ON files (exam, type, status, uploaded_at DESC);
CREATE INDEX files_subject_idx ON files (subject);

CREATE TABLE activity_logs (
  id UUID PRIMARY KEY,
  actor_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN ('added', 'deleted', 'restored', 'verified', 'user_disabled')),
  file_id UUID REFERENCES files(id) ON DELETE RESTRICT,
  target_user_id UUID REFERENCES users(id) ON DELETE RESTRICT,
  exam TEXT,
  subject TEXT,
  question_count INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT activity_target_matches_action CHECK (
    (action = 'user_disabled' AND target_user_id IS NOT NULL AND file_id IS NULL)
    OR
    (action <> 'user_disabled' AND file_id IS NOT NULL AND target_user_id IS NULL)
  )
);

CREATE INDEX activity_logs_created_id_idx ON activity_logs (created_at DESC, id DESC);

CREATE TABLE oauth_states (
  state_hash TEXT PRIMARY KEY,
  expires_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE oauth_login_codes (
  code_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);

CREATE TABLE sse_tickets (
  ticket_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ
);

CREATE TABLE revoked_tokens (
  token_id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL
);
