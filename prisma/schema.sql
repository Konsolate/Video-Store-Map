-- Turso schema setup for the Video Store Map.
--
-- Apply with:
--   turso db shell video-store-map < prisma/schema.sql
--
-- This creates the Store + StoreImage tables with all fields including
-- admin/locking fields and the tags column.

CREATE TABLE IF NOT EXISTS "Store" (
    "id"           TEXT NOT NULL PRIMARY KEY,
    "chain"        TEXT NOT NULL,
    "storeName"    TEXT NOT NULL DEFAULT '',
    "city"         TEXT NOT NULL,
    "state"        TEXT NOT NULL,
    "country"      TEXT NOT NULL,
    "countryCode"  TEXT NOT NULL,
    "address"      TEXT NOT NULL,
    "postalCode"   TEXT NOT NULL,
    "phone"        TEXT NOT NULL,
    "storeNumber"  TEXT NOT NULL,
    "lat"          REAL,
    "lng"          REAL,
    "geoSource"    TEXT,
    "active"       INTEGER,           -- SQLite stores booleans as 0/1
    "openedDate"   DATETIME,
    "renamedDate"  DATETIME,
    "renamedTo"    TEXT,
    "closedDate"   DATETIME,
    "specialty"    TEXT,
    "notes"        TEXT,
    "tags"         TEXT NOT NULL DEFAULT '[]',
    "locked"       INTEGER NOT NULL DEFAULT 0,
    "lockedBy"     TEXT NOT NULL DEFAULT '',
    "lockedAt"     DATETIME,
    "pending"      INTEGER NOT NULL DEFAULT 0,
    "source"       TEXT NOT NULL DEFAULT 'import',
    "createdBy"    TEXT NOT NULL DEFAULT '',
    "createdAt"    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt"    DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS "StoreImage" (
    "id"        TEXT NOT NULL PRIMARY KEY,
    "storeId"   TEXT NOT NULL,
    "url"       TEXT NOT NULL,
    "caption"   TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("storeId") REFERENCES "Store"("id") ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS "Store_chain_idx"        ON "Store"("chain");
CREATE INDEX IF NOT EXISTS "Store_countryCode_idx"  ON "Store"("countryCode");
CREATE INDEX IF NOT EXISTS "Store_active_idx"       ON "Store"("active");
CREATE INDEX IF NOT EXISTS "Store_state_idx"        ON "Store"("state");
CREATE INDEX IF NOT EXISTS "Store_pending_idx"      ON "Store"("pending");
CREATE INDEX IF NOT EXISTS "Store_locked_idx"       ON "Store"("locked");
CREATE INDEX IF NOT EXISTS "StoreImage_storeId_idx" ON "StoreImage"("storeId");
