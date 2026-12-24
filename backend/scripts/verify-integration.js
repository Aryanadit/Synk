import "../config/env.js";
import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import User from "../models/user.model.js";
import Message from "../models/message.model.js";

const frontendRequire = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { io } = frontendRequire("socket.io-client");
const apiBase = process.env.SYNK_API_URL || "http://localhost:5050/api";
const serverOrigin = new URL(apiBase).origin;
const password = `Synk-QA-${randomUUID()}-only-for-this-run`;
const runId = `${Date.now()}-${randomUUID().slice(0, 8)}`;
const accounts = [
  { fullName: `Synk QA Alice ${runId}`, email: `synk.qa.alice.${runId}@example.invalid` },
  { fullName: `Synk QA Bob ${runId}`, email: `synk.qa.bob.${runId}@example.invalid` },
];
const sockets = [];

const check = (name, condition, detail = "") => {
  if (!condition) throw new Error(`${name} failed${detail ? `: ${detail}` : ""}`);
  console.log(`PASS ${name}${detail ? ` — ${detail}` : ""}`);
};

const request = async (path, { method = "GET", cookie, body } = {}) => {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  if (body && !(body instanceof FormData)) headers["Content-Type"] = "application/json";
  const response = await fetch(`${apiBase}${path}`, {
    method,
    headers,
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  let payload;
  try { payload = await response.json(); } catch { payload = null; }
  return { response, payload };
};

const cookieFrom = (response) => {
  const values = response.headers.getSetCookie?.() || [response.headers.get("set-cookie") || ""];
  const match = values.join(",").match(/(?:^|,\s*)jwt=([^;]+)/);
  if (!match) throw new Error("Login response did not set the jwt cookie");
  return `jwt=${match[1]}`;
};

const connectSocket = (cookie) => new Promise((resolve, reject) => {
  const socket = io(serverOrigin, {
    transports: ["websocket"],
    extraHeaders: { Cookie: cookie },
    reconnection: false,
    timeout: 5000,
  });
  sockets.push(socket);
  socket.on("onlineUsers", (users) => { socket.latestOnlineUsers = users; });
  socket.once("connect", () => resolve(socket));
  socket.once("connect_error", (error) => reject(error));
  setTimeout(() => reject(new Error("Socket connection timed out")), 6000).unref();
});

const nextEvent = (socket, eventName) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    socket.off(eventName, handler);
    reject(new Error(`Timed out waiting for ${eventName} socket event`));
  }, 6000);
  const handler = (payload) => {
    clearTimeout(timer);
    resolve(payload);
  };
  socket.once(eventName, handler);
});

const nextMessage = (socket) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => {
    socket.off("newMessage", handler);
    reject(new Error("Timed out waiting for newMessage socket event"));
  }, 6000);
  const handler = (message) => {
    clearTimeout(timer);
    resolve(message);
  };
  socket.once("newMessage", handler);
});

let createdUserIds = [];
let createdMessageId;
let createdImageMessageId;
let exitCode = 0;

