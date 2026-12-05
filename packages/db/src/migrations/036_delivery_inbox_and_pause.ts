import { sql, type Kysely } from "kysely";

export const name = "036_delivery_inbox_and_pause";

export async function up(db: Kysely<unknown>): Promise<void> {
  // One row per inbox. Keep the newest duplicate before the unique constraint.
  await sql`
    DELETE FROM deliveries d
    USING deliveries newer
    WHERE d.activity_id = newer.activity_id
      AND d.remote_inbox = newer.remote_inbox
      AND d.id <> newer.id
      AND (
        d.updated_at < newer.updated_at
        OR (d.updated_at = newer.updated_at AND d.id::text < newer.id::text)
      )
  `.execute(db);

  await sql`
    ALTER TABLE deliveries
      ADD COLUMN IF NOT EXISTS claim_token uuid
  `.execute(db);

  await sql`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'deliveries_activity_inbox_unique'
      ) THEN
        ALTER TABLE deliveries
          ADD CONSTRAINT deliveries_activity_inbox_unique UNIQUE (activity_id, remote_inbox);
      END IF;
    END $$
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS deliveries_retry_status_idx
      ON deliveries (status, updated_at)
      WHERE status IN ('failed', 'retrying')
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS inbox_objects_user_object_idx
      ON inbox_objects (local_user_id, object_id)
  `.execute(db);

  await sql`
    CREATE INDEX IF NOT EXISTS posts_public_published_idx
      ON posts (published_at DESC)
      WHERE published_at IS NOT NULL AND visibility = 'public'
  `.execute(db);

  await sql`
    ALTER TABLE followers
      ADD COLUMN IF NOT EXISTS delivery_paused boolean NOT NULL DEFAULT false,
      ADD COLUMN IF NOT EXISTS delivery_paused_at timestamptz,
      ADD COLUMN IF NOT EXISTS delivery_paused_reason text
  `.execute(db);

  await sql`
    ALTER TABLE posts
      ADD COLUMN IF NOT EXISTS client_request_id text
  `.execute(db);

  await sql`
    CREATE UNIQUE INDEX IF NOT EXISTS posts_author_client_request_idx
      ON posts (author_id, client_request_id)
      WHERE client_request_id IS NOT NULL
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP INDEX IF EXISTS posts_author_client_request_idx`.execute(db);
  await sql`ALTER TABLE posts DROP COLUMN IF EXISTS client_request_id`.execute(db);
  await sql`ALTER TABLE followers DROP COLUMN IF EXISTS delivery_paused_reason`.execute(db);
  await sql`ALTER TABLE followers DROP COLUMN IF EXISTS delivery_paused_at`.execute(db);
  await sql`ALTER TABLE followers DROP COLUMN IF EXISTS delivery_paused`.execute(db);
  await sql`DROP INDEX IF EXISTS posts_public_published_idx`.execute(db);
  await sql`DROP INDEX IF EXISTS inbox_objects_user_object_idx`.execute(db);
  await sql`DROP INDEX IF EXISTS deliveries_retry_status_idx`.execute(db);
  await sql`ALTER TABLE deliveries DROP CONSTRAINT IF EXISTS deliveries_activity_inbox_unique`.execute(db);
  await sql`ALTER TABLE deliveries DROP COLUMN IF EXISTS claim_token`.execute(db);
}
