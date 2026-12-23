ALTER TABLE game_runs DROP CONSTRAINT game_runs_game_check;
ALTER TABLE game_runs ADD CONSTRAINT game_runs_game_check
    CHECK (game IN ('letters', 'memory', 'duel', 'draw', 'hum', 'snake', 'space', 'highlow', 'blackjack'));
ALTER TABLE game_runs ALTER COLUMN deck TYPE VARCHAR(52);
