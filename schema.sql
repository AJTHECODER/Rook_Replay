CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  password_salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  disabled INTEGER NOT NULL DEFAULT 0,
  invite_code TEXT,
  failed_logins INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);
-- Names players used before (also created automatically by the Worker): kept for them, so nobody else can take one.
CREATE TABLE IF NOT EXISTS username_changes (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, old_name TEXT NOT NULL COLLATE NOCASE, changed_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_username_changes_name ON username_changes(old_name);
CREATE INDEX IF NOT EXISTS idx_username_changes_user ON username_changes(user_id, changed_at);
CREATE TABLE IF NOT EXISTS invite_codes (
  code TEXT PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'player' CHECK (role IN ('player', 'admin')),
  note TEXT,
  max_uses INTEGER NOT NULL DEFAULT 1,
  uses INTEGER NOT NULL DEFAULT 0,
  revoked INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER,
  created_by INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  variant TEXT NOT NULL,
  pos_id INTEGER,
  start_fen TEXT NOT NULL,
  moves TEXT NOT NULL,
  player_color TEXT NOT NULL CHECK (player_color IN ('white', 'black')),
  preset TEXT,
  variety TEXT,
  result TEXT NOT NULL CHECK (result IN ('win', 'loss', 'draw')),
  termination TEXT,
  time_control TEXT,
  opening TEXT,
  pgn TEXT,
  ply_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  extra TEXT
);
CREATE INDEX IF NOT EXISTS idx_games_user ON games(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS db_games (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source TEXT NOT NULL,
  source_ref TEXT,
  white TEXT,
  black TEXT,
  white_elo INTEGER,
  black_elo INTEGER,
  result TEXT,
  date TEXT,
  year INTEGER,
  event TEXT,
  site TEXT,
  eco TEXT,
  opening TEXT,
  moves TEXT NOT NULL,
  ply INTEGER NOT NULL DEFAULT 0,
  dedupe TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_db_games_ref ON db_games(source, source_ref);
CREATE INDEX IF NOT EXISTS idx_db_games_moves ON db_games(moves);

-- Puzzles: each player's puzzle rating and records, plus the puzzles they have tried.
CREATE TABLE IF NOT EXISTS puzzle_stats (
  user_id INTEGER PRIMARY KEY,
  rating REAL NOT NULL DEFAULT 1200,
  played INTEGER NOT NULL DEFAULT 0,
  solved INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 0,
  best_streak INTEGER NOT NULL DEFAULT 0,
  rush3_best INTEGER NOT NULL DEFAULT 0,
  rush5_best INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS puzzle_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  puzzle_id TEXT NOT NULL,
  ok INTEGER NOT NULL,
  rating_after INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_user ON puzzle_attempts(user_id, id);
-- Solved/played counts per puzzle theme (fork, pin, ...), shown in the lessons.
CREATE TABLE IF NOT EXISTS puzzle_theme_stats (
  user_id INTEGER NOT NULL,
  theme TEXT NOT NULL,
  played INTEGER NOT NULL DEFAULT 0,
  solved INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, theme)
);

-- Learn from your mistakes: each player's own mistakes and blunders (from game review), practised with spaced repetition.
CREATE TABLE IF NOT EXISTS mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  pos_key TEXT NOT NULL,
  data TEXT NOT NULL,
  box INTEGER NOT NULL DEFAULT 0,
  due_at INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0,
  solved INTEGER NOT NULL DEFAULT 0,
  repeats INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, pos_key)
);
CREATE INDEX IF NOT EXISTS idx_mistakes_due ON mistakes(user_id, due_at);

-- Share links for saved games, and the player's own notes on moves (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS game_shares (token TEXT PRIMARY KEY, game_id INTEGER NOT NULL UNIQUE, user_id INTEGER NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS game_notes (game_id INTEGER NOT NULL, ply INTEGER NOT NULL, text TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY (game_id, ply));

-- A player's own name for one of their saved games (also created automatically by the Worker). No row: the normal name.
CREATE TABLE IF NOT EXISTS game_names (game_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, name TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_game_names_user ON game_names(user_id);

-- Saved games you have already reviewed (shown with a tick on Stats and Profile).
CREATE TABLE IF NOT EXISTS reviewed_games (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, reviewed_at INTEGER NOT NULL, PRIMARY KEY (user_id, game_id));
CREATE TABLE IF NOT EXISTS repertoire (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated_at INTEGER NOT NULL);

-- Blindfold training: each player's record per level (1-5).
CREATE TABLE IF NOT EXISTS blindfold_stats (user_id INTEGER NOT NULL, level INTEGER NOT NULL, wins INTEGER NOT NULL DEFAULT 0, draws INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL, PRIMARY KEY (user_id, level));

-- Friends, blocked players and reports about players (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS friends (a_id INTEGER NOT NULL, b_id INTEGER NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (a_id, b_id));
CREATE INDEX IF NOT EXISTS idx_friends_b ON friends(b_id);
CREATE TABLE IF NOT EXISTS friend_requests (from_id INTEGER NOT NULL, to_id INTEGER NOT NULL, t INTEGER NOT NULL, declined_at INTEGER, cancelled INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (from_id, to_id));
CREATE INDEX IF NOT EXISTS idx_friend_requests_to ON friend_requests(to_id);
CREATE TABLE IF NOT EXISTS blocks (user_id INTEGER NOT NULL, blocked_id INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, blocked_id));
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked_id);
CREATE TABLE IF NOT EXISTS player_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, reporter_id INTEGER, target_id INTEGER NOT NULL, target_name TEXT NOT NULL, reason TEXT NOT NULL, note TEXT, done INTEGER NOT NULL DEFAULT 0, msg_id INTEGER, context TEXT);
CREATE INDEX IF NOT EXISTS idx_player_reports_by ON player_reports(reporter_id, t);

