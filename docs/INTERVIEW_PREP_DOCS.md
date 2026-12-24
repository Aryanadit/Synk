# Synk Interview Prep Docs

This document explains **what Synk uses, why each choice was made, and how the system works end-to-end** so you can confidently answer interview questions.

---

## 1) Project Overview

**Synk** is a full-stack real-time chat app with:

- Email/password authentication
- JWT-based session cookies
- One-to-one messaging (text + image)
- Real-time delivery with Socket.IO
- Online/offline presence + last seen
- Cloudinary media upload support
- Welcome email support via Resend

Core goal: build a calm, minimal chat experience with modern full-stack patterns.

---

## 2) High-Level Architecture

- **Frontend**: React (Vite) SPA
- **Backend**: Node.js + Express REST API
- **Database**: MongoDB via Mongoose
- **Realtime layer**: Socket.IO (server + client)
- **Media storage**: Cloudinary
- **Email**: Resend

Flow:
1. User authenticates via REST (`/api/auth/*`)
2. Backend sets `jwt` httpOnly cookie
3. Frontend opens Socket.IO connection using same auth cookie
4. Messages are sent via REST, then emitted via Socket.IO to sender + receiver
5. Presence updates broadcast online users list

---

## 3) Tech Stack Choices (What + Why)

## Frontend

### React + Vite
- **Used for**: UI rendering, client-side routing, app composition
- **Why**:
  - Fast developer experience (Vite HMR)
  - Huge ecosystem and interview-relevant
  - Simple SPA setup for a chat product

### Zustand
- **Used for**: global state (`auth`, `chat`, `socket`, theme)
- **Why**:
  - Minimal boilerplate compared to Redux
  - Easy to split domain stores
  - Good for mid-sized apps where state complexity is moderate

### TailwindCSS + DaisyUI
- **Used for**: styling system and consistent UI primitives
- **Why**:
  - Utility-first speed
  - Easy to maintain visual consistency
  - Fast iteration for product/UI experiments

### Socket.IO client
- **Used for**: receiving live events (`newMessage`, `onlineUsers`)
- **Why**:
  - Handles reconnection and transport fallbacks
  - Easy event API
  - Commonly used and interview-recognized

## Backend

### Node.js + Express
- **Used for**: API and middleware pipeline
- **Why**:
  - Non-blocking I/O (good for chat workloads)
  - Mature middleware ecosystem
  - Fast to build and iterate

### MongoDB + Mongoose
- **Used for**: users/messages persistence
- **Why**:
  - Flexible schema evolution while product evolves
  - Easy modeling for nested fields (`profilePic`, `image`)
  - Rapid prototyping speed

### Socket.IO server
- **Used for**: connection lifecycle, presence, message fanout
- **Why**:
  - Seamless with Express/Node
  - Authentication middleware support
  - Good developer ergonomics for event-driven systems

### Cloudinary
- **Used for**: image/media storage and hosted URLs
- **Why**:
  - Avoid storing binaries on app server
  - CDN-ready media delivery
  - Production-grade upload management

### Resend
- **Used for**: transactional welcome emails
- **Why**:
  - Clean API and fast integration
  - Better deliverability tooling than DIY SMTP

---

## 4) Folder/Layer Responsibilities

- `backend/controllers`: request handlers, orchestration logic
- `backend/models`: Mongoose schemas and model-level rules
- `backend/routes`: endpoint mapping
- `backend/middlewares`: auth, rate limit, errors, upload handling
- `backend/socket`: realtime lifecycle and event registration
- `backend/services`: integrations (media/email)
- `frontend/store`: app state + async actions
- `frontend/components`: UI pieces
- `frontend/lib`: shared client utilities (`axios`, theme, lastSeen formatter)

This layered separation helps with maintainability and interview discussion around SRP (single-responsibility principle).

---

## 5) Authentication Design

Current design:
- User logs in/signs up through REST
- Backend issues JWT and stores it in cookie:
  - `httpOnly` (not readable by JS)
  - `secure: true`
  - `sameSite: "none"`
- Protected routes verify JWT from cookie
- Socket auth middleware also verifies same cookie token

Why this matters:
- **httpOnly cookie** reduces XSS token theft risk
- Shared auth between REST and sockets keeps identity consistent

Trade-off:
- `secure: true` + `sameSite: none` require HTTPS, so local dev needs environment-aware cookie strategy or HTTPS locally.

---

## 6) Realtime Messaging Design

Message send path:
1. Frontend `sendMessage` calls `POST /api/messages/send/:id`
2. Backend validates text/file and persists message in MongoDB
3. Backend gets receiver and sender socket IDs
4. Emits `newMessage` to all active sockets for both users
5. Frontend store listens and updates messages in state

Why REST + Socket hybrid?
- REST gives durable write semantics and clean validation
- Socket gives immediate UI updates after persistence
- Easier to reason about than pure socket mutation flows

---

## 7) Presence System (Online + Last Seen)

Implemented behavior:
- On socket connect:
  - Track socket in in-memory map
  - Mark user `isOnline=true`, `lastSeen=null`
  - Broadcast `onlineUsers`
- On socket disconnect:
  - Remove socket from map
  - Debounce 3s to avoid flicker on quick reconnect
  - If no sockets remain: set `isOnline=false`, `lastSeen=now`
  - Broadcast `onlineUsers`

