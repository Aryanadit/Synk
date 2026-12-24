## 1. One-paragraph elevator pitch
Synk is a full-stack one-to-one chat application for users who want authenticated real-time messaging with a quiet React UI. The implemented system consists of a Vite/React frontend, an Express 5 backend, MongoDB via Mongoose, Socket.IO for real-time delivery and presence, Cloudinary for media uploads, Resend for welcome emails, and JWT authentication stored in an httpOnly cookie. The core problem it solves is: after signup/login, a user can find other users, open a conversation, send text or image/video messages, receive live message updates, and see online/last-seen status.

## 2. Architecture
- **Frontend SPA:** `frontend/src/main.jsx:10` mounts React, wraps the app in `BrowserRouter` at `frontend/src/main.jsx:12`, and `frontend/src/App.jsx:35` declares routes. Protected chat access is enforced client-side in `frontend/src/components/ProtectedRoute.jsx:4`; public login/signup redirection is in `frontend/src/components/PublicRoute.jsx:4`.
- **API server:** `backend/server.js:22` creates the Express app; `backend/server.js:25` wraps it in an HTTP server because Socket.IO needs the same server object. Middleware order is CORS at `backend/server.js:27`, global rate limiting at `backend/server.js:34`, JSON parsing at `backend/server.js:35`, cookie parsing at `backend/server.js:36`, then route mounting at `backend/server.js:38`.
- **Authentication:** REST auth routes are mounted at `backend/server.js:38` and mapped in `backend/routes/auth.routes.js:10`. Login and signup issue a JWT cookie through `generateToken(existingUser._id, res)` at `backend/controllers/auth.controller.js:34` and `backend/controllers/auth.controller.js:75`. The cookie attributes are set in `backend/utils/generateToken.js:17`.
- **Database:** MongoDB is the implemented database, not PostgreSQL. Connection is created by `connectToMongoDB()` in `backend/config/db.js:4` and called during server startup at `backend/server.js:52`. Mongoose models are in `backend/models/user.model.js` and `backend/models/message.model.js`.
- **Realtime layer:** `initSocket(server)` is called at `backend/server.js:45`. Socket.IO is initialized in `backend/socket/socket.js:19`, uses socket auth at `backend/socket/socket.js:27`, maintains in-memory user-to-socket mappings through `backend/socket/socket.manager.js:1`, and registers typing events in `backend/socket/socket.events.js:4`.
- **Rate limiting:** The backend uses `express-rate-limit`, not Redis. `globalLimiter` is configured at `backend/middlewares/rateLimiter.middleware.js:3` with `windowMs: 15 * 60 * 1000` and `max: 100`; `authLimiter` is configured at `backend/middlewares/rateLimiter.middleware.js:12` with `max: 5` and `skipSuccessfulRequests: true`.
- **Media storage:** Uploads are parsed with memory-backed Multer at `backend/middlewares/multer.middleware.js:24`, then streamed to Cloudinary in `backend/services/media.service.js:5`.
- **Email:** Resend is configured in `backend/config/resend.js:3`; signup calls `sendWelcomeEmail()` at `backend/controllers/auth.controller.js:77`.
- **API Gateway:** [NOT IMPLEMENTED] There is no separate API Gateway component. Express itself is the API server.
- **Redis:** [NOT IMPLEMENTED] No Redis client, Redis Streams, Redis adapter, Redis Lua script, or Redis-backed rate limiter exists in the repository.
- **Postgres:** [NOT IMPLEMENTED] The code uses MongoDB/Mongoose, not PostgreSQL.
- **Nginx:** [NOT IMPLEMENTED] No nginx config exists.
- **Prometheus/Grafana:** [NOT IMPLEMENTED] No metrics endpoint, scrape config, dashboard, or instrumentation exists.
- **Worker/consumer processes:** [NOT IMPLEMENTED] No background worker process exists. Welcome email is sent inline during signup, and media upload is performed inline during request handling.

Request lifecycle: send one message end to end:

