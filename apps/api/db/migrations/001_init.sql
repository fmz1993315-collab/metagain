CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE user_status AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE gender AS ENUM ('woman', 'man', 'non_binary');
CREATE TYPE sexual_orientation AS ENUM ('straight', 'gay', 'lesbian', 'bisexual', 'queer');
CREATE TYPE photo_review_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE greeting_status AS ENUM ('pending', 'accepted', 'ignored', 'blocked');
CREATE TYPE block_type AS ENUM ('manual_user', 'contact_hash');
CREATE TYPE report_status AS ENUM ('open', 'reviewing', 'resolved', 'dismissed');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email_hash TEXT UNIQUE,
  phone_hash TEXT UNIQUE,
  password_hash TEXT,
  status user_status NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_login_at TIMESTAMPTZ,
  deleted_at TIMESTAMPTZ,
  CHECK (email_hash IS NOT NULL OR phone_hash IS NOT NULL)
);

CREATE TABLE profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  nickname TEXT NOT NULL,
  birth_date DATE NOT NULL,
  gender gender NOT NULL,
  sexual_orientation sexual_orientation NOT NULL,
  city TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  contact_payload_encrypted BYTEA,
  contact_visible_after_greeting BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (birth_date <= CURRENT_DATE - INTERVAL '18 years')
);

CREATE TABLE photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  review_status photo_review_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sort_order >= 1 AND sort_order <= 10)
);

CREATE UNIQUE INDEX photos_user_sort_order_idx ON photos(user_id, sort_order);
CREATE UNIQUE INDEX photos_one_primary_per_user_idx ON photos(user_id) WHERE is_primary;

CREATE TABLE preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  min_age INTEGER NOT NULL DEFAULT 24,
  max_age INTEGER NOT NULL DEFAULT 36,
  interested_genders gender[] NOT NULL,
  interested_orientations sexual_orientation[] NOT NULL,
  signal_list_min INTEGER NOT NULL DEFAULT 5,
  greeting_min INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (min_age >= 18),
  CHECK (max_age >= min_age),
  CHECK (signal_list_min >= 3),
  CHECK (greeting_min >= 5)
);

CREATE TABLE privacy_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  signal_paused BOOLEAN NOT NULL DEFAULT false,
  invisible BOOLEAN NOT NULL DEFAULT false,
  hide_age BOOLEAN NOT NULL DEFAULT false,
  hide_orientation BOOLEAN NOT NULL DEFAULT true,
  show_contact_after_greeting BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE location_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  point GEOGRAPHY(Point, 4326) NOT NULL,
  accuracy_meters INTEGER NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  dwell_seconds INTEGER NOT NULL,
  area_hash TEXT NOT NULL,
  is_high_frequency_area BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (accuracy_meters > 0),
  CHECK (dwell_seconds >= 0)
);

CREATE INDEX location_events_user_time_idx ON location_events(user_id, occurred_at DESC);
CREATE INDEX location_events_point_gix ON location_events USING GIST(point);
CREATE INDEX location_events_expiry_idx ON location_events(expires_at);

CREATE TABLE signal_pairs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_low_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  signal_count INTEGER NOT NULL DEFAULT 0,
  last_accumulated_at TIMESTAMPTZ,
  last_area_hash TEXT,
  daily_count INTEGER NOT NULL DEFAULT 0,
  daily_count_date DATE,
  high_frequency_area_last_accumulated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (user_low_id < user_high_id),
  CHECK (signal_count >= 0),
  CHECK (daily_count >= 0)
);

CREATE UNIQUE INDEX signal_pairs_users_idx ON signal_pairs(user_low_id, user_high_id);
CREATE INDEX signal_pairs_user_low_rank_idx ON signal_pairs(user_low_id, signal_count DESC, last_accumulated_at DESC);
CREATE INDEX signal_pairs_user_high_rank_idx ON signal_pairs(user_high_id, signal_count DESC, last_accumulated_at DESC);

CREATE TABLE signal_encounters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_pair_id UUID NOT NULL REFERENCES signal_pairs(id) ON DELETE CASCADE,
  user_low_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  occurred_at TIMESTAMPTZ NOT NULL,
  place_name TEXT NOT NULL,
  address_hint TEXT NOT NULL,
  meeting_point GEOGRAPHY(Point, 4326) NOT NULL,
  user_low_point GEOGRAPHY(Point, 4326) NOT NULL,
  user_high_point GEOGRAPHY(Point, 4326) NOT NULL,
  distance_meters NUMERIC(7, 2) NOT NULL,
  dwell_minutes INTEGER NOT NULL,
  signal_added INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (user_low_id < user_high_id),
  CHECK (distance_meters >= 0),
  CHECK (dwell_minutes >= 0),
  CHECK (signal_added >= 1)
);

CREATE INDEX signal_encounters_pair_time_idx ON signal_encounters(signal_pair_id, occurred_at DESC);
CREATE INDEX signal_encounters_meeting_point_gix ON signal_encounters USING GIST(meeting_point);

CREATE TABLE chat_threads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  signal_pair_id UUID NOT NULL REFERENCES signal_pairs(id) ON DELETE CASCADE,
  user_low_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_high_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (user_low_id < user_high_id)
);

CREATE UNIQUE INDEX chat_threads_pair_unique_idx ON chat_threads(signal_pair_id);
CREATE INDEX chat_threads_user_low_updated_idx ON chat_threads(user_low_id, updated_at DESC);
CREATE INDEX chat_threads_user_high_updated_idx ON chat_threads(user_high_id, updated_at DESC);

CREATE TABLE greetings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  signal_pair_id UUID NOT NULL REFERENCES signal_pairs(id) ON DELETE CASCADE,
  chat_thread_id UUID REFERENCES chat_threads(id) ON DELETE SET NULL,
  message TEXT NOT NULL,
  status greeting_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  responded_at TIMESTAMPTZ,
  CHECK (sender_id <> receiver_id),
  CHECK (char_length(message) BETWEEN 1 AND 120)
);

CREATE INDEX greetings_receiver_status_idx ON greetings(receiver_id, status, created_at DESC);
CREATE UNIQUE INDEX greetings_sender_receiver_pending_idx ON greetings(sender_id, receiver_id) WHERE status = 'pending';

CREATE TABLE chat_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  chat_thread_id UUID NOT NULL REFERENCES chat_threads(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sender_id <> receiver_id),
  CHECK (char_length(body) BETWEEN 1 AND 300)
);

CREATE INDEX chat_messages_thread_created_idx ON chat_messages(chat_thread_id, created_at ASC);
CREATE INDEX chat_messages_receiver_created_idx ON chat_messages(receiver_id, created_at DESC);

CREATE TABLE block_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  contact_hash TEXT,
  block_type block_type NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (block_type = 'manual_user' AND blocked_user_id IS NOT NULL AND contact_hash IS NULL) OR
    (block_type = 'contact_hash' AND blocked_user_id IS NULL AND contact_hash IS NOT NULL)
  )
);

CREATE UNIQUE INDEX block_rules_manual_unique_idx ON block_rules(owner_id, blocked_user_id) WHERE blocked_user_id IS NOT NULL;
CREATE UNIQUE INDEX block_rules_contact_unique_idx ON block_rules(owner_id, contact_hash) WHERE contact_hash IS NOT NULL;

CREATE TABLE reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reported_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reason TEXT NOT NULL,
  detail TEXT,
  status report_status NOT NULL DEFAULT 'open',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (reporter_id <> reported_user_id)
);

CREATE INDEX reports_status_created_idx ON reports(status, created_at DESC);
