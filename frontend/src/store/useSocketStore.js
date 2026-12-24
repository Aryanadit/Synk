import { create } from "zustand";
import { io } from "socket.io-client";

const BASE_URL = (import.meta.env.VITE_API_URL || window.location.origin).replace(/\/api\/?$/, "");

console.log("SOCKET BASE URL:", BASE_URL);

export const useSocketStore = create((set, get) => ({
  socket: null,
  onlineUsers: [],
  typingUsers: [],
  profilePics: {},

  connectSocket: (user) => {
    if (!user || get().socket) return;

    const socket = io(BASE_URL, {
      withCredentials: true,
      transports: ["websocket"],
    });

    socket.on("connect", () => {
      console.log("Socket connected:", socket.id);
    });

    socket.off("onlineUsers");
    socket.on("onlineUsers", (users) => {
      set({ onlineUsers: users });
    });

    socket.on("typing", ({ from }) => {
      const userId = String(from);
      set((state) => ({
        typingUsers: state.typingUsers.includes(userId)
          ? state.typingUsers
          : [...state.typingUsers, userId],
      }));
    });

    socket.on("stopTyping", ({ from }) => {
      const userId = String(from);
      set((state) => ({
        typingUsers: state.typingUsers.filter((id) => id !== userId),
      }));
    });

    socket.on("profileUpdated", ({ userId, profilePic }) => {
      if (!userId || !profilePic?.url) return;
      set((state) => ({
        profilePics: { ...state.profilePics, [String(userId)]: profilePic },
      }));
    });

    set({ socket });
  },

  disconnectSocket: () => {
    const socket = get().socket;
    if (socket) {
      socket.off("onlineUsers");
      socket.off("typing");
      socket.off("stopTyping");
      socket.off("profileUpdated");
      socket.disconnect();
      set({ socket: null, onlineUsers: [], typingUsers: [], profilePics: {} });
    }
  },
}));