Frontend:
- `onlineUsers` array lives in `useSocketStore`
- UI computes per-user status:
  - Online → `Online • active now`
  - Offline → `Offline • last seen ...`

Why this pattern?
- Supports multi-tab users (multiple sockets per user)
- Debounce improves UX under network jitter
- Persisted `lastSeen` gives meaningful offline context

---

## 8) Data Modeling Notes

### User model
- Identity: `email`, `fullName`, `password`
- Profile media: `profilePic { url, public_id }`
- Presence: `isOnline`, `lastSeen`
- Password hashing in pre-save hook (`bcrypt`)

### Message model
- `senderId`, `receiverId`
- optional `text`
- optional `image { url, public_id }`
- pre-validation enforces at least text or image
- conversation query index on `(senderId, receiverId, createdAt)`

Why this is interview-worthy:
- Demonstrates schema constraints + validation strategy
- Shows practical balance between relational references and flexible doc structure

---

## 9) Security Measures Implemented

- JWT auth middleware on protected API routes
- Socket auth middleware for realtime channel
- Rate limiting:
  - global limiter
  - stricter auth limiter for brute-force control
- Password hashing with bcrypt
- Cookie-based token instead of localStorage token
- CORS configured for allowed client origin + credentials

Security improvements you can mention in interviews:
- Add CSRF protection (cookie-auth apps should consider this)
- Add stronger input validation (e.g., Zod/Joi at route boundaries)
- Add audit logs and suspicious login detection

---

## 10) Performance + Scalability Discussion

Current strengths:
- In-memory socket map is O(1)-style access for presence
- Message fanout to only relevant user sockets
- Cloudinary offloads media bandwidth/storage

Current bottlenecks in horizontal scaling:
- In-memory socket map is **single-instance only**
- With multiple backend instances, presence/message fanout needs shared adapter

Production scaling path:
1. Add Redis
2. Use Socket.IO Redis adapter
3. Move presence map to shared state (or derive from adapter/Redis)
4. Add background workers for heavier email/media workflows

---

## 11) Why These Choices Over Alternatives

### Zustand vs Redux Toolkit
- Chosen for speed and lower complexity.
- Redux Toolkit is stronger when you need strict large-team patterns, devtools-heavy workflows, and very complex event history.

### MongoDB vs Postgres
- Chosen for quick schema iteration and straightforward document modeling.
- Postgres may be preferable for strict relational constraints, complex joins, and analytics-heavy workloads.

### Socket.IO vs raw WebSocket
- Chosen for reconnection, rooms/events, middleware, and fast implementation.
- Raw WebSocket gives lower-level control but more boilerplate.

### Cookie JWT vs localStorage JWT
- Cookie JWT chosen for better XSS resistance (httpOnly).
- localStorage is easier in some SPA flows but riskier for token theft.

---

## 12) Interview Questions You Can Expect

### Q1: Why did you use Socket.IO when REST already exists?
**Answer idea:** REST is used for persistent write operations and validation. Socket.IO is used to push realtime updates after persistence. This split keeps reliability and user experience both strong.

### Q2: How do you handle users with multiple tabs/devices?
**Answer idea:** Presence map stores multiple socket IDs per user. User is considered offline only when all sockets are gone.

### Q3: How do you avoid flickering online/offline on network blips?
**Answer idea:** Debounced disconnect handling (3s delay) before marking offline.

### Q4: How is auth shared between API and realtime?
**Answer idea:** Both API middleware and socket middleware validate the same JWT cookie.

### Q5: What would you change for production scale?
**Answer idea:** Redis adapter for Socket.IO, centralized presence, stronger validation, tests, and observability.

### Q6: Why use Cloudinary?
**Answer idea:** Keep app servers stateless, avoid binary storage complexity, and rely on managed media/CDN delivery.

---

## 13) Known Limitations (Be Honest in Interviews)

- No comprehensive automated tests yet
- Cookie config can be strict for local HTTP unless environment-aware handling is added
- Presence map is in-memory (single-node limitation)
- Chat list currently does not include rich “last message + unread count” backend aggregation

Being transparent about known limitations usually helps in interviews.

---

## 14) Suggested “Next Improvements” Roadmap

1. Add `.env.example` files
2. Add route-level validation library (Zod/Joi)
3. Add unit + integration tests (Jest/Vitest + Supertest)
4. Add Redis adapter for multi-instance realtime
5. Add observability (structured logs + error tracking)
6. Add CI pipeline (lint + tests)
7. Add unread count + last message summary API

---

## 15) One-Minute Project Pitch (Interview Ready)

“Synk is a full-stack realtime chat app I built with React, Express, MongoDB, and Socket.IO. I designed it with cookie-based JWT auth, protected REST routes, and authenticated socket connections. Messages are persisted via REST and then broadcast in realtime through Socket.IO. I implemented presence tracking with online/offline state and last seen timestamps, including debounce logic to avoid flicker on reconnect. Media uploads are offloaded to Cloudinary, and transactional emails are sent through Resend. The architecture is layered into controllers, services, middlewares, and stores, and I’ve identified clear paths for scaling using Redis and better observability.”

---

## 16) Quick Revision Checklist Before Interview

- Can you draw the request flow for login, message send, and socket connect?
- Can you explain why cookie JWT + httpOnly is safer?
- Can you explain the presence lifecycle and debounce?
- Can you discuss single-instance vs multi-instance socket design?
- Can you name 3 production hardening steps for this app?

If yes, you are interview-ready on this project.

