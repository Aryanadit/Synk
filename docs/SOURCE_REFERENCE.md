# Source and file reference

This is a navigation aid for the current repository. Function descriptions reflect the checked-in implementation. UI components return React elements; event callbacks and Zustand actions generally return no meaningful value unless noted. Files under `node_modules/`, build output, and lockfiles are generated/dependency data rather than application logic.

## Backend

### Startup, configuration, and routes

| File | Purpose, inputs, and outputs |
| --- | --- |
| `backend/server.js` | Loads environment, configures CORS, rate limiter, JSON and cookie parsing, mounts APIs and error handling, initializes Socket.IO, connects MongoDB, then listens on `PORT` (default 5050). |
| `backend/config/env.js` | Calls `dotenv.config()`; loads `backend/.env` into `process.env`; no return. |
| `backend/config/db.js` | `connectToMongoDB()` reads `MONGODB_URI`, connects Mongoose, logs success; on failure logs and exits process. |
| `backend/config/cloudinary.js` | Configures Cloudinary from three environment variables; exports the SDK client used by media service. |
| `backend/config/resend.js` | Exports a Resend client and sender `{ email, name }` from environment variables. |
| `backend/constants/socket.events.js` | Exports canonical socket event strings including `newMessage`, `onlineUsers`, `typing`, `stopTyping`, and `profileUpdated`. |
| `backend/routes/auth.routes.js` | Maps signup/login/logout/profile update/check to auth controller; applies auth limiter to login/signup, protect middleware to profile/check, and Multer to profile image. |
| `backend/routes/message.routes.js` | Maps contacts/partners/conversation/send to message controller; mounted behind auth middleware; parses optional `file` upload on send. |
| `backend/routes/user.routers.js` | Protects `GET /` and calls `getUsersForSidebar`. |

### Controllers and persistence

| File | Function | Inputs / dependencies | Result |
| --- | --- | --- | --- |
| `backend/controllers/auth.controller.js` | `login(req,res)` | `email`, `password`; User model | 200 user payload and JWT cookie; 400 on missing/invalid credentials. |
|  | `signup(req,res)` | `fullName`, `email`, `password`; User, email service | Validates required fields/email/duplicate, saves user, cookie, attempts email; 201 safe user. |
|  | `logout(req,res)` | Response cookie API | Clears `jwt`; 200 response. |
|  | `updateProfile(req,res)` | Authenticated `req.user`, optional in-memory `req.file.buffer`; media service and Socket.IO | Uploads new avatar, deletes old Cloudinary asset, saves and returns user without password; broadcasts `profileUpdated` with user ID and picture metadata. |
| `backend/controllers/message.controller.js` | `getAllContacts(req,res)` | Authenticated user ID; User | 200 users excluding current user and password. |
|  | `getMessagesByUserId(req,res)` | URL `id`, authenticated user ID; Message | 200 two-way conversation sorted oldest first. |
|  | `sendMessage(req,res)` | URL receiver `id`, body text, optional uploaded `file`, authenticated sender; User/Message/Socket.IO/Cloudinary | Rejects empty content or unknown receiver; persists message, emits `newMessage` to both users, returns 201 message. |
|  | `getChatPartners(req,res)` | Authenticated user ID; Message/User | Derives distinct other participant IDs from messages; returns matching safe users. |
| `backend/controllers/user.controller.js` | `getUsersForSidebar(req,res)` | Authenticated `req.user._id`; User | Returns all other users as lean objects without passwords; 401 if no user ID. |
| `backend/models/user.model.js` | User schema and model methods | email, fullName, password and optional profile/presence fields | Mongoose timestamps, lowercase/trim email, bcrypt hash on modified password save; `comparePassword(password)` resolves boolean. |
| `backend/models/message.model.js` | Message schema and model | senderId, receiverId, text, optional image | Mongoose timestamps and compound index; validation rejects message with neither nonblank text nor image. |

### Middleware, services, sockets, utilities

