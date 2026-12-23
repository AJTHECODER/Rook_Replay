-- Test data for the private copy of the site. Sign-up is limited to 3 accounts an hour per network;
-- accounts made with an invite code are not, so the tests sign up with these.
INSERT INTO invite_codes (code, role, note, max_uses, created_at) VALUES
  ('TESTPLAY', 'player', 'tests', 100000, 0),
  ('TESTADMN', 'admin', 'tests', 100000, 0);
-- New accounts have Pro for their first week. Test accounts whose name starts with "free" do not.
CREATE TABLE IF NOT EXISTS pro_plans (user_id INTEGER PRIMARY KEY, pro_until INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TRIGGER free_player AFTER INSERT ON pro_plans WHEN (SELECT username FROM users WHERE id = NEW.user_id) LIKE 'free%' BEGIN UPDATE pro_plans SET pro_until = 1 WHERE user_id = NEW.user_id; END;
