# TopShelf Community account

The Community settings page uses OnePeek’s Supabase sessions for Google, Microsoft, and email verification. The email code verifies an existing address and creates a Community account when the address is new. Sign-in redirects go to the OnePeek callback and return to TopShelf from there.

In the OnePeek preview project, configure Google and Azure providers. For Microsoft, the Entra registration must support personal Microsoft accounts and use the Supabase callback URL shown by the provider settings. Allow the OnePeek preview’s auth callback URL in Supabase before testing OAuth.

Community email codes use the existing OnePeek transactional mailer. Configure `MANDRILL_API_KEY` or `RESEND_API_KEY`, `EMAIL_FROM`, and the Supabase service role on the server. The Community endpoint uses Supabase’s generated one-time code and the client verifies it with Supabase Auth. Email link and password flows continue to use the project’s existing Auth templates.

Test a new Microsoft address, an existing address, an incorrect code, resend, and the return from the browser before enabling this flow for users.
