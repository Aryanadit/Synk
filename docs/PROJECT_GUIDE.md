# Synk project guide

Synk is a browser based one-to-one chat application. Users create an account, browse contacts, open a conversation, send text or images, and receive messages and online presence updates in real time.

## Start here

- [Step-by-step start guide](START_HERE.md): online demo, prerequisites, environment setup, terminal commands, first chat, troubleshooting.
- [Source reference](SOURCE_REFERENCE.md): current file-by-file responsibilities, callable functions, input dependencies, and return behavior.
- [Project dossier](PROJECT_DOSSIER.md): architecture and design decisions.
- [Frontend notes](frontend_README.md): frontend-specific notes.
- [Roadmap](ROADMAP.md): planned work (verify entries against the current code before treating them as implemented).
- [Interview preparation](INTERVIEW_PREP_DOCS.md): technical discussion material.
- [Design guidelines](design_guidelines.txt): visual direction.
- [Screenshots](images/): UI examples.

## Architecture

```text
React SPA (Vite :5173)
  ├── Axios REST requests /api/* ──> Express HTTP server (:5050)
  │                                  ├── auth and user controllers
  │                                  ├── message controllers
  │                                  └── Mongoose ──> MongoDB
  └── Socket.IO + JWT cookie ──────> presence and live message events
                                     ├── Cloudinary (optional image storage)
                                     └── Resend (optional welcome email)
```

The frontend uses React Router for pages, Zustand for auth/chat/socket/theme state, Axios for REST, and Socket.IO Client for live events. The backend uses Express 5, Mongoose, JWT cookies, and Socket.IO. Presence and socket ID mappings are process-local memory, so a multi-instance deployment needs shared Socket.IO state/adapter support.

## Local setup

Requirements: Node.js 18 or newer, npm, and a MongoDB URI. `backend/.env.example` and `frontend/.env.example` are the environment templates.

```sh
cd backend
npm install
cp .env.example .env
# Set MONGODB_URI and a private JWT_SECRET_KEY in .env.
npm run dev
```

In a second terminal:

```sh
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The Vite dev server proxies `/api` and the Socket.IO websocket path to `http://localhost:5050`. The backend default port is now 5050. Local mode uses `CLIENT_URL=http://localhost:5173`, `NODE_ENV=development`, and a local MongoDB database such as `mongodb://127.0.0.1:27017/synk`.

Optional integrations:

- Cloudinary credentials enable profile and chat image uploads. Media upload routes use in-memory Multer before Cloudinary storage.
- Resend credentials and sender values enable signup welcome email. Signup catches email delivery failures and still completes account creation.
- For a separately hosted frontend/API, set `VITE_API_URL` to the backend origin ending in `/api`, and set backend `CLIENT_URL` to the frontend origin. Cookie credentials and Socket.IO CORS must permit that origin.

Never commit `.env` files or real secrets. The root `.gitignore` ignores `.env*` except `.env.example`.

## Commands and verification

From `frontend/`:

```sh
npm run dev       # Vite development server
npm run build     # production bundle in frontend/dist
npm run preview   # serve the production bundle locally
npm run lint      # ESLint checks
npm test          # Node test runner tests
```

From `backend/`: `npm run dev` starts nodemon; `npm start` starts Node directly. Backend startup connects to MongoDB before binding the HTTP server and exits if the database connection fails.

`npm run verify:integration` runs the live REST + Socket.IO integration flow in `backend/`. It creates two uniquely named dummy accounts and a message in MongoDB and intentionally leaves them there; each run creates another pair. See [the verification report](VERIFICATION_REPORT.md) for the recorded result and remaining checks.

## API surface

All API paths are prefixed with `/api`. Auth routes are public except profile update and auth check. Message and user routes require the `jwt` cookie.

| Method | Path | Access | Behavior |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | Public, auth limiter | Create account, issue cookie, attempt welcome email |
| POST | `/api/auth/login` | Public, auth limiter | Verify credentials and issue cookie |
| POST | `/api/auth/logout` | Public | Clear cookie |
| PATCH | `/api/auth/update-profile` | Authenticated | Optional profile image upload |
| GET | `/api/auth/check` | Authenticated | Return current safe user |
| GET | `/api/messages/contacts` | Authenticated | List other users |
| GET | `/api/messages/partners` | Authenticated | List users in existing conversations |
| GET | `/api/messages/user/:id` | Authenticated | Return conversation messages oldest first |
| POST | `/api/messages/send/:id` | Authenticated | Send text and/or `file` image; persist and emit `newMessage` |
| GET | `/api/users/` | Authenticated | List other users for sidebar |

Successful responses use `{ statusCode, message, data, success }` via `ApiResponse`. Errors use `{ success: false, message }` via the Express error handler.

## Data model and live events

`User` stores email, full name, bcrypt password hash, profile image metadata, online state, and last-seen timestamp. `Message` stores sender and receiver ObjectIds, text, optional image metadata, and Mongoose timestamps. Message validation requires text or image. Passwords are hashed on save and compared through a model method.

Socket authentication reads the JWT cookie during the handshake. On connect, the backend maps each user ID to one or more socket IDs, updates presence, and broadcasts `onlineUsers`. Disconnect is debounced for three seconds to avoid a quick reconnect flickering offline. The client listens for `newMessage`; the server emits to both sender and receiver sockets after persistence. The message composer emits `typing` and debounced `stopTyping`; the selected contact header displays the typing state. Profile changes emit `profileUpdated`, and connected clients update the matching contact, chat, and profile avatar without reloading.

## Live demo

The hosted frontend linked by the project is [Synk on Vercel](https://synk-frontend-five.vercel.app/). Direct `/signup` currently returns Vercel 404 while in-app navigation works. `frontend/vercel.json` now adds an SPA fallback; redeploy the frontend before expecting that hosted route fix to take effect. The working experience also depends on the remote API environment being available.

## Known operational boundaries

- MongoDB is required to start the backend.
- Media and welcome email depend on optional external credentials.
- Rate limiting and socket presence use in-process/default storage and are not coordinated across backend replicas.
- The frontend can build without a running backend; signup, chat, presence, and upload behavior need configured services to work end to end.
- No separate API gateway, analytics pipeline, queue worker, Redis service, or metrics stack is implemented.

## Keeping this guide current

When code is added or changed, update [SOURCE_REFERENCE.md](SOURCE_REFERENCE.md) for file responsibilities and function contracts, then update this guide if setup, architecture, routes, integrations, or commands changed. Review `git status` and the file tree before merging so new files are included and deleted or moved files do not remain described as current.