1. The user types in `frontend/src/components/MessageInput.jsx:117`; pressing Enter triggers `onKeyDown()` at `frontend/src/components/MessageInput.jsx:58`, which calls `submit()` at `frontend/src/components/MessageInput.jsx:42`.
2. `submit()` calls the Zustand action `sendMessage({ text, imageFile })` at `frontend/src/components/MessageInput.jsx:48`.
3. `sendMessage()` in `frontend/src/store/useChatStore.js:69` creates `FormData` at `frontend/src/store/useChatStore.js:82`, then posts to `/messages/send/${selectedUser._id}` at `frontend/src/store/useChatStore.js:88`.
4. Axios prepends `VITE_API_URL` and sends cookies because `withCredentials: true` is set in `frontend/src/lib/axios.js:3`.
5. Express receives the request after global middleware in `backend/server.js:34`; `/api/messages` is protected by `protectRoute` at `backend/server.js:39`.
6. `protectRoute` reads `req.cookies.jwt` at `backend/middlewares/auth.middleware.js:7`, verifies it at `backend/middlewares/auth.middleware.js:16`, loads the user at `backend/middlewares/auth.middleware.js:21`, and sets `req.user` at `backend/middlewares/auth.middleware.js:34`.
7. `backend/routes/message.routes.js:17` maps `POST /send/:id` through `upload.single("file")` into `sendMessage`.
8. `sendMessage()` in `backend/controllers/message.controller.js:39` reads text, receiver ID, and sender ID. If a file exists, it calls `uploadMedia(req.file.buffer, "messages")` at `backend/controllers/message.controller.js:49`.
9. The media service streams the buffer to Cloudinary via `cloudinary.uploader.upload_stream` at `backend/services/media.service.js:11`.
10. The controller validates that either text or media exists at `backend/controllers/message.controller.js:57`, validates the receiver at `backend/controllers/message.controller.js:62`, and writes the MongoDB message with `Message.create()` at `backend/controllers/message.controller.js:68`.
11. After persistence, the controller fetches Socket.IO using `getIO()` at `backend/controllers/message.controller.js:81`, gets receiver sockets at `backend/controllers/message.controller.js:83`, emits `"newMessage"` to each receiver socket at `backend/controllers/message.controller.js:85`, then emits to each sender socket at `backend/controllers/message.controller.js:90`.
12. The frontend subscribes in `frontend/src/pages/ChatPage.jsx:24`; `subscribeToMessages()` installs the `"newMessage"` listener at `frontend/src/store/useChatStore.js:117`; duplicate messages are avoided by `_id` at `frontend/src/store/useChatStore.js:130`.

ASCII architecture diagram:

```text
Browser / React SPA
  |  REST over HTTP, cookie credentials
  |  Socket.IO WebSocket, cookie auth
  v
Node HTTP Server: backend/server.js
  |
  +-- Express middleware pipeline
  |     CORS -> globalLimiter -> JSON -> cookieParser -> routes -> errorHandler
  |
  +-- REST routes
  |     /api/auth     -> auth.controller.js -> User model -> MongoDB
  |     /api/messages -> auth.middleware.js -> message.controller.js -> Message/User models -> MongoDB
  |     /api/users    -> auth.middleware.js -> user.controller.js -> User model -> MongoDB
  |
  +-- Socket.IO
  |     socket.auth.middleware.js -> socket.manager.js in-memory Map
  |     socket.events.js for typing/stopTyping
  |
  +-- External services
        Cloudinary for uploaded media
        Resend for welcome email
```

Data flow for analytics pipeline, separately from the rate-limit path:

- **Analytics pipeline:** [NOT IMPLEMENTED] There is no analytics event producer, queue, consumer, warehouse table, dashboard, or metrics exporter. No code writes analytics events to Redis, Postgres, MongoDB, Prometheus, or a third-party analytics system.
- **Rate-limit path:** `backend/server.js:34` applies `globalLimiter` before JSON parsing and route handling. `backend/routes/auth.routes.js:10` and `backend/routes/auth.routes.js:11` additionally apply `authLimiter` to login/signup. The configured limiter is process-local unless `express-rate-limit` is configured with an external store; this code does not configure one at `backend/middlewares/rateLimiter.middleware.js:3`.

## 3. Design decisions (MOST IMPORTANT SECTION)
**Decision:** Use `express-rate-limit` configured windows instead of a custom token bucket.
**Why:** The codebase only needs coarse abuse protection: 100 requests per 15 minutes globally at `backend/middlewares/rateLimiter.middleware.js:3` and 5 auth attempts per 15 minutes at `backend/middlewares/rateLimiter.middleware.js:12`. The package gives a middleware-shaped solution that fits Express routes directly.
**Alternatives considered:** Token Bucket would allow bursts while preserving an average rate, but requires token state and careful refill logic. Fixed Window is simpler and roughly matches the current `windowMs`/`max` configuration, but users can burst around boundaries. Sliding Window Log is precise but memory-heavy because every request timestamp must be retained. Sliding Window Counter is smoother than fixed window with less memory than logs, but more complex and still needs shared state for multiple instances.
**When this choice would be WRONG:** If the app runs multiple backend instances, or needs accurate per-user/per-IP limits under high traffic, the current in-process/default limiter becomes insufficient; a Redis-backed sliding window or token bucket would win.

**Decision:** No Redis Lua scripts; use application middleware and MongoDB writes.
**Why:** The repository has no Redis dependency or Lua files. The implemented rate limiter is `express-rate-limit` at `backend/middlewares/rateLimiter.middleware.js:1`, and the implemented persistence layer is Mongoose.
**Alternatives considered:** Redis Lua scripts provide server-side atomic operations for counters and token buckets, but introduce Redis as a required dependency. Redis `MULTI/EXEC` can group commands atomically but may be more verbose than a Lua script for conditional logic. Redis `INCR+EXPIRE` is simple but has a race if expiration is not set correctly after increment. Application-level locking is easy to reason about in one process but fails across multiple processes or hosts.
**When this choice would be WRONG:** If rate limits or presence must be consistent across horizontal instances, Redis-backed atomic operations become appropriate.

