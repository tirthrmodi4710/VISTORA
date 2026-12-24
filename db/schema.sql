CREATE TABLE IF NOT EXISTS bookings (
  id          text PRIMARY KEY,
  movie_id    integer NOT NULL,
  title       text NOT NULL,
  cinema_id   text NOT NULL,
  show_date   text NOT NULL,
  show_time   text NOT NULL,
  seats       text[] NOT NULL,
  total       numeric(10, 2) NOT NULL,
  name        text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- One row per sold seat. The primary key makes selling a seat twice impossible.
CREATE TABLE IF NOT EXISTS booked_seats (
  cinema_id   text NOT NULL,
  movie_id    integer NOT NULL,
  show_date   text NOT NULL,
  show_time   text NOT NULL,
  seat_id     text NOT NULL,
  booking_id  text NOT NULL REFERENCES bookings (id) ON DELETE CASCADE,
  PRIMARY KEY (cinema_id, movie_id, show_date, show_time, seat_id)
);

CREATE TABLE IF NOT EXISTS users (
  id             serial PRIMARY KEY,
  name           text NOT NULL,
  email          text NOT NULL UNIQUE,
  mobile         text NOT NULL UNIQUE,
  password_hash  text NOT NULL,
  role           text NOT NULL DEFAULT 'user',
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Only a hash of each session token is stored.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  text PRIMARY KEY,
  user_id     integer NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL
);

-- Recent sign-in attempts, to slow down password guessing.
CREATE TABLE IF NOT EXISTS login_attempts (
  identifier  text NOT NULL,
  at          timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE bookings ADD COLUMN IF NOT EXISTS user_id integer REFERENCES users (id);
