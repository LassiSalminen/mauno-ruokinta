-- Lapsen puhelin saa vain kirjata aterioita. Huoltaja antaa nimen ja luvan kutsua tehdessään.
ALTER TABLE members ADD COLUMN child INTEGER NOT NULL DEFAULT 0;
ALTER TABLE invites ADD COLUMN child INTEGER NOT NULL DEFAULT 0;
ALTER TABLE invites ADD COLUMN name TEXT;
