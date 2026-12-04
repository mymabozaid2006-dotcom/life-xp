# LIFE XP full-stack project

React + Vite frontend, Node.js/Express API, and Supabase Auth/Postgres.

## Setup

1. Copy `.env.example` to `.env` and fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`.
2. Create `.env.local` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` for the browser client.
3. Run `npm install`.
4. Run `npm run server` in one terminal and `npm run dev` in another.
5. Run `supabase/seed.sql` in the Supabase SQL Editor to add the shared rewards catalog. It is safe to run again.

Email confirmation is enabled. After registration, open the confirmation email before logging in. If the message expires or does not arrive, try signing in and use **Resend confirmation email**.

The browser uses only a Supabase publishable key. Never put a service-role key in frontend code.

