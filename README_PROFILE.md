# VibeStudio Pro — account/profile setup

The existing karaoke editor and local video rendering remain in `index.html`. The account feature is added as isolated files and a small header/modal include.

## 1. Create a free Supabase project
1. Create a project at https://supabase.com/dashboard.
2. In Project Settings → API, copy the Project URL and the **anon/public** key.
3. Put them into `supabase-config.js`. Never use the service_role key in browser code.

## 2. Create the database
1. Open Supabase → SQL Editor.
2. Paste and run all of `supabase-schema.sql`.

This creates profiles, follows, profile likes, row-level security policies, and a public avatar bucket.

## 3. Enable Google login
1. In Google Cloud Console create an OAuth Client ID (Web application).
2. Add the Supabase callback URL shown in Supabase → Authentication → Providers → Google to the Google OAuth Authorized redirect URIs.
3. Paste the Google Client ID and Client Secret into Supabase → Authentication → Providers → Google and enable the provider.
4. In Supabase → Authentication → URL Configuration, add the deployed GitHub Pages site URL to Site URL and Redirect URLs.

## 4. Enable 6-digit Gmail codes
1. In Supabase → Authentication → Providers → Email, enable email sign-in.
2. In Authentication → Email Templates, edit the Magic Link template to show the one-time code using `{{ .Token }}` (not only the confirmation URL).
3. The UI asks for a six-digit code and verifies it with Supabase Auth.

Supabase's built-in email sender has rate limits; production use may require configuring a custom SMTP provider. Google OAuth and email OTP are separate sign-in methods.

## 5. Deploy
Commit/push the repository to GitHub Pages as usual. No Render server is needed for these account/profile operations.

## Current feature scope / important note
- Users can sign in with Google or a 6-digit email OTP, edit their display name, unique username, bio and avatar, follow/unfollow accounts, and like a profile.
- Follower, following and received profile-like counts are read from the database.
- **The current karaoke app creates videos locally and does not publish video records online.** Therefore this first version's "Layklar" counter is likes received on the user's profile, not likes on individual exported videos. Per-video likes require a video publishing/storage feature later.
- If the Supabase URL/key are not configured, the existing editor continues to work normally; only account sign-in remains unavailable.
