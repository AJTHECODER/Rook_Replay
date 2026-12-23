-- Test data for the private copy of the site. Sign-up is limited to 3 accounts an hour per network;
-- accounts made with an invite code are not, so the tests sign up with these.
INSERT INTO invite_codes (code, role, note, max_uses, created_at) VALUES
  ('TESTPLAY', 'player', 'tests', 100000, 0),
  ('TESTADMN', 'admin', 'tests', 100000, 0);
