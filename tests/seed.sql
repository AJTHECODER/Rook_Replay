-- Test data for the private copy of the site. Sign-up is limited to 10 accounts an hour per network;
-- accounts made with an invite code are not, so the tests sign up with these.
INSERT INTO invite_codes (code, role, note, max_uses, created_at) VALUES
  ('TESTPLAY', 'player', 'tests', 100000, 0),
  ('TESTADMN', 'admin', 'tests', 100000, 0);
-- New accounts have Pro for their first week. Test accounts whose name starts with "free" do not.
CREATE TABLE IF NOT EXISTS pro_plans (user_id INTEGER PRIMARY KEY, pro_until INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TRIGGER free_player AFTER INSERT ON pro_plans WHEN (SELECT username FROM users WHERE id = NEW.user_id) LIKE 'free%' BEGIN UPDATE pro_plans SET pro_until = 1 WHERE user_id = NEW.user_id; END;
-- The messages about the free week (src/trial-notices.js) would stand on top of every new test account's first page. Only accounts whose name starts with "week" get them.
CREATE TRIGGER quiet_week AFTER INSERT ON notices WHEN NEW.kind LIKE 'trial-%' AND (SELECT username FROM users WHERE id = NEW.user_id) NOT LIKE 'week%' BEGIN UPDATE notices SET seen_at = 1 WHERE id = NEW.id; END;
-- Famous games: an ordinary one, one with a wrong letter in a name, and one without any names.
INSERT INTO db_games (id, source, white, black, result, year, moves, ply, created_at) VALUES
  (160, 'famous', 'Smith', 'Philidor, Franзois Andre', '0-1', 1790, 'e4 e5', 2, 0),
  (161, 'famous', 'Greco, Gioachino', '?', '1-0', 1620, 'e4 e5', 2, 0),
  (933, 'famous', '?', '?', '0-1', NULL, 'e4 e5', 2, 0);
-- The question "Help train Spark!" (src/spark.js) would do the same after a few games. Only accounts whose name starts with "spark" get it: the others have said no.
CREATE TRIGGER quiet_spark AFTER INSERT ON users WHEN NEW.username NOT LIKE 'spark%' BEGIN INSERT INTO spark_choice (user_id, yes, t) VALUES (NEW.id, 0, 0); END;
