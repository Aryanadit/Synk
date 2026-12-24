# Synk verification report

**Checked:** 2026-12-25 (Asia/Kolkata)  
**Scope:** local frontend/backend with configured MongoDB, Cloudinary, and Resend services, plus the hosted Vercel frontend. Secrets and the MongoDB URI were not printed.

## Result summary

The MongoDB connection is working now. The backend connected to Atlas and started on port `5050`. The frontend served from Vite, and its `/api` proxy reached the backend. The expanded two-user flow passed login, validation failures, profile and message image uploads, message persistence, live message delivery, online presence, typing/stop-typing events, history, and logout. The profile upload test exposed and helped fix a real in-memory Multer bug. A profile image update also appeared in the other active UI session without reloading.

The hosted demo root and client-side signup navigation work. A direct visit or refresh of `/signup` returns a Vercel 404; a SPA rewrite was added to `frontend/vercel.json`, but it still needs deployment to the hosted project. The local browser UI was checked with two simultaneous authenticated users: online/offline presence changed visibly, incoming typing showed `typing…`, stop-typing cleared it, typing in the composer reached the other socket, and a UI-sent message appeared locally and arrived at the other account’s socket. Resend credentials were checked through a read-only API call; a welcome message was not sent because no recipient address was provided.

## Detailed checks

| Check | Result | Evidence |
| --- | --- | --- |
| MongoDB connection | PASS | Mongoose connected successfully to the configured Atlas cluster. Earlier `ENOTFOUND` DNS failures no longer reproduce. |
| Backend startup | PASS | `npm run dev` connected to MongoDB and logged that the server was listening on port `5050`. |
| Protected auth endpoint without a cookie | PASS | `GET /api/auth/check` returned HTTP 401 and `{ "success": false, "message": "Unauthorized" }`. |
| Frontend dev server | PASS | Vite served the HTML at `http://127.0.0.1:5173/`. |
| Vite API proxy | PASS | `GET http://127.0.0.1:5173/api/auth/check` reached the backend and returned the expected HTTP 401. |
| Vite Socket.IO proxy | PASS | Authenticated Socket.IO client connected through `http://localhost:5173` to backend port 5050. Websocket proxy was added because the frontend otherwise defaulted to the Vite origin without proxying `/socket.io`. |
| Dummy account creation | PASS | Two uniquely named dummy users were created directly with the User model. This avoided calling signup and its welcome-email integration. |
| Login | PASS | Both dummy users logged in through `POST /api/auth/login`; both responses set JWT cookies. |
| Authenticated identity | PASS | Both cookies passed `GET /api/auth/check` and returned the matching user IDs. |
| Socket authentication | PASS | Both users connected to Socket.IO using their login cookies. |
| Online presence event | PASS | Both socket clients received `onlineUsers` containing both connected dummy IDs. The chat and contact UI already consumes this store. |
| Typing and stop-typing events | PASS | Alice emitted both events; Bob received them with Alice’s ID. |
| Presence and typing UI | PASS | In the local browser, Bob’s connection changed the contact/header to Online. A second socket emitted typing and the header rendered `typing…`; stop-typing cleared it and disconnect changed the contact to Offline. Typing in Alice’s composer reached Bob’s socket. |
| Browser message send | PASS | Alice sent `UI browser chat verification` from the local composer; it appeared in Alice’s conversation and Bob’s connected socket received the `newMessage` event. |
| Message send and persistence | PASS | Alice sent a text message using `POST /api/messages/send/:id`; the response was HTTP 201 and returned the submitted text. |
| Live message event | PASS | Both Alice’s and Bob’s sockets received `newMessage` for the persisted message ID. |
| Profile image API upload | PASS | `PATCH /api/auth/update-profile` uploaded a PNG through Multer memory storage to Cloudinary and returned saved profile metadata. |
| Profile update socket event | PASS | Both authenticated sockets received the new `profileUpdated` payload after profile upload. |
| Other session avatar refresh | PASS | Alice’s open chat showed Bob’s updated Cloudinary avatar after Bob’s separate authenticated session uploaded it; Alice did not reload. |
| Message image API upload | PASS | Multipart PNG to `POST /api/messages/send/:id` returned a saved Cloudinary URL/public ID; both sockets received the image message. |
| Temporary Cloudinary service upload | PASS | A 1-pixel PNG uploaded and returned metadata; the temporary asset was deleted immediately. |
| Conversation history | PASS | Both users fetched the same message through `GET /api/messages/user/:id`. |
| Contacts and chat partners | PASS | Alice’s contacts response contained Bob; Bob’s chat-partners response contained Alice. |
| Logout | PASS | `POST /api/auth/logout` returned HTTP 200. |
| Logged-out access | PASS | `GET /api/auth/check` without a cookie returned HTTP 401 after logout. |
| Negative auth validation | PASS | Missing auth returned 401; wrong password, invalid email, short password, and duplicate signup returned HTTP 400. |
| Negative message/upload validation | PASS | Whitespace-only message and unsupported text-file upload both returned HTTP 400. The file type error previously surfaced as 500; upload errors now map to 400. |
| Resend credential/API check | PASS | Read-only Resend domains request was accepted. No email was sent. |
| Frontend automated tests | PASS | `npm test` passed 3 tests for missing/invalid timestamps and recent second/minute/hour formatting. |
| Frontend lint | PASS | `npm run lint` completed without errors or warnings. |
| Frontend production build | PASS | `npm run build` produced the Vite production bundle. |
| Backend syntax | PASS | `node --check` passed for backend JavaScript source files, including the integration script. |
| Hosted demo root | PASS | Vercel root URL loaded the login screen after the initial auth check. |
| Hosted signup via app navigation | PASS | Clicking Sign up from the loaded app rendered the signup screen at `/signup`. |
| Hosted signup deep link | FAIL | Directly opening `https://synk-frontend-five.vercel.app/signup` returned Vercel `404 NOT_FOUND`. Added `frontend/vercel.json` SPA fallback; not yet deployed. |
| Hosted route config fix | ADDED | `frontend/vercel.json` rewrites SPA paths to `index.html`; the live demo must be redeployed before retesting direct `/signup`. |