**Decision:** Atomicity is mostly delegated to MongoDB document writes and single-process maps; no custom distributed critical section exists.
**Why:** Message creation is one `Message.create()` call at `backend/controllers/message.controller.js:68`. Presence updates use the in-memory map in `backend/socket/socket.manager.js:1`, then MongoDB updates in `backend/socket/socket.js:42` and `backend/socket/socket.js:68`.
**Alternatives considered:** A transaction could coordinate message persistence and notification bookkeeping, but there is no notification table. A queue could emit only after durable commit, but no worker exists. Redis locks could coordinate presence across instances, but Redis is not implemented.
**When this choice would be WRONG:** In a multi-instance deployment, two processes would have different `userSocketMap` states, so emitting to connected users and computing online users would be incomplete.

Exact race condition prevented in current code:

- `frontend/src/store/useChatStore.js:115` calls `socket.off("newMessage")` before installing a new listener at `frontend/src/store/useChatStore.js:117`. Without that, every conversation selection could register another listener and append the same incoming message multiple times.
- `frontend/src/store/useChatStore.js:130` checks existing message `_id` before appending. Without that, the sender could see duplicates because the server emits `"newMessage"` to sender sockets at `backend/controllers/message.controller.js:88` and the REST response also returns the new message at `backend/controllers/message.controller.js:95`.
- `backend/socket/socket.js:34` clears an existing disconnect timer when a user reconnects quickly. Without it, a stale timer could mark a user offline even after reconnection.

**Decision:** Stateless REST authentication with JWT cookie; stateful socket presence kept in memory.
**Why:** REST requests authenticate by verifying the cookie token each time in `backend/middlewares/auth.middleware.js:16`, so REST does not require server-side session storage. Socket presence requires connection state, so `socket.manager.js` maintains a `Map` from user ID to socket IDs at `backend/socket/socket.manager.js:1`.
**Alternatives considered:** Sticky sessions can keep a user attached to the same backend instance, but reduce load-balancing flexibility. Server-side sessions in Redis allow revocation and centralized session state, but add infrastructure. Pure stateless WebSockets are not realistic because active sockets are inherently connection state.
**When this choice would be WRONG:** If the app is deployed with multiple backend instances and no Socket.IO adapter, users connected to one instance cannot be reached from another instance.

**Decision:** No Redis Streams/Pub/Sub/message queue; send messages through REST, persist to MongoDB, then emit directly through Socket.IO.
**Why:** `sendMessage()` persists with `Message.create()` at `backend/controllers/message.controller.js:68`, then immediately emits with Socket.IO at `backend/controllers/message.controller.js:83`. This is simple and keeps the interview-sized system understandable.
**Alternatives considered:** Redis Pub/Sub would distribute realtime events across backend instances but does not persist events. Redis Streams would add durable stream semantics and consumer groups but require consumer management. Kafka/RabbitMQ would support stronger producer-consumer decoupling and backpressure but are operationally heavier. Direct DB writes, which this code uses, are simplest but couple request latency to DB and fanout.
**When this choice would be WRONG:** If message fanout, email, push notifications, moderation, or analytics become slow or unreliable enough to affect request latency, a queue/stream should decouple them.

**Decision:** Use MongoDB/Mongoose, not PostgreSQL.
**Why:** The implemented schemas use nested fields like `profilePic.url` and `image.public_id` in `backend/models/user.model.js:21` and `backend/models/message.model.js:18`, and use Mongoose hooks/methods at `backend/models/user.model.js:41` and `backend/models/user.model.js:46`.
**Alternatives considered:** PostgreSQL would provide relational constraints, joins, migrations, and stronger query planning for analytics. Redis would be fast for ephemeral presence but not enough for durable chat history. A time-series database would help analytics over events but is not a natural primary store for users/messages.
**When this choice would be WRONG:** If the product needs strict relational integrity, advanced reporting, complex joins, or transactional workflows across many entities, PostgreSQL is a better default.

**Decision:** Use Mongoose ODM instead of Prisma or raw SQL.
**Why:** The database is MongoDB and the code uses Mongoose schemas, validation, indexes, middleware, and methods. Examples: password hashing hook at `backend/models/user.model.js:41`, `comparePassword()` at `backend/models/user.model.js:46`, message validation at `backend/models/message.model.js:33`, and compound index at `backend/models/message.model.js:40`.
**Alternatives considered:** Prisma would provide a typed schema and migrations, especially strong with SQL databases, but Prisma is not present. Raw MongoDB driver would reduce abstraction and expose full MongoDB API, but require manual schema discipline. Raw SQL is not applicable because there is no SQL database here.
**When this choice would be WRONG:** If the team migrates to PostgreSQL or wants generated type-safe query clients and migration workflows, Prisma would become more attractive.

