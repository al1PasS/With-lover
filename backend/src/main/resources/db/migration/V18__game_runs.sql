CREATE TABLE game_runs (
    id UUID PRIMARY KEY,
    player SMALLINT NOT NULL REFERENCES accounts(id),
    game TEXT NOT NULL CHECK (game IN ('letters', 'memory', 'duel')),
    letter_round INTEGER,
    deck VARCHAR(16) NOT NULL DEFAULT '',
    moves VARCHAR(36) NOT NULL DEFAULT '',
    score SMALLINT CHECK (score BETWEEN 0 AND 120),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ((game = 'letters') = (letter_round IS NOT NULL)),
    UNIQUE (letter_round, player)
);
CREATE INDEX game_results ON game_runs(game, player, updated_at DESC) WHERE score IS NOT NULL;
CREATE INDEX game_unfinished ON game_runs(updated_at) WHERE score IS NULL AND letter_round IS NULL;
