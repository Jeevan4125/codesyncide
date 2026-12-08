import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

console.log("API Service initialized with URL:", API_URL);

const api = axios.create({
  baseURL: API_URL,
  headers: {
    "Content-Type": "application/json",
  },
  timeout: 10000,
});

// Request interceptor
api.interceptors.request.use(
  async (config) => {
    try {
      const electronAPI = (window as any).electronAPI;
      if (electronAPI) {
        const token = await electronAPI.getStore("authToken");
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        } else if (
          /\/collaboration\/rooms\/[^/]+\/(?:shared-files|attachments)(?:\/|$)/.test(config.url || "")
        ) {
          const guestId = await electronAPI.getStore("guestId");
          if (typeof guestId === "string" && guestId.startsWith("guest_")) {
            config.headers["X-Guest-Id"] = guestId;
          }
        }
      }
    } catch (error) {
      console.error("Error adding auth token:", error);
    }
    return config;
  },
  (error) => Promise.reject(error),
);

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    console.error("API Error:", error.message);

    if (error.code === "ERR_NETWORK" || error.code === "ECONNREFUSED") {
      console.error(
        "Backend server is not running. Please start the backend server.",
      );
      return Promise.reject({
        response: {
          data: {
            success: false,
            message:
              "Cannot connect to server. Please make sure the backend is running on port 5000.",
          },
        },
      });
    }

    if (error.response?.status === 401) {
      try {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI) {
          await electronAPI.deleteStore("authToken");
          await electronAPI.deleteStore("user");
          await electronAPI.deleteStore("guestId");
          await electronAPI.deleteStore("guestMode");
        }
        if (window.location.hash !== "#/login") {
          window.location.hash = "#/login";
        }
      } catch (clearError) {
        console.error("Error clearing auth data:", clearError);
      }
    }

    return Promise.reject(error);
  },
);

export default api;