**Decision:** Use Express 5 instead of Fastify.
**Why:** Express is already wired through middleware and routers: `express()` at `backend/server.js:22`, `express.Router()` in `backend/routes/auth.routes.js:8`, and middleware-style error handling in `backend/middlewares/errorHandler.js:1`.
**Alternatives considered:** Fastify generally offers stronger schema-driven validation and performance. Koa provides a smaller async middleware core but less batteries-included routing ecosystem. NestJS adds structure and dependency injection but is heavier for this project size.
**When this choice would be WRONG:** If request throughput and schema-first validation become major requirements, Fastify would be a stronger candidate.

**Decision:** Use JavaScript ES modules, not TypeScript.
**Why:** `backend/package.json:4` and `frontend/package.json:5` set `"type": "module"`, and source files are `.js`/`.jsx`. There is no `tsconfig.json` in the project source inventory.
**Alternatives considered:** TypeScript would catch API shape mismatches, socket event payload mistakes, and model field mistakes earlier. JSDoc can add lightweight types but is less enforceable. Runtime validation libraries like Zod can validate boundaries but do not type the whole app.
**When this choice would be WRONG:** As the app grows or multiple developers work on it, TypeScript would reduce regressions in route payloads, store state, and Socket.IO events.

**Decision:** Run as separate frontend/backend npm processes, not Docker Compose.
**Why:** The only implemented scripts are npm scripts: backend `dev`/`start` at `backend/package.json:6`, frontend `dev`/`build`/`lint`/`preview` at `frontend/package.json:6`. There is no Dockerfile or compose file.
**Alternatives considered:** Docker Compose would standardize Node, MongoDB, and environment setup, but adds container overhead. A single host process serving both API and frontend build is simpler to deploy but less clean during development. Platform deployment such as Vercel plus separate API host simplifies frontend hosting but requires careful CORS/cookie setup.
**When this choice would be WRONG:** For reproducible team onboarding, CI, and production parity, Docker Compose would be better.

**Decision:** Use REST for writes and Socket.IO for delivery events.
**Why:** Message writes go through `POST /api/messages/send/:id` at `backend/routes/message.routes.js:17`, then Socket.IO broadcasts after persistence at `backend/controllers/message.controller.js:83`.
**Alternatives considered:** Pure WebSocket mutations would reduce one protocol hop but make auth, validation, and HTTP tooling less direct. Polling REST would be simpler than sockets but worse for realtime UX. Server-Sent Events support server-to-client push but not bidirectional realtime interaction.
**When this choice would be WRONG:** If all chat behavior becomes event-sourced or low-latency collaborative editing, a socket-first protocol may become cleaner.

**Decision:** Use httpOnly cookie JWT instead of localStorage token.
**Why:** `generateToken()` sets `httpOnly: true` at `backend/utils/generateToken.js:19`, and Axios sends cookies with `withCredentials: true` at `frontend/src/lib/axios.js:5`.
**Alternatives considered:** localStorage is easy for SPA auth but exposes tokens to XSS. Server-side sessions enable revocation but require shared session storage. Authorization headers are explicit but require JavaScript-accessible tokens unless paired with another mechanism.
**When this choice would be WRONG:** If CSRF protection is not added and cross-site cookie behavior is risky, bearer tokens plus strict XSS controls or CSRF tokens may be preferable.

