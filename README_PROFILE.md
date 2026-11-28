# Karaoke creator accounts — setup and status

## Already connected
- Supabase project URL and browser-safe publishable key are configured in `supabase-config.js`.
- The account tables, indexes, trigger, row-level security policies, grants and avatar bucket have been created in the connected Supabase project.
- Existing karaoke rendering remains in `index.html`; profile code is isolated in `profile.js` and `profile.css`.

## One-time provider settings still required
These provider credentials cannot be generated from the repository or inferred from the Supabase project:
1. **Google OAuth:** create a Web OAuth client in Google Cloud Console. Add Supabase's callback URL (`https://povwuvbekhvmjxjmnfqv.supabase.co/auth/v1/callback`) as an authorized redirect URI, then add the Google Client ID and Client Secret in Supabase → Authentication → Providers → Google.
2. **Allowed site redirect:** add the exact deployed site URL to Supabase → Authentication → URL Configuration (Site URL and Redirect URLs). The repository currently does not expose a verified Pages deployment URL.
3. **Email OTP delivery:** Supabase's built-in SMTP is restricted to project-team email addresses and is not intended for public production signups. Configure a custom SMTP provider to send OTP codes to arbitrary Gmail addresses. Do not put SMTP credentials in this public repository.

## Features in this first profile version
- Google OAuth and email OTP code sign-in (after provider setup).
- Edit display name, unique username, bio and avatar.
- Follow/unfollow accounts; show follower and following totals.
- Profile-like counter.

**Important:** The displayed likes count is likes received on the profile, not likes on individual exported videos. Videos are still rendered locally and are not published as online records, so video-specific likes need a later publishing feature.

## Security notes
- Only the Supabase publishable key is in browser code. Never commit a secret/service-role key.
- Public profile data is readable; profile updates and follows/likes are restricted by RLS to the signed-in owner.
- The new-user trigger function is in the non-exposed `private` schema and has execute privileges revoked from public roles.
