# Synk

Synk is a real-time one-to-one chat app built with React, Vite, Express, MongoDB, and Socket.IO.

New here? Follow the [step-by-step start guide](docs/START_HERE.md) to open the demo or run both apps. The [project guide](docs/PROJECT_GUIDE.md) covers architecture, environment variables, routes, and operations. The [source reference](docs/SOURCE_REFERENCE.md) documents the current files, functions, inputs, outputs, and dependencies.

## Quick start

1. Install dependencies with `npm install` in both `backend/` and `frontend/`.
2. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI` and `JWT_SECRET_KEY`. Cloudinary and Resend credentials are only needed for media uploads and welcome email.
3. Run `npm run dev` in `backend/` and `frontend/` in separate terminals.
4. Open <http://localhost:5173>.

Run the frontend checks with `npm run build`, `npm run lint`, and `npm test` from `frontend/`.

## Demo

[Open the hosted Synk demo](https://synk-frontend-five.vercel.app/).