## 4. Concurrency & OS concepts embodied in this project
- **Race conditions:** Duplicate socket listener registration is mitigated by `socket.off("newMessage")` before `socket.on("newMessage")` in `frontend/src/store/useChatStore.js:115`. Stale disconnect timers are mitigated by clearing timers on reconnect at `backend/socket/socket.js:34`.
- **Critical sections:** The in-memory `userSocketMap` in `backend/socket/socket.manager.js:1` is the critical shared state for presence within one Node process. Mutations happen in `addUserSocket()` at `backend/socket/socket.manager.js:3` and `removeUserSocket()` at `backend/socket/socket.manager.js:10`.
- **Mutual exclusion:** There is no explicit mutex. Node executes JavaScript callbacks on a single event loop thread, so synchronous `Map` mutations are not interleaved at instruction level. Across multiple Node processes, there is no mutual exclusion.
- **Atomicity:** MongoDB single-document writes are atomic, but the app does not wrap message creation plus socket emit in a transaction. `Message.create()` at `backend/controllers/message.controller.js:68` can succeed even if a later socket emit fails.
- **Concurrency vs parallelism:** The server handles concurrent I/O through Node's event loop and asynchronous MongoDB/Cloudinary/Resend calls. It is not using worker threads or clustering for parallel CPU execution.
- **Redis single-threaded event loop:** [NOT IMPLEMENTED] No Redis exists in this codebase.
- **Producer-consumer:** The closest implemented producer-consumer pattern is Socket.IO event production by the backend and consumption by frontend listeners: the backend emits at `backend/controllers/message.controller.js:85`, while the frontend consumes at `frontend/src/store/useChatStore.js:117`. There is no durable queue consumer.
- **Backpressure:** [NOT IMPLEMENTED] There is no queue depth, stream lag tracking, retry queue, or rate-based producer throttling beyond HTTP rate limiting. File size is capped by Multer at `backend/middlewares/multer.middleware.js:28`.
- **Blocking vs non-blocking I/O:** MongoDB, Cloudinary, and Resend operations are awaited asynchronously, e.g. `await Message.create()` at `backend/controllers/message.controller.js:68` and `streamifier.createReadStream(fileBuffer).pipe(stream)` at `backend/services/media.service.js:31`.
- **Horizontal vs vertical scaling:** Vertical scaling means running the current single process on a larger machine. Horizontal scaling is limited because `userSocketMap` at `backend/socket/socket.manager.js:1` is local memory and the rate limiter has no external store.
- **Statelessness:** REST auth is stateless because each protected request verifies JWT from the cookie at `backend/middlewares/auth.middleware.js:16`. Socket presence is stateful because sockets are stored in memory.
- **Idempotency:** Message send is not idempotent. Repeating `POST /api/messages/send/:id` will create multiple messages because `Message.create()` at `backend/controllers/message.controller.js:68` has no client request ID or deduplication key. Frontend display deduplication by `_id` at `frontend/src/store/useChatStore.js:130` only prevents duplicate rendering of the same persisted message.

## 5. Data model
User schema: `backend/models/user.model.js`

- `email` (`String`, required, unique, lowercase, trim) at `backend/models/user.model.js:5`: login identity and unique account key. The unique option creates a MongoDB unique index when Mongoose syncs indexes. Without it, duplicate accounts could be created despite the application-level lookup at `backend/controllers/auth.controller.js:59`.
- `fullName` (`String`, required) at `backend/models/user.model.js:12`: display name used in UI such as `frontend/src/components/ChatList.jsx:60`.
- `password` (`String`, required, minlength 6) at `backend/models/user.model.js:16`: stores the bcrypt hash, not plaintext. The pre-save hook hashes modified passwords at `backend/models/user.model.js:41`.
- `profilePic.url` and `profilePic.public_id` at `backend/models/user.model.js:21`: Cloudinary display URL plus deletion handle. `updateProfile()` deletes old Cloudinary media if `public_id` exists at `backend/controllers/auth.controller.js:126`.
- `isOnline` (`Boolean`, default false) at `backend/models/user.model.js:31`: persisted presence flag, updated on socket connect/disconnect in `backend/socket/socket.js:42` and `backend/socket/socket.js:68`.
- `lastSeen` (`Date`, default null) at `backend/models/user.model.js:35`: persisted offline timestamp, formatted on the client in `frontend/src/lib/formatLastSeen.js:1`.
- Timestamps enabled at `backend/models/user.model.js:39`: adds `createdAt` and `updatedAt`.

Message schema: `backend/models/message.model.js`

- `senderId` (`ObjectId`, ref `User`, required) at `backend/models/message.model.js:4`: sender foreign-key-like reference.
- `receiverId` (`ObjectId`, ref `User`, required) at `backend/models/message.model.js:9`: receiver foreign-key-like reference.
- `text` (`String`, trim) at `backend/models/message.model.js:14`: optional text payload.
- `image.url` and `image.public_id` at `backend/models/message.model.js:18`: optional Cloudinary media reference. The controller stores this shape at `backend/controllers/message.controller.js:72`.
- Validation hook at `backend/models/message.model.js:33`: rejects messages with neither trimmed text nor image. The controller duplicates this check at `backend/controllers/message.controller.js:57`.
- Timestamps enabled at `backend/models/message.model.js:31`: message ordering uses `createdAt`.

Indexes present and why:

- User `email` unique index from `backend/models/user.model.js:8`: speeds `User.findOne({ email })` in login/signup at `backend/controllers/auth.controller.js:22` and `backend/controllers/auth.controller.js:59`, and enforces uniqueness at the database level.
- Message compound index `{ senderId: 1, receiverId: 1, createdAt: -1 }` at `backend/models/message.model.js:40`: intended to speed conversation fetches that filter by sender/receiver and sort by time.

Queries that would be slow without indexes:

- `User.findOne({ email })` in `backend/controllers/auth.controller.js:22` would become a collection scan without an email index.
- `Message.find({ $or: [...] }).sort({ createdAt: 1 })` in `backend/controllers/message.controller.js:27` would scan many messages without sender/receiver/time indexing.
- `Message.find({ $or: [{ senderId }, { receiverId }] })` in `backend/controllers/message.controller.js:101` can still be slow at scale because the existing compound index helps the `senderId` branch more naturally than the `receiverId`-only branch. A separate `{ receiverId: 1, createdAt: -1 }` index or a conversation collection would help.
- `User.find({ _id: { $ne: loggedInUserId } })` at `backend/controllers/message.controller.js:14` returns all other users and will grow linearly with user count.