## Dummy records retained

These test records were deliberately left in MongoDB as requested. The `.invalid` email domain is reserved and not intended to receive mail. Generated passwords were random and were not printed or saved by the check. A first expanded run stopped at the broken profile-image handler and left its two dummy users; the rerun below passed and left the profile image and text/image messages.

- `synk.qa.alice.1798141130482-b07c0593@example.invalid`
- `synk.qa.bob.1798141130482-b07c0593@example.invalid`
- Persisted test message ID: `6b2d74cee5aac7a952e2190d`
- `synk.qa.alice.1798141632239-83891c30@example.invalid` and `synk.qa.bob.1798141632239-83891c30@example.invalid` (profile upload regression run; no message was created)
- `synk.qa.alice.1798141680349-ef1f5f74@example.invalid`
- `synk.qa.bob.1798141680349-ef1f5f74@example.invalid`
- Persisted text message ID: `6b2d76f53479258ea4c2d44f`
- Persisted image message ID: `6b2d76f63479258ea4c2d453`
- `synk.ui.alice.1798141989544-4e1c0b42@example.invalid` and `synk.ui.bob.1798141989544-4e1c0b42@example.invalid` (local browser UI presence/typing check)
- The UI test pair above also has one retained message with text `UI browser chat verification`.
- `synk.qa.alice.1798143072650-c6669b57@example.invalid` and `synk.qa.bob.1798143072650-c6669b57@example.invalid` (profile broadcast integration check)
- Persisted text message ID: `6b2d7c66b21f416fd56b21fd`
- Persisted image message ID: `6b2d7c67b21f416fd56b2201`

The message text identifies this as an integration check. Each future integration run creates another unique pair and message; it does not clean up earlier fixtures.

## Not checked yet

- **Signup welcome-email delivery:** Resend API credentials work, but delivery was not attempted because no recipient address was supplied. The test accounts were created directly via Mongoose to avoid triggering email.
- **Two separate browser windows:** The browser automation couldn’t open/control a second browser window. The checks used Alice’s live browser UI with Bob logged in through a separate authenticated Socket.IO client. Messages reached Bob’s session and the profile avatar changed in Alice’s UI without reload; a second rendered browser window was not observed.
- **Additional negative paths:** Malformed Mongo IDs and a file larger than the 50 MB limit have not been exercised. Unsupported file type and empty message are covered.
- **Rate-limit behavior:** Limits were not driven to threshold.
- **Production deployment of fix:** `frontend/vercel.json` is in the repo; it must be deployed before the hosted `/signup` deep-link check can be repeated.

## Repeating the integration check

From `backend/`, with the backend environment configured and MongoDB reachable:

```sh
npm run dev
```

In another terminal, from `backend/`:

```sh
npm run verify:integration
```

The integration script uses the backend `.env`, expects the API at `http://localhost:5050/api` (override with `SYNK_API_URL` if needed), creates persistent dummy users and a persistent message, tests REST and Socket.IO, then disconnects its clients. It does not delete records or print passwords. Review the generated account emails before rerunning if you plan to manage fixture data manually.
