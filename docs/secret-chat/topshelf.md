# Chat Securely for TopShelf

TopShelf embeds the OnePeek chat pages from `onepeek.io`. The browser client still generates device keys, handles MLS membership and encrypts messages before sending them. TopShelf’s invite landing page sends the original token and owner pin to the installed app in a URL fragment.

## Release order

1. Apply `20261206123319_topshelf_chat_accounts.sql` to the OnePeek Supabase project after the existing chat migrations.
2. Deploy the OnePeek application with `/chat/topshelf` and the TopShelf website with `/chat-invite`.
3. Test two OnePeek accounts on separate Mac app sessions. Verify a new invite opens TopShelf, the owner can admit the recipient, and both can read a sent message. Test email confirmation and email-link sign-in from the Mac where the request began. The existing OnePeek `/auth/callback` must allow its same-origin PKCE callback parameters.
4. Release the Mac app with Chat Securely enabled.

The regular OnePeek join RPC rejects TopShelf account-only invites. The TopShelf join RPC rejects anonymous accounts and leaves an invite unused after a refused join. Both paths use the same room, access code, membership and MLS functions. The app opens its join link through the registered `topshelf://` scheme.

A OnePeek account UUID identifies each profile. Its owner can set a username, avatar colour and optional resized photo. The username goes to members in the existing encrypted nickname message when creating or joining a conversation. Profile photos and avatar choices stay in the owner's profile table. Existing OnePeek guest invites keep their current behavior.