## 6. Performance
- **Exact benchmark methodology:** [NOT IMPLEMENTED] No k6 script, benchmark command, load-test config, VU count, duration, or ramp profile exists in the repository.
- **Reported numbers:** [NOT IMPLEMENTED] No benchmark output file exists. No hardware/setup numbers are recorded.
- **Current rate-limit configuration:** The only performance/abuse controls in code are 100 requests per 15 minutes globally at `backend/middlewares/rateLimiter.middleware.js:3` and 5 auth attempts per 15 minutes at `backend/middlewares/rateLimiter.middleware.js:12`.
- **Likely bottleneck from code:** `getChatPartners()` loads all messages involving the user at `backend/controllers/message.controller.js:101`, computes unique partner IDs in application memory at `backend/controllers/message.controller.js:105`, then queries users at `backend/controllers/message.controller.js:115`. For users with large histories, this becomes expensive before simple message send does.
- **What would break first at 10x load:** Single-instance presence and fanout would break operationally because `userSocketMap` at `backend/socket/socket.manager.js:1` is process-local. MongoDB message queries without better conversation modeling would become slower. Cloudinary uploads are inline, so large media uploads would hold request resources until upload completes.
- **Single Redis instance:** [NOT IMPLEMENTED] There is no Redis instance.
- **Redis clustering:** [NOT IMPLEMENTED]
- **Redis persistence tuning:** [NOT IMPLEMENTED]
- **MongoDB tuning:** [NOT IMPLEMENTED] No connection pool sizing, indexes beyond schema-level definitions, read preferences, write concerns, or migration/index management scripts are present.
- **Node clustering:** [NOT IMPLEMENTED] No `cluster`, PM2 config, or worker-thread strategy is present.

## 7. Known weaknesses and what I'd do next
- **No automated tests.** No Jest, Vitest tests, Supertest tests, or Playwright tests exist. Fix: add backend integration tests for auth/message routes and frontend store/component tests. Estimate: 1-2 days for useful baseline coverage.
- **Secrets/env files exist locally.** `backend/.env`, `frontend/.env`, and `frontend/.env.production` are present in the working tree, though ignored by `.gitignore`. Fix: add `.env.example` files and rotate any exposed real credentials. Estimate: 1-2 hours plus credential rotation time.
- **No CSRF protection for cookie auth.** JWT is in a cookie at `backend/utils/generateToken.js:17`, and CORS credentials are enabled at `backend/server.js:27`. Fix: add CSRF token or same-site strategy appropriate to deployment. Estimate: 0.5-1 day.
- **Cookie config is production-biased.** `generateToken()` always uses `sameSite: "none"` and `secure: true` at `backend/utils/generateToken.js:20`, which can fail on local HTTP. Fix: make cookie options environment-aware. Estimate: 1 hour.
- **Rate limiting is process-local/default-store.** No external store is configured in `backend/middlewares/rateLimiter.middleware.js:3`. Fix: use Redis-backed store for multi-instance deployments. Estimate: 0.5-1 day after Redis is available.
- **No Redis/Socket.IO adapter.** `userSocketMap` is in one process at `backend/socket/socket.manager.js:1`. Fix: add Socket.IO Redis adapter and cross-instance presence. Estimate: 1-2 days.
- **No graceful degradation if MongoDB is down after startup.** Initial connection failure exits at `backend/config/db.js:21`, but request-time DB failures bubble to the error handler. Fix: health checks, readiness endpoint, retry strategy, and user-friendly failures. Estimate: 1 day.
- **No graceful degradation if Cloudinary fails.** Message image upload failure rejects the whole send at `backend/controllers/message.controller.js:50`. Fix: allow text-only fallback when text exists, or queue media processing. Estimate: 0.5-1 day.
- **No background jobs.** Welcome email is inline in signup at `backend/controllers/auth.controller.js:77`; media upload is inline in send. Fix: queue email/media side effects. Estimate: 1-2 days.
- **No schema-level conversation model.** Chat partner lookup scans messages at `backend/controllers/message.controller.js:101`. Fix: add `Conversation` collection with last message, participants, unread counts. Estimate: 2-4 days.
- **No input validation library.** Auth uses manual checks at `backend/controllers/auth.controller.js:18` and regex at `backend/controllers/auth.controller.js:53`; messages use manual checks at `backend/controllers/message.controller.js:57`. Fix: add Zod/Joi schemas. Estimate: 0.5-1 day.
- **No observability.** No structured logging, metrics, tracing, or error tracking. Fix: add pino/winston, request IDs, health endpoint, metrics. Estimate: 1-2 days.
- **No Docker/nginx/deploy runtime in repo.** Fix: add Dockerfiles, compose for local MongoDB, and deployment docs. Estimate: 1 day.
- **Docs/code drift.** `docs/ROADMAP.md:9` says Socket.IO is not integrated and `MessageInput.jsx` is a placeholder, but current code has Socket.IO initialization at `backend/server.js:45` and a real message input at `frontend/src/components/MessageInput.jsx:42`. Fix: update roadmap. Estimate: 30 minutes.

