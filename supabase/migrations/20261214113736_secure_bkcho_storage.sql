-- Only the server-side PostgreSQL owner accesses these tables.
-- No change to legacy public or private data, policies, roles or authentication.
REVOKE ALL ON SCHEMA bkcho FROM PUBLIC;
ALTER TABLE bkcho.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.app_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.moments ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.media ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.call_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.call_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE bkcho.web_push_devices ENABLE ROW LEVEL SECURITY;
CREATE INDEX IF NOT EXISTS app_sessions_expiry ON bkcho.app_sessions (expires);
CREATE INDEX IF NOT EXISTS media_owner ON bkcho.media (owner);
CREATE INDEX IF NOT EXISTS media_peer ON bkcho.media (peer) WHERE peer IS NOT NULL;
CREATE INDEX IF NOT EXISTS call_signal_expiry ON bkcho.call_signals (at);
CREATE INDEX IF NOT EXISTS moment_expiry ON bkcho.moments (created) WHERE highlighted = false;
CREATE INDEX IF NOT EXISTS audit_account ON bkcho.audit_log (account);
