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
-- Files that may come to the Beta page once each (tests/beta.spec.mjs): one for each browser and try, and one that came too late.
INSERT INTO beta_expected (hash, until) VALUES ('a187c2874ae4bf4ccc2468bb8a04aa92f9984ba07ecfcc8e3bdd2423e035e908', 4102444800000), ('b08892ff4ab9f56bfbbec9192806a4a2c0f67d51e65a3922d929eb61ee901b3f', 4102444800000), ('b97769aaf8911d4944a2d022615c76330f428f660e3d9b3bd6b790c966966ec0', 4102444800000), ('da52e8eba350ecb891b4d21c676dfcd4dd2dd48e6f83705eeb67275320034472', 4102444800000), ('7b17f5494e4f806acfbec0bee7d1a4b9cd94a1629905514023dca8a963ba20eb', 1);
