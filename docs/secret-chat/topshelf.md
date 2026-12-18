# Chat Securely for TopShelf

TopShelf embeds the OnePeek chat pages from `onepeek.io`. The browser client still generates device keys, handles MLS membership and encrypts messages before sending them. TopShelf’s invite landing page sends the original token and owner pin to the installed app in a URL fragment.

## Release order

1. Apply `20261206190113_topshelf_chat_accounts.sql` to the OnePeek Supabase project after the existing chat migrations.
2. Deploy the OnePeek application with `/chat/topshelf` and the TopShelf website with `/chat-invite`.
3. Test two OnePeek accounts on separate Mac app sessions. Verify a new invite opens TopShelf, the owner can admit the recipient, and both can read a sent message. Test email confirmation and email-link sign-in from the Mac where the request began. The existing OnePeek `/auth/callback` must allow its same-origin PKCE callback parameters.
4. Release the Mac app with Chat Securely enabled.

The regular OnePeek join RPC rejects TopShelf account-only invites. The TopShelf join RPC rejects anonymous accounts and leaves an invite unused after a refused join. Both paths use the same room, access code, membership and MLS functions. The app opens its join link through the registered `topshelf://` scheme.

A OnePeek account UUID identifies each profile. Its owner can set a username, avatar colour and optional resized photo. The username goes to members in the existing encrypted nickname message when creating or joining a conversation. Profile photos and avatar choices stay in the owner's profile table. Existing OnePeek guest invites keep their current behavior.

## Community staging

The staged route is `/chat/community` and its profile settings are at `/chat/community?settings=1`. The directory uses OnePeek accounts, and both messages and attachments use the existing MLS room transport. An addressed request requires the recipient's OnePeek account and a registered device. Broad invite links are disabled for those rooms.

Apply the Community migration in an isolated OnePeek test project and verify profile discovery, an offline request, recipient consent, and message and attachment delivery before switching the Mac client to the new route. Existing TopShelf and OnePeek profiles use different account IDs. Moving old history requires proving control of both accounts and importing on a client that can encrypt to the recipient's OnePeek room.
