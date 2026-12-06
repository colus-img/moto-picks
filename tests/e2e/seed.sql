INSERT OR IGNORE INTO seasons (id, year, is_overridden) VALUES ('season-e2e', 2026, 0);
INSERT OR IGNORE INTO events (id, season_id, name, start_date, circuit_id, is_overridden)
VALUES ('event-e2e', 'season-e2e', 'E2E Grand Prix', '2999-05-01T09:00:00Z', NULL, 0);
INSERT OR IGNORE INTO sessions (id, event_id, kind, deadline_at, result_finalized_at, is_overridden) VALUES
  ('sprint1', 'event-e2e', 'sprint', '2999-05-01T10:00:00Z', NULL, 0),
  ('race1', 'event-e2e', 'race', '2999-05-03T12:55:00Z', NULL, 0);
INSERT OR IGNORE INTO riders (id, number, name, team_id, is_absent, is_overridden) VALUES
  ('rider-a', 1, 'Rider A', NULL, 0, 0),
  ('rider-b', 2, 'Rider B', NULL, 0, 0),
  ('rider-c', 3, 'Rider C', NULL, 0, 0),
  ('rider-d', 4, 'Rider D', NULL, 0, 0),
  ('rider-e', 5, 'Rider E', NULL, 0, 0);