## 8. Failure modes
- **Redis goes down:** [NOT IMPLEMENTED] Redis is not used, so current behavior is no direct effect. Ideal behavior if Redis is later introduced: fail closed for abusive traffic, degrade presence gracefully, and expose degraded health.
- **Postgres goes down:** [NOT IMPLEMENTED] Postgres is not used. Current database dependency is MongoDB.
- **MongoDB goes down before startup:** `connectToMongoDB()` catches the error and calls `process.exit(1)` at `backend/config/db.js:21`; the server process exits after logging.
- **MongoDB goes down during requests:** Mongoose operations such as `User.findById()` at `backend/middlewares/auth.middleware.js:21` or `Message.create()` at `backend/controllers/message.controller.js:68` throw. `asyncHandler` forwards errors through `next` at `backend/utils/asyncHandler.js:3`, and `errorHandler` returns JSON at `backend/middlewares/errorHandler.js:9`.
- **Streams consumer lags:** [NOT IMPLEMENTED] There is no Redis Streams/Kafka/RabbitMQ consumer.
- **Socket consumer/listener duplicates:** The frontend explicitly removes the old `"newMessage"` listener at `frontend/src/store/useChatStore.js:115`. Ideal behavior would also tie subscriptions to socket lifecycle and selected conversation with tests.
- **A Lua script throws:** [NOT IMPLEMENTED] No Lua scripts exist.
- **An Express handler throws:** Wrapped handlers use `asyncHandler()` in `backend/utils/asyncHandler.js:1`, so thrown/rejected errors reach `errorHandler`.
- **A Socket.IO auth failure occurs:** `socketAuthMiddleware` calls `next(new ApiError(...))` for missing cookies at `backend/middlewares/socket.auth.middleware.js:9`, missing token at `backend/middlewares/socket.auth.middleware.js:18`, invalid token at `backend/middlewares/socket.auth.middleware.js:24`, and missing user at `backend/middlewares/socket.auth.middleware.js:31`. The socket connection is rejected.
- **A Socket.IO emit fails or target user is offline:** `getUserSockets()` returns an empty array at `backend/socket/socket.manager.js:21`, so no emit is performed. The message is still persisted before emit at `backend/controllers/message.controller.js:68`.
- **Cloudinary upload fails:** The catch block in `sendMessage()` logs and throws `ApiError(500, "File upload failed")` at `backend/controllers/message.controller.js:50`; the message is not created.
- **Resend email fails:** Signup catches the error at `backend/controllers/auth.controller.js:83`, logs it, and still returns successful signup.
- **Clock skew between instances:** Current deployment is single-process in code, so inter-instance clock skew does not appear. Within one process, timestamps come from MongoDB/Mongoose and `new Date()` in disconnect handling at `backend/socket/socket.js:69`. Ideal multi-instance behavior would use database/server timestamps consistently.
- **Backend instance restarts:** `userSocketMap` is lost because it is in memory at `backend/socket/socket.manager.js:1`; connected sockets drop and users must reconnect. Persisted messages remain in MongoDB.
- **Frontend loses socket connection:** Socket.IO client is created with websocket transport at `frontend/src/store/useSocketStore.js:15`. No explicit reconnection UI exists. Ideal behavior would show connection state and retry/backoff status.