try {
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
  check("MongoDB connection", mongoose.connection.readyState === 1);

  const createdUsers = await User.create(accounts.map((account) => ({ ...account, password })));
  createdUserIds = createdUsers.map((user) => user._id);
  check("Create two dummy users", createdUsers.length === 2, accounts.map((user) => user.email).join(", "));

  const loginResults = await Promise.all(accounts.map((account) =>
    request("/auth/login", { method: "POST", body: { email: account.email, password } }),
  ));
  check("Login as both dummy users", loginResults.every(({ response, payload }) => response.status === 200 && payload?.data?._id));
  const cookies = loginResults.map(({ response }) => cookieFrom(response));

  const [unauthenticated, badLogin, invalidEmailSignup, shortPasswordSignup, duplicateSignup] = await Promise.all([
    request("/messages/contacts"),
    request("/auth/login", { method: "POST", body: { email: accounts[0].email, password: "not-the-test-password" } }),
    request("/auth/signup", { method: "POST", body: { fullName: "Bad Email", email: "not-an-email", password } }),
    request("/auth/signup", { method: "POST", body: { fullName: "Short Password", email: `synk.qa.short.${runId}@example.invalid`, password: "short" } }),
    request("/auth/signup", { method: "POST", body: { fullName: "Duplicate", email: accounts[0].email, password } }),
  ]);
  check("Negative auth validation", unauthenticated.response.status === 401 && badLogin.response.status === 400 && invalidEmailSignup.response.status === 400 && shortPasswordSignup.response.status === 400 && duplicateSignup.response.status === 400);

  const authChecks = await Promise.all(cookies.map((cookie) => request("/auth/check", { cookie })));
  check("Authenticated account check", authChecks.every(({ response, payload }, index) => response.status === 200 && payload?.data?._id === String(createdUserIds[index])));

  const pixel = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/fWQAAAAASUVORK5CYII=", "base64");
  const emptyMessage = await request(`/messages/send/${createdUserIds[1]}`, { method: "POST", cookie: cookies[0], body: { text: "   " } });
  const unsupportedForm = new FormData();
  unsupportedForm.set("file", new Blob(["not an image"], { type: "text/plain" }), "not-an-image.txt");
  const unsupportedUpload = await request(`/messages/send/${createdUserIds[1]}`, { method: "POST", cookie: cookies[0], body: unsupportedForm });
  check("Negative message/upload validation", emptyMessage.response.status === 400 && unsupportedUpload.response.status === 400);

  const [aliceSocket, bobSocket] = await Promise.all(cookies.map(connectSocket));
  check("Socket authentication for both users", aliceSocket.connected && bobSocket.connected);
  await new Promise((resolve) => setTimeout(resolve, 150));
  check("Online presence broadcast", [aliceSocket, bobSocket].every((socket) => socket.latestOnlineUsers?.includes(String(createdUserIds[0])) && socket.latestOnlineUsers?.includes(String(createdUserIds[1]))));

  const typingEvent = nextEvent(bobSocket, "typing");
  aliceSocket.emit("typing", { to: String(createdUserIds[1]) });
  const typingPayload = await typingEvent;
  check("Typing event relayed to recipient", String(typingPayload.from) === String(createdUserIds[0]));
  const stopTypingEvent = nextEvent(bobSocket, "stopTyping");
  aliceSocket.emit("stopTyping", { to: String(createdUserIds[1]) });
  const stopTypingPayload = await stopTypingEvent;
  check("Stop-typing event relayed to recipient", String(stopTypingPayload.from) === String(createdUserIds[0]));

  const profileEvents = [nextEvent(aliceSocket, "profileUpdated"), nextEvent(bobSocket, "profileUpdated")];
  const profileForm = new FormData();
  profileForm.set("profilePic", new Blob([pixel], { type: "image/png" }), "synk-qa-pixel.png");
  const profileResult = await request("/auth/update-profile", { method: "PATCH", cookie: cookies[0], body: profileForm });
  check("Profile image upload through API", profileResult.response.status === 200 && Boolean(profileResult.payload?.data?.profilePic?.url && profileResult.payload?.data?.profilePic?.public_id), `HTTP ${profileResult.response.status}${profileResult.payload?.message ? `: ${profileResult.payload.message}` : ""}`);
  const profileUpdates = await Promise.all(profileEvents);
  check("Profile update broadcast to both active sessions", profileUpdates.every((update) => String(update.userId) === String(createdUserIds[0]) && update.profilePic?.url === profileResult.payload.data.profilePic.url));

  const text = `Synk integration check ${runId}`;
  const aliceEvent = nextMessage(aliceSocket);
  const bobEvent = nextMessage(bobSocket);
  const sendResult = await request(`/messages/send/${createdUserIds[1]}`, {
    method: "POST",
    cookie: cookies[0],
    body: { text },
  });
  check("Send and persist chat message", sendResult.response.status === 201 && sendResult.payload?.data?.text === text);
  createdMessageId = sendResult.payload?.data?._id;

  const [aliceLive, bobLive] = await Promise.all([aliceEvent, bobEvent]);
  check("Live message delivered to sender and recipient", aliceLive._id === createdMessageId && bobLive._id === createdMessageId);

  const imageForm = new FormData();
  imageForm.set("file", new Blob([pixel], { type: "image/png" }), "synk-qa-message.png");
  const aliceImageEvent = nextMessage(aliceSocket);
  const bobImageEvent = nextMessage(bobSocket);
  const imageSend = await request(`/messages/send/${createdUserIds[1]}`, { method: "POST", cookie: cookies[0], body: imageForm });
  check("Message image upload through API", imageSend.response.status === 201 && Boolean(imageSend.payload?.data?.image?.url && imageSend.payload?.data?.image?.public_id));
  createdImageMessageId = imageSend.payload.data._id;
  const [aliceImageLive, bobImageLive] = await Promise.all([aliceImageEvent, bobImageEvent]);
  check("Live image message delivered to both users", aliceImageLive._id === createdImageMessageId && bobImageLive._id === createdImageMessageId);

  const [aliceHistory, bobHistory] = await Promise.all([
    request(`/messages/user/${createdUserIds[1]}`, { cookie: cookies[0] }),
    request(`/messages/user/${createdUserIds[0]}`, { cookie: cookies[1] }),
  ]);
  check("Text and image history visible to both users", [aliceHistory, bobHistory].every(({ response, payload }) => response.status === 200 && payload?.data?.some((message) => message._id === createdMessageId) && payload?.data?.some((message) => message._id === createdImageMessageId)));

  const [aliceContacts, bobPartners] = await Promise.all([
    request("/messages/contacts", { cookie: cookies[0] }),
    request("/messages/partners", { cookie: cookies[1] }),
  ]);
  check("Contacts and chat partners endpoints", aliceContacts.response.status === 200 && aliceContacts.payload?.data?.some((user) => String(user._id) === String(createdUserIds[1])) && bobPartners.response.status === 200 && bobPartners.payload?.data?.some((user) => String(user._id) === String(createdUserIds[0])));

  const logout = await request("/auth/logout", { method: "POST", cookie: cookies[0] });
  check("Logout endpoint", logout.response.status === 200);
  const loggedOutCheck = await request("/auth/check");
  check("Logged-out auth is rejected", loggedOutCheck.response.status === 401);

  console.log(JSON.stringify({
    result: "passed",
    retainedDummyUsers: accounts.map((account) => account.email),
    retainedMessageId: createdMessageId,
    retainedImageMessageId: createdImageMessageId,
    note: "Dummy users and their test message are intentionally retained in MongoDB.",
  }, null, 2));
} catch (error) {
  exitCode = 1;
  console.error(`FAIL ${error.message}`);
  console.error(JSON.stringify({
    dummyAccountsCreated: createdUserIds.length,
    messageCreated: Boolean(createdMessageId),
    note: "Any created records are retained; inspect MongoDB before rerunning if cleanup is desired.",
  }));
} finally {
  for (const socket of sockets) socket.disconnect();
  await mongoose.disconnect().catch(() => {});
}

process.exitCode = exitCode;
