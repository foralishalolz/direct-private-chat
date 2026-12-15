-- App status table for maintenance mode and announcements
-- Single row table that controls app-wide status
CREATE TABLE IF NOT EXISTS bkcho.app_status (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  mode text NOT NULL DEFAULT 'online' CHECK (mode IN ('online', 'maintenance', 'announcement', 'restricted')),
  title text,
  message text,
  updated_at bigint NOT NULL DEFAULT (EXTRACT(EPOCH FROM NOW()) * 1000)::bigint
);

-- Insert default row if not exists
INSERT INTO bkcho.app_status (id, mode, title, message, updated_at)
VALUES (1, 'online', NULL, NULL, EXTRACT(EPOCH FROM NOW())::bigint * 1000)
ON CONFLICT (id) DO NOTHING;

-- Grant access
GRANT SELECT, UPDATE ON bkcho.app_status TO authenticator;
GRANT USAGE ON SCHEMA bkcho TO authenticator;
