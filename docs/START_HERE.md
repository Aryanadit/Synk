# Start Synk: step-by-step

This guide covers the online demo and running both parts of Synk on your computer.

## 1. Try the online demo

Open **[Synk online demo](https://synk-frontend-five.vercel.app/)**.

The demo currently opens on the login page. To make a new account, click **Sign up** from that page. Do not open `/signup` by typing it directly: that currently returns a Vercel 404. A route fix has been added to this repository, but the hosted site needs a new deployment before direct `/signup` links work.

The online page is hosted separately from this local project. The hosted backend, account creation, and sending messages depend on the deployment’s API and database configuration. The local end-to-end checks are recorded in [the verification report](VERIFICATION_REPORT.md).

## 2. Install the prerequisites

You need:

- Node.js 18 or newer and npm
- A MongoDB database: local MongoDB or a MongoDB Atlas connection string
- Internet access for MongoDB Atlas and optional Cloudinary/Resend services

Check Node and npm in Terminal:

```sh
node --version
npm --version
```

If either command is not found, install Node.js first, then open a new terminal.

## 3. Open the project folder

In Terminal, go to the folder where you saved/cloned Synk. Example:

```sh
cd ~/Developer/projects/Synk
```

If your project is somewhere else, change that path to the actual `Synk` folder.

## 4. Configure the backend

In the first Terminal window:

```sh
cd backend
npm install
```

Create the local environment file only if it does not already exist:

```sh
cp .env.example .env
```

Open `backend/.env` in a text editor. Set these values:

```dotenv
PORT=5050
NODE_ENV=development
CLIENT_URL=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/synk
JWT_SECRET_KEY=put-a-long-random-secret-here
```

Use the MongoDB URI for your own database. If MongoDB is not running on your computer, replace the local example with your Atlas connection string. In Atlas, allow your current IP address in the project’s Network Access settings and make sure the database username/password are correct. Keep the URI and JWT secret private; do not paste them into chat or commit `.env`.

On macOS, you can generate a random JWT secret in Terminal with:

```sh
openssl rand -hex 32
```

Copy the printed value into `JWT_SECRET_KEY` in `backend/.env`.

The backend can start with just MongoDB and JWT configured. Add these only if you need those features:

- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` for profile and chat image uploads
- `RESEND_API_KEY`, `EMAIL_FROM`, `EMAIL_FROM_NAME` for signup welcome emails

## 5. Start the backend

Still inside `backend/`, run:

```sh
npm run dev
```

Leave this terminal open. A successful startup shows messages similar to:

```text
MongoDB connected successfully: ...
Server is running on port 5050
```

If you see `MONGODB_URI is not defined`, check that `backend/.env` exists and contains that setting. If the host shows `ENOTFOUND`, recheck the hostname in your MongoDB URI and your internet/DNS connection. If Atlas reports a server-selection timeout, check Atlas Network Access and database credentials. If port `5050` is already in use, stop the other process or change `PORT` and the Vite proxy target to the same new port.

## 6. Start the frontend

Open a **second** Terminal window or tab. From the project folder, run:

```sh
cd ~/Developer/projects/Synk/frontend
npm install
npm run dev
```

Leave this terminal open too. Vite prints a local URL, normally:

```text
http://localhost:5173/
```

Open [http://localhost:5173](http://localhost:5173) in your browser. Use `localhost` as written so it matches the backend’s `CLIENT_URL` setting. The frontend sends API requests through Vite to backend port `5050`; Socket.IO uses the same local proxy.

## 7. Create an account and try a chat

1. On the login page, choose **Sign up**.
2. Enter your name, email, and a password at least six characters long.
3. Submit the form. After account creation you should land in the chat screen.
4. Choose **Contacts** in the left sidebar.
5. Select a contact to open a conversation.
6. Type a message and press **Enter** to send it. Use **Shift+Enter** for a new line.
7. Use the attachment button to choose an image if Cloudinary is configured.
8. Open the same account in another browser/profile or use another account to verify two-user chat and presence.

Signup can still create the account if welcome email delivery fails. Image upload requires Cloudinary settings. Real-time chat and online status require both backend and frontend servers to stay running.

## 8. Stop the apps

In each Terminal window, press **Control+C**. Stop the frontend and backend separately.

## 9. Run project checks

From a third Terminal in `frontend/`:

```sh
npm test
npm run lint
npm run build
```

The integration check uses the configured MongoDB and creates persistent dummy users and messages. Run it only when you want those extra records:

```sh
cd ../backend
npm run verify:integration
```

Every run creates new dummy records and does not delete earlier fixtures. The latest recorded checks and the remaining hosted/email work are in [VERIFICATION_REPORT.md](VERIFICATION_REPORT.md).

## More project docs

- [Project guide](PROJECT_GUIDE.md): architecture, APIs, integrations, and operations
- [Source reference](SOURCE_REFERENCE.md): file and function responsibilities
- [Verification report](VERIFICATION_REPORT.md): checks run and their results
- [Original project README](README.md): feature summary and screenshots
