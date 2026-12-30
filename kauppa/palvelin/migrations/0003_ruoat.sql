-- Ruokalista, jota Lassi täydentää sivulla /yllapito, ja käyttäjien ilmoittamat puuttuvat ruoat (ei tietoa ilmoittajasta)
CREATE TABLE foods (id INTEGER PRIMARY KEY, ean TEXT NOT NULL DEFAULT '', brand TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL, type TEXT NOT NULL, kcal REAL NOT NULL, alias TEXT);
CREATE TABLE missing (id TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, ean TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 1, at INTEGER NOT NULL, done INTEGER NOT NULL DEFAULT 0);
