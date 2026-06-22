# Database

Target database: PostgreSQL with PostGIS.

`migrations/001_init.sql` is the source of truth for the MVP schema. It avoids storing plaintext contacts, stores realtime location reports in expiring `location_events`, stores successful encounter history in `signal_encounters`, and keeps client-facing relationship state in `signal_pairs`.

The current local machine does not have Docker installed. Until PostgreSQL/PostGIS is available locally, database validation is done through SQL review scripts and backend in-memory repositories.