| File | Exports and behavior |
| --- | --- |
| `backend/middlewares/auth.middleware.js` | Default `protectRoute`: reads `req.cookies.jwt`, verifies JWT, loads safe User, sets `req.user`, then calls `next`; responds via ApiError on missing/invalid token/user. |
| `backend/middlewares/socket.auth.middleware.js` | `socketAuthMiddleware(socket,next)`: parses handshake cookie, verifies token, loads safe user to `socket.user`; passes auth errors to Socket.IO. |
| `backend/middlewares/errorHandler.js` | `errorHandler(err,req,res,next)`: logs 5xx and returns status plus JSON error message; Multer validation errors map to HTTP 400. |
| `backend/middlewares/multer.middleware.js` | Exports `upload`: memory storage, JPEG/PNG/WebP/MP4/MKV allowlist, max 50 MB; unsupported types carry HTTP 400. |
| `backend/middlewares/rateLimiter.middleware.js` | Exports `globalLimiter` (100 requests/15 minutes) and `authLimiter` (5 unsuccessful auth requests/15 minutes). |
| `backend/services/media.service.js` | `uploadMedia(buffer,folder)`: streams buffer to Cloudinary `synk/<folder>`, resolves `{url,public_id}` or null for absent buffer. `deleteMedia(public_id)`: deletes Cloudinary asset; no-op without ID. |
| `backend/services/email.service.js` | Internal `sendEmail({to,subject,html})` calls Resend and returns provider data or throws. `sendWelcomeEmail({to,name,clientURL})` builds template, sends, returns provider data. |
| `backend/socket/socket.js` | `initSocket(server)` creates authenticated Socket.IO server, tracks connections/presence and debounced disconnects, registers feature events; returns `io`. `getIO()` returns singleton or throws before init. |
| `backend/socket/socket.manager.js` | `addUserSocket(userId,socketId)` inserts into per-user Set; `removeUserSocket` deletes and cleans empty set; `getUserSockets` returns array; `getOnlineUsers` returns user ID array. State is process-local. |
| `backend/socket/socket.events.js` | `registerSocketEvents(io,socket)` registers typing and stop-typing handlers and relays them to the other participant. |
| `backend/utils/ApiError.js` | `ApiError(statusCode,message)` extends Error with HTTP status and `success=false`. |
| `backend/utils/ApiResponse.js` | `ApiResponse(statusCode,message,data)` provides standard success response fields. |
| `backend/utils/asyncHandler.js` | `asyncHandler(fn)` wraps async Express handlers and forwards rejected promises to `next`. |
| `backend/utils/generateToken.js` | `generateToken(userId,res)` signs JWT using configured secret/expiry, sets httpOnly `jwt` cookie, and returns the token. |
| `backend/utils/emailTemplates.js` | `createWelcomeEmailTemplate(name,clientURL)` returns welcome email HTML string. |
| `backend/utils/index.js` | Barrel exports ApiError, ApiResponse, asyncHandler, generateToken, and welcome template helper. |

### Backend configuration and metadata files

- `backend/package.json`: module type, dev/start scripts, Express/Mongoose/auth/realtime/integration dependencies.
- `backend/package-lock.json`: npm dependency resolution lockfile.
- `backend/.env.example`: local environment variable names and safe placeholders; copy to ignored `.env` and replace secret values.

## Frontend

### App, pages, stores, and helpers

| File | Purpose, inputs, and behavior |
| --- | --- |
| `frontend/src/main.jsx` | Browser entry: imports global CSS, creates React root, wraps `App` in `BrowserRouter`. |
| `frontend/src/App.jsx` | Runs auth check at mount; displays loader until done; routes `/` to protected chat and `/login`, `/signup` to public-only pages; mounts toast notifications. |
| `frontend/src/pages/ChatPage.jsx` | Composes app header/sidebar/chat view; subscribes to Socket.IO message updates for selected conversation and unsubscribes on selection change/unmount. |
| `frontend/src/pages/LoginPage.jsx` | Login form and page layout; submits credentials through auth store and navigates after success. |
| `frontend/src/pages/SignUpPage.jsx` | Signup form and page layout; submits account fields through auth store and navigates after success. |
| `frontend/src/store/useAuthStore.js` | Zustand auth state/actions: `checkAuth`, `signup`, `login`, `logout`, `updateProfilePic`; calls auth APIs, updates current user, connects/disconnects socket, surfaces toast feedback. |
| `frontend/src/store/useChatStore.js` | Zustand contacts/chats/selection/messages/loading state; fetch actions call `/messages/*`; `sendMessage({text,imageFile})` validates and posts multipart content; subscribe/unsubscribe attach `newMessage` listener, filter active conversation, deduplicate by ID, sort by date. |
| `frontend/src/store/useSocketStore.js` | Zustand socket/online/typing/profile-picture state; `connectSocket(user)` connects using cookie credentials and receives online IDs, typing/stop-typing, and profile updates; `disconnectSocket()` closes and clears state. |
| `frontend/src/store/useThemeStore.js` | Zustand theme state; `setTheme` validates light/dark, applies it and persists; `toggleTheme` switches. |
| `frontend/src/lib/axios.js` | Exports Axios instance with `VITE_API_URL` or `/api` default and cookie credentials enabled. |
| `frontend/src/lib/formatLastSeen.js` | `formatLastSeen(lastSeen)` returns human-readable recent seconds/minutes/hours/days/date; missing/invalid values become `last seen recently`. |
| `frontend/src/lib/theme.js` | `getInitialTheme()` reads stored light/dark, defaults dark; `applyTheme(theme)` sets root `data-theme` and persists to localStorage, tolerating storage errors. Exports storage key. |

