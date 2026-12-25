CREATE TABLE camp_exploration (
    player SMALLINT PRIMARY KEY REFERENCES accounts(id),
    revision INTEGER NOT NULL CHECK (revision > 0),
    snapshot JSONB NOT NULL
);