-- Puzzle duels by link, and everyone who played one (also created automatically by the Worker; see src/duels.js).
CREATE TABLE IF NOT EXISTS puzzle_duels (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, level TEXT NOT NULL, puzzles TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_puzzle_duels_user ON puzzle_duels(user_id, created_at);
CREATE TABLE IF NOT EXISTS puzzle_duel_players (duel_id TEXT NOT NULL, user_id INTEGER NOT NULL, guest_no INTEGER, results TEXT NOT NULL DEFAULT '[]', step INTEGER NOT NULL DEFAULT 0,
  misses INTEGER NOT NULL DEFAULT 0, opened_at INTEGER, joined_at INTEGER NOT NULL, done_at INTEGER, ver INTEGER NOT NULL DEFAULT 1, PRIMARY KEY (duel_id, user_id));
CREATE INDEX IF NOT EXISTS idx_puzzle_duel_players_user ON puzzle_duel_players(user_id);

-- Players who got their Pro days for inviting friends: the first reward, and the second in ambassador_rewards (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS referral_rewards (user_id INTEGER PRIMARY KEY, days INTEGER NOT NULL, claim TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ambassador_rewards (user_id INTEGER PRIMARY KEY, days INTEGER NOT NULL, claim TEXT NOT NULL, created_at INTEGER NOT NULL);

-- Rooms for groups of friends, and clubs: people, chat and games (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS rooms (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, creator_id INTEGER NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, ver INTEGER NOT NULL DEFAULT 1, redo INTEGER NOT NULL DEFAULT 0, club TEXT); -- club: a club's badge and settings (JSON), or null for a room
CREATE INDEX IF NOT EXISTS idx_rooms_creator ON rooms(creator_id);
CREATE INDEX IF NOT EXISTS idx_rooms_expires ON rooms(expires_at);
CREATE TABLE IF NOT EXISTS room_members (room_id TEXT NOT NULL, user_id INTEGER NOT NULL, joined_at INTEGER NOT NULL, removed INTEGER NOT NULL DEFAULT 0, helper INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (room_id, user_id));
CREATE INDEX IF NOT EXISTS idx_room_members_user ON room_members(user_id);
CREATE TABLE IF NOT EXISTS room_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, room_id TEXT NOT NULL, user_id INTEGER NOT NULL, t INTEGER NOT NULL, text TEXT NOT NULL, removed INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_room_messages_room ON room_messages(room_id, id);
CREATE INDEX IF NOT EXISTS idx_room_messages_user ON room_messages(user_id, t);
CREATE TABLE IF NOT EXISTS room_games (game_id TEXT PRIMARY KEY, room_id TEXT NOT NULL, from_id INTEGER NOT NULL, to_id INTEGER, t INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_room_games_room ON room_games(room_id, t);
CREATE TABLE IF NOT EXISTS room_wrong_codes (user_id INTEGER NOT NULL, t INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_room_wrong_codes ON room_wrong_codes(user_id, t);

-- Today's practice: one row per player and day, with its steps and how each one went (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS school (user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, ver INTEGER NOT NULL, updated_at INTEGER NOT NULL); -- chess school progress (src/school-core.js)
CREATE TABLE IF NOT EXISTS story (user_id INTEGER PRIMARY KEY, won INTEGER NOT NULL, updated_at INTEGER NOT NULL); -- story mode: islands won (src/story-data.js)
CREATE TABLE IF NOT EXISTS guess_games (user_id INTEGER NOT NULL, game TEXT NOT NULL, points INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game)); -- guess the move: the best result in each game (src/guess-core.js)
CREATE TABLE IF NOT EXISTS training (user_id INTEGER NOT NULL, day TEXT NOT NULL, plan TEXT NOT NULL, results TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, day));

-- Short messages for one player, such as "the problem you wrote about is fixed" (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS notices (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, kind TEXT NOT NULL, title TEXT NOT NULL, body TEXT, created_at INTEGER NOT NULL, seen_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_notices_user ON notices(user_id, seen_at);

-- "Help train Spark!" (src/spark.js): each player's answer, and copies of games from those who said yes, without whose they are (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS spark_choice (user_id INTEGER PRIMARY KEY, yes INTEGER NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS spark_games (id TEXT PRIMARY KEY, moves TEXT NOT NULL, result TEXT NOT NULL, player TEXT NOT NULL) WITHOUT ROWID;

-- Season leagues: the result of each month that is over (also created automatically by the Worker). Points for the
-- month being played are added up from games, puzzle_attempts and daily_puzzle; see src/leagues.js.
CREATE TABLE IF NOT EXISTS league_seasons (season TEXT PRIMARY KEY, players INTEGER NOT NULL, closed_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS league_results (season TEXT NOT NULL, user_id INTEGER NOT NULL, league INTEGER NOT NULL, points INTEGER NOT NULL, place INTEGER, reached INTEGER NOT NULL, PRIMARY KEY (season, user_id));
CREATE INDEX IF NOT EXISTS idx_league_results_user ON league_results(user_id, season);
CREATE INDEX IF NOT EXISTS idx_games_created ON games(created_at);
CREATE INDEX IF NOT EXISTS idx_puzzle_attempts_created ON puzzle_attempts(created_at);

-- Friend tournaments, room tournaments (room_id) and team battles between two rooms (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS tournaments (id TEXT PRIMARY KEY, name TEXT NOT NULL, creator_id INTEGER NOT NULL, status TEXT NOT NULL, variant TEXT NOT NULL,
  base_ms INTEGER NOT NULL, inc_ms INTEGER NOT NULL, max_players INTEGER NOT NULL, double INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, started_at INTEGER, finished_at INTEGER, room_id TEXT);
CREATE INDEX IF NOT EXISTS idx_tournaments_room ON tournaments(room_id);
CREATE TABLE IF NOT EXISTS tournament_players (t_id TEXT NOT NULL, user_id INTEGER NOT NULL, joined_at INTEGER NOT NULL, team INTEGER, PRIMARY KEY (t_id, user_id));
CREATE INDEX IF NOT EXISTS idx_tplayers_user ON tournament_players(user_id);
CREATE TABLE IF NOT EXISTS tournament_games (game_id TEXT PRIMARY KEY, t_id TEXT NOT NULL, round INTEGER NOT NULL, white_id INTEGER NOT NULL, black_id INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tgames_t ON tournament_games(t_id);
CREATE TABLE IF NOT EXISTS team_battles (t_id TEXT PRIMARY KEY, room_b TEXT, name_a TEXT NOT NULL, name_b TEXT, games INTEGER NOT NULL, days INTEGER NOT NULL,
  ready_a INTEGER NOT NULL DEFAULT 0, ready_b INTEGER NOT NULL DEFAULT 0, ends_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_team_battles_b ON team_battles(room_b);
-- The holiday tournament (/holiday): a tournaments row with a start and an end, and who is looking for a game right now.
CREATE TABLE IF NOT EXISTS arenas (t_id TEXT PRIMARY KEY, starts_at INTEGER NOT NULL, ends_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS arena_waiting (t_id TEXT NOT NULL, user_id INTEGER NOT NULL, since INTEGER NOT NULL, seen INTEGER NOT NULL, PRIMARY KEY (t_id, user_id));

-- Daily quests: one row per player and day (src/quests-server.js).
CREATE TABLE IF NOT EXISTS quest_days (user_id INTEGER NOT NULL, day INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0, seen INTEGER NOT NULL DEFAULT 0, sticker INTEGER, t INTEGER NOT NULL, PRIMARY KEY (user_id, day));
-- Lines of the opening study a player knows (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS opening_study (user_id INTEGER NOT NULL, part TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, part));
-- Opening traps a player has tried on the bot (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS traps_done (user_id INTEGER NOT NULL, trap TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, trap));

-- Checkmate patterns a player has learned (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS mates_done (user_id INTEGER NOT NULL, mate TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, mate));

-- Win the won game: how each player did with the position of a day. won: on which try, 0 for not yet (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS won_games (day TEXT NOT NULL, user_id INTEGER NOT NULL, tries INTEGER NOT NULL, won INTEGER NOT NULL, moves INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (day, user_id));
-- Save the draw, on the same page: the same, for its positions. won: on which try it was saved (also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS saved_draws (day TEXT NOT NULL, user_id INTEGER NOT NULL, tries INTEGER NOT NULL, won INTEGER NOT NULL, moves INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (day, user_id));

-- The coach's Sunday letters: one row per player and Sunday, the facts as JSON (src/letter-server.js; also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS coach_letters (user_id INTEGER NOT NULL, week TEXT NOT NULL, data TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, week));

-- Ask your coach (/coach/ask): what Stockfish and the tablebase found in a saved game, as JSON (src/coach-check.js; also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS coach_checks (user_id INTEGER NOT NULL, game_id INTEGER NOT NULL, data TEXT NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, game_id));

-- Who won the big chess events, read from Lichess's broadcasts every three hours (src/chess-news.js; also created automatically by the Worker). Rows called "seen:..." only remember when an event was looked at.
CREATE TABLE IF NOT EXISTS chess_events (id TEXT PRIMARY KEY, data TEXT, ended INTEGER, fetched INTEGER NOT NULL);

-- The endgame ladder (/endgames/ladder): tries on each step, on which one it was won (0: not yet) and the fewest moves.
CREATE TABLE IF NOT EXISTS endgame_ladder (user_id INTEGER NOT NULL, step TEXT NOT NULL, tries INTEGER NOT NULL, won INTEGER NOT NULL, moves INTEGER NOT NULL, t INTEGER NOT NULL, PRIMARY KEY (user_id, step));

-- Players who sign in with Google: a one-way code of the Google account's number (also created automatically by the Worker). users.password_hash is 'none' until such a player chooses a password.
CREATE TABLE IF NOT EXISTS google_accounts (google_id TEXT PRIMARY KEY, user_id INTEGER NOT NULL UNIQUE, created_at INTEGER NOT NULL);

-- Passkeys: the public half of each one, which can check a log-in but not make one, and the questions devices still have to answer (src/passkeys.js; also created automatically by the Worker).
CREATE TABLE IF NOT EXISTS passkeys (id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, public_key TEXT NOT NULL, alg INTEGER NOT NULL, uses INTEGER NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, last_used_at INTEGER);
CREATE INDEX IF NOT EXISTS idx_passkeys_user ON passkeys(user_id);
CREATE TABLE IF NOT EXISTS passkey_asks (ask_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, until INTEGER NOT NULL);
-- The private test page (src/beta.js): its secret address, the passcode as a hash, and what testers reported.
CREATE TABLE IF NOT EXISTS beta_settings (id INTEGER PRIMARY KEY CHECK (id = 1), address TEXT NOT NULL, pass_hash TEXT NOT NULL, pass_salt TEXT NOT NULL, secret TEXT NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS beta_reports (id INTEGER PRIMARY KEY AUTOINCREMENT, t INTEGER NOT NULL, user_id INTEGER, name TEXT, message TEXT NOT NULL, game TEXT, ua TEXT, net TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 0, about TEXT);
CREATE TABLE IF NOT EXISTS beta_updates (id TEXT PRIMARY KEY, stage TEXT NOT NULL, t INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS beta_expected (hash TEXT PRIMARY KEY, until INTEGER NOT NULL);
