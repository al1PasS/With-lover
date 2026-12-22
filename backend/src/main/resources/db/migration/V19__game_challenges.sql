ALTER TABLE game_runs DROP CONSTRAINT game_runs_game_check;
ALTER TABLE game_runs ADD CONSTRAINT game_runs_game_check
    CHECK (game IN ('letters', 'memory', 'duel', 'draw', 'hum'));

-- Each member can leave one challenge of each kind for their partner.
CREATE TABLE game_challenges (
    id UUID PRIMARY KEY,
    game TEXT NOT NULL CHECK (game IN ('draw','hum')),
    author SMALLINT NOT NULL REFERENCES accounts(id),
    answer VARCHAR(80) NOT NULL,
    hint VARCHAR(60) NOT NULL,
    options TEXT[] NOT NULL,
    guesses TEXT[] NOT NULL DEFAULT '{}',
    media BYTEA CHECK (octet_length(media) <= 524288),
    score SMALLINT CHECK (score BETWEEN 0 AND 100),
    UNIQUE (game, author),
    CHECK ((score IS NULL) = (media IS NOT NULL))
);