### UI components

| File | Responsibility and inputs |
| --- | --- |
| `frontend/src/components/ActiveTabSwitch.jsx` | Switches sidebar between chats and contacts via chat store. |
| `frontend/src/components/AppContainer.jsx` | Shared constrained/background layout; renders `children`. |
| `frontend/src/components/AppHeader.jsx` | Top app branding/header, theme controls, logout action. |
| `frontend/src/components/ChatContainer.jsx` | Loads selected conversation messages, renders header/history/input and empty/loading states. |
| `frontend/src/components/ChatHeader.jsx` | Selected contact identity/presence, last-seen and typing display, Escape/back-to-list behavior. |
| `frontend/src/components/ChatList.jsx` | Loads and renders existing chat partners with online indicators and selection; uses live profile updates when received. |
| `frontend/src/components/ContactList.jsx` | Loads and renders available contacts with online indicators and selection; uses live profile updates when received. |
| `frontend/src/components/MessageInput.jsx` | Text/image composer; validates and submits through chat store, emits typing and debounced stop-typing events, handles attachment previews. |
| `frontend/src/components/MessagesLoadingSkeleton.jsx` | Placeholder bubbles while message history loads. |
| `frontend/src/components/NoChatHistoryPlaceholder.jsx` | Empty conversation history state; accepts contact `name`. |
| `frontend/src/components/NoChatsFound.jsx` | Empty chats/contacts state and guidance UI. |
| `frontend/src/components/NoConversationPlaceholder.jsx` | Prompt shown when no conversation is selected. |
| `frontend/src/components/PageLoader.jsx` | Full-page authentication/loading indicator. |
| `frontend/src/components/ProfileHeader.jsx` | Current user summary and profile image update control; reflects profile updates received by the active socket. |
| `frontend/src/components/ProtectedRoute.jsx` | Renders children only for authenticated user; otherwise redirects to login. |
| `frontend/src/components/PublicRoute.jsx` | Renders children only when logged out; otherwise redirects into chat. |
| `frontend/src/components/ThemeToggle.jsx` | UI control that toggles current theme store value. |
| `frontend/src/components/UsersLoadingSkeleton.jsx` | Placeholder rows for contact/chat lists while loading. |

### Styles, public assets, config, and tests

- `frontend/src/index.css`: Tailwind/DaisyUI imports, theme variables, global page and scrollbar styling.
- `frontend/index.html`: Vite HTML shell and document metadata/root mount point.
- `frontend/vite.config.js`: React and Tailwind Vite plugins; `/api` and `/socket.io` proxies to localhost:5050, with websocket forwarding enabled for Socket.IO.
- `frontend/vercel.json`: rewrites client-side SPA routes to `index.html` for hosted deep links; this needs deployment to take effect on Vercel.
- `frontend/eslint.config.js`: flat ESLint setup for browser JS/JSX and React hooks/refresh rules.
- `frontend/package.json` and `frontend/package-lock.json`: frontend dependencies and dev/build/preview/lint/test scripts plus lockfile.
- `frontend/.env.example`: notes for optional separately hosted API URL; local proxy works without it.
- `frontend/tests/formatLastSeen.test.js`: Node tests for absent/invalid and relative-time formatting.
- `frontend/public/avatar.png`, `frontend/public/assets/*`, `frontend/public/sounds/*`: static avatar/logo/react mark and UI sound assets referenced by components.

## Documentation and project files

- `README.md`: repository entry point and quick start.
- `docs/PROJECT_GUIDE.md`: setup, architecture, API, operations, demo, and maintenance workflow.
- `docs/SOURCE_REFERENCE.md`: this file inventory and function guide.
- `docs/README.md`: original detailed project README and screenshots overview.
- `docs/PROJECT_DOSSIER.md`: deeper architecture/design discussion; update references when source lines move.
- `docs/frontend_README.md`: frontend notes.
- `docs/ROADMAP.md`: planned work.
- `docs/INTERVIEW_PREP_DOCS.md`: interview preparation notes.
- `docs/design_guidelines.txt`: design direction.
- `docs/images/*`: project screenshots used by docs.
- `.gitignore`: ignores secrets, dependency folders, build output, logs, and local tooling files.

## Change tracking checklist

After adding or changing source files, first inspect `git status --short` and `rg --files`. Update the relevant row above with what the file needs, what it calls, and what it returns/emits. Update `PROJECT_GUIDE.md` if users need different setup, routes, commands, or service credentials. Remove entries for deleted files and note moves so this index never describes stale paths as current.
