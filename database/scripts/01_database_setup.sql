-- 01 DATABASE SETUP
-- Creates the database, fixes its date handling and creates the three accounts used later.
-- Run with: python database/run_script.py 01

-- @title Create the database
-- Purpose: 'plocal' is OrientDB's persistent, transactional disk storage.
-- Note: since 3.2 no default admin/reader/writer USERS exist (the ROLES do), so an admin is named here.
-- Expected: created = true (false on a re-run).
-- @server
CREATE DATABASE ${ORIENTDB_DATABASE} plocal IF NOT EXISTS users (admin IDENTIFIED BY '${ORIENTDB_ADMIN_PASSWORD}' ROLE admin);

-- @title Store and display every date in UTC with a fixed format
ALTER DATABASE TIMEZONE 'UTC';
ALTER DATABASE DATEFORMAT 'yyyy-MM-dd';
ALTER DATABASE DATETIMEFORMAT 'yyyy-MM-dd HH:mm:ss';

-- @title Recreate the application account (role writer: data yes, schema no)
DELETE FROM OUser WHERE name = 'gs_app';
CREATE USER gs_app IDENTIFIED BY '${ORIENTDB_APP_PASSWORD}' ROLE writer;

-- @title Recreate the read-only account (role reader)
DELETE FROM OUser WHERE name = 'gs_reader';
CREATE USER gs_reader IDENTIFIED BY '${ORIENTDB_READER_PASSWORD}' ROLE reader;

-- @title Show the accounts
-- Expected: admin, gs_app and gs_reader, all ACTIVE.
-- @expect-rows 3
SELECT name, status, roles.name AS roles FROM OUser ORDER BY name;