## 9. Code walkthrough cheat sheet
- `backend/server.js`: Express and Socket.IO entrypoint. Interview focus: `http.createServer(app)` at `backend/server.js:25`, middleware order at `backend/server.js:34`, and `initSocket(server)` at `backend/server.js:45`.
- `backend/controllers/auth.controller.js`: signup/login/logout/profile update orchestration. Interview focus: credential validation at `backend/controllers/auth.controller.js:18`, token issue at `backend/controllers/auth.controller.js:34`, and welcome email failure isolation at `backend/controllers/auth.controller.js:77`.
- `backend/middlewares/auth.middleware.js`: protected REST auth. Interview focus: cookie read at `backend/middlewares/auth.middleware.js:7`, JWT verification at `backend/middlewares/auth.middleware.js:16`, and attaching `req.user` at `backend/middlewares/auth.middleware.js:34`.
- `backend/controllers/message.controller.js`: message reads, sends, media upload, and socket fanout. Interview focus: conversation query at `backend/controllers/message.controller.js:27`, media upload at `backend/controllers/message.controller.js:49`, and sender/receiver emit loops at `backend/controllers/message.controller.js:83`.
- `backend/socket/socket.js`: Socket.IO lifecycle and presence. Interview focus: auth middleware at `backend/socket/socket.js:27`, multi-socket tracking at `backend/socket/socket.js:40`, and disconnect debounce at `backend/socket/socket.js:61`.
- `backend/socket/socket.manager.js`: in-memory presence map. Interview focus: `Map` of user IDs to `Set(socketIds)` at `backend/socket/socket.manager.js:1`, cleanup when the set is empty at `backend/socket/socket.manager.js:16`.
- `backend/models/user.model.js`: user schema and password hashing. Interview focus: email uniqueness at `backend/models/user.model.js:8`, pre-save bcrypt hook at `backend/models/user.model.js:41`, and compare method at `backend/models/user.model.js:46`.
- `backend/models/message.model.js`: message schema and conversation index. Interview focus: sender/receiver refs at `backend/models/message.model.js:4`, non-empty message validation at `backend/models/message.model.js:33`, and compound index at `backend/models/message.model.js:40`.
- `backend/middlewares/rateLimiter.middleware.js`: implemented rate limiting. Interview focus: global limiter window/max at `backend/middlewares/rateLimiter.middleware.js:3` and auth limiter `skipSuccessfulRequests` at `backend/middlewares/rateLimiter.middleware.js:15`.
- `frontend/src/store/useAuthStore.js`: auth state and socket connection side effect. Interview focus: `checkAuth()` at `frontend/src/store/useAuthStore.js:13`, socket connect after auth at `frontend/src/store/useAuthStore.js:22`, and logout socket cleanup at `frontend/src/store/useAuthStore.js:79`.
- `frontend/src/store/useChatStore.js`: chat REST calls and socket message subscription. Interview focus: `sendMessage()` at `frontend/src/store/useChatStore.js:69`, listener reset at `frontend/src/store/useChatStore.js:115`, and duplicate guard at `frontend/src/store/useChatStore.js:130`.
- `frontend/src/components/MessageInput.jsx`: message composer. Interview focus: file preview/object URL management at `frontend/src/components/MessageInput.jsx:30`, send-on-enter behavior at `frontend/src/components/MessageInput.jsx:58`, and file accept types at `frontend/src/components/MessageInput.jsx:5`.

## 10. Glossary
- **API Gateway:** A front-door service that routes, authenticates, rate-limits, or transforms API traffic before application services; [NOT IMPLEMENTED] as a separate service here.
- **Atomicity:** A guarantee that an operation happens completely or not at all.
- **Backpressure:** A mechanism that slows producers when consumers or downstream systems cannot keep up.
- **Bcrypt:** A password hashing algorithm designed to be intentionally slow and salted.
- **Cloudinary:** Managed media storage/transformation service used here for profile and message uploads.
- **Compound index:** A database index over multiple fields, such as `{ senderId, receiverId, createdAt }`.
- **CORS:** Browser security mechanism controlling which origins can access an API.
- **Critical section:** Code that accesses shared mutable state and must be protected from unsafe interleaving.
- **CSRF:** Cross-Site Request Forgery, where a site tricks a browser into sending authenticated requests.
- **DaisyUI:** Tailwind CSS component/theme plugin used by the frontend.
- **Express middleware:** Function in the request pipeline that can inspect, modify, end, or forward a request.
- **Fixed window rate limit:** Counts requests in a fixed time bucket and resets at bucket boundaries.
- **Horizontal scaling:** Adding more instances/servers to handle load.
- **httpOnly cookie:** Cookie inaccessible to browser JavaScript, reducing token theft from XSS.
- **Idempotency:** Property where repeating the same operation has the same effect as doing it once.
- **JWT:** JSON Web Token used here to encode the authenticated user ID.
- **Lua script:** Server-side Redis script used for atomic custom logic; [NOT IMPLEMENTED] here.
- **Mongoose:** MongoDB object modeling library for Node.js.
- **Multer:** Express middleware for handling multipart file uploads.
- **Prisma:** Type-safe ORM/schema toolkit, usually used with SQL databases; [NOT IMPLEMENTED] here.
- **Producer-consumer:** Pattern where one part emits work/events and another processes them.
- **Redis Pub/Sub:** Redis message broadcasting mechanism without durable persistence; [NOT IMPLEMENTED] here.
- **Redis Streams:** Redis append-only stream structure with consumer groups; [NOT IMPLEMENTED] here.
- **Resend:** Transactional email provider used here for welcome emails.
- **Socket.IO:** Realtime library used here for authenticated WebSocket messaging and presence.
- **Sliding window counter:** Rate-limit algorithm approximating rolling-window usage with counters.
- **Sliding window log:** Rate-limit algorithm that stores each request timestamp for precise rolling limits.
- **Sticky sessions:** Load-balancing mode that routes a user/session to the same backend instance.
- **Token bucket:** Rate-limit algorithm that refills tokens over time and spends one token per request.
- **Vertical scaling:** Increasing resources of one machine or process rather than adding more instances.
- **Zustand:** Lightweight frontend state-management library used for auth, chat, socket, and theme state.
