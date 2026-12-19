# TopShelf Community account

The Community settings page uses OnePeek’s Supabase sessions for Google, Microsoft, and email verification. The email code verifies an existing address and creates a Community account when the address is new. Sign-in redirects go to the OnePeek callback and return to TopShelf from there.

In the OnePeek preview project, configure Google and Azure providers. For Microsoft, the Entra registration must support personal Microsoft accounts and use the Supabase callback URL shown by the provider settings. Allow the OnePeek preview’s auth callback URL in Supabase before testing OAuth.

Use `supabase/templates/community-magic-link.html` for the Magic Link email template and `supabase/templates/community-confirmation.html` for Confirm Signup. Set their subjects to **Your TopShelf Community sign-in code** and **Verify your TopShelf Community account**, respectively. Configure a verified sender with the project’s SMTP provider. Both templates include the Supabase-generated code and the confirmation link so existing link and password flows continue to work.

Test a new Microsoft address, an existing address, an incorrect code, resend, and the return from the browser before enabling this flow for users.
