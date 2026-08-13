import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import api from "../services/api";
import { generateGuestId, createGuestUser } from "../services/guestService";

interface User {
  id: number;
  full_name: string;
  username: string | null;
  email: string;
  is_verified: boolean;
  created_at: string;
}

interface GuestUser {
  id: string;
  name: string;
  email: null;
  role: "guest";
  isGuest: true;
}

interface AuthContextType {
  user: User | GuestUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isGuest: boolean;
  guestId: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (userData: RegisterData) => Promise<void>;
  logout: () => Promise<void>;
  verifyEmail: (token: string) => Promise<void>;
  forgotPassword: (email: string) => Promise<void>;
  resetPassword: (token: string, password: string) => Promise<void>;
  continueAsGuest: () => Promise<void>;
  upgradeGuestToUser: (userData: RegisterData) => Promise<void>;
}

interface RegisterData {
  fullName: string;
  username?: string;
  email: string;
  password: string;
  confirmPassword: string;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | GuestUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isGuest, setIsGuest] = useState(false);
  const [guestId, setGuestId] = useState<string | null>(null);

  // Logout function
  const logout = async () => {
    try {
      setIsLoading(true);
      // Call logout API if authenticated
      if (token && !isGuest) {
        try {
          await api.post(
            "/auth/logout",
            {},
            {
              headers: { Authorization: `Bearer ${token}` },
            },
          );
        } catch (error) {
          console.error("Logout API error:", error);
        }
      }
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      // Clear state
      setUser(null);
      setToken(null);
      setIsGuest(false);
      setGuestId(null);

      // Clear electron-store
      const electronAPI = (window as any).electronAPI;
      if (electronAPI) {
        try {
          await electronAPI.deleteStore("authToken");
          await electronAPI.deleteStore("user");
          await electronAPI.deleteStore("guestId");
          await electronAPI.deleteStore("guestMode");
        } catch (storeError) {
          console.error("Failed to clear store:", storeError);
        }
      }

      setIsLoading(false);
    }
  };

  // Load auth data from electron-store on mount
  useEffect(() => {
    const loadAuthData = async () => {
      try {
        const electronAPI = (window as any).electronAPI;
        if (electronAPI) {
          const storedToken = await electronAPI.getStore("authToken");
          const storedUser = await electronAPI.getStore("user");
          const storedGuestId = await electronAPI.getStore("guestId");
          const storedGuestMode = await electronAPI.getStore("guestMode");

          // Check for authenticated user first
          if (storedToken && storedUser) {
            setToken(storedToken);
            setUser(JSON.parse(storedUser));
            setIsGuest(false);
            setGuestId(null);

            // Validate token with backend
            try {
              const response = await api.get("/auth/profile", {
                headers: { Authorization: `Bearer ${storedToken}` },
              });
              if (response.data.success) {
                setUser(response.data.data.user);
                await electronAPI.setStore(
                  "user",
                  JSON.stringify(response.data.data.user),
                );
              }
            } catch (error) {
              // Token invalid, logout
              await logout();
            }
          }
          // Check for guest session
          else if (storedGuestId && storedGuestMode) {
            const guestUser = createGuestUser(storedGuestId);
            setUser(guestUser);
            setIsGuest(true);
            setGuestId(storedGuestId);
            setToken(null);
          }
        }
      } catch (error) {
        console.error("Failed to load auth data:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadAuthData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const login = async (email: string, password: string) => {
    try {
      setIsLoading(true);
      const response = await api.post("/auth/login", { email, password });

      if (response.data.success) {
        const { user, token } = response.data.data;
        setUser(user);
        setToken(token);
        setIsGuest(false);
        setGuestId(null);

        // Store in electron-store
        const electronAPI = (window as any).electronAPI;
        if (electronAPI) {
          await electronAPI.setStore("authToken", token);
          await electronAPI.setStore("user", JSON.stringify(user));
          await electronAPI.setStore("guestMode", false);
          await electronAPI.deleteStore("guestId");
        }
      } else {
        throw new Error(response.data.message || "Login failed");
      }
    } catch (error: any) {
      throw new Error(
        error.response?.data?.message || error.message || "Login failed",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const register = async (userData: RegisterData) => {
    try {
      setIsLoading(true);
      const response = await api.post("/auth/register", userData);

      if (response.data.success) {
        return response.data;
      } else {
        throw new Error(response.data.message || "Registration failed");
      }
    } catch (error: any) {
      throw new Error(
        error.response?.data?.message || error.message || "Registration failed",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const verifyEmail = async (verificationToken: string) => {
    try {
      setIsLoading(true);
      const response = await api.get(
        `/auth/verify-email?token=${verificationToken}`,
      );

      if (response.data.success) {
        if (token) {
          const profileResponse = await api.get("/auth/profile", {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (profileResponse.data.success) {
            setUser(profileResponse.data.data.user);
            const electronAPI = (window as any).electronAPI;
            if (electronAPI) {
              await electronAPI.setStore(
                "user",
                JSON.stringify(profileResponse.data.data.user),
              );
            }
          }
        }
        return response.data;
      } else {
        throw new Error(response.data.message || "Email verification failed");
      }
    } catch (error: any) {
      throw new Error(
        error.response?.data?.message ||
          error.message ||
          "Email verification failed",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const forgotPassword = async (email: string) => {
    try {
      setIsLoading(true);
      const response = await api.post("/auth/forgot-password", { email });

      if (response.data.success) {
        return response.data;
      } else {
        throw new Error(response.data.message || "Failed to send reset email");
      }
    } catch (error: any) {
      throw new Error(
        error.response?.data?.message ||
          error.message ||
          "Failed to send reset email",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const resetPassword = async (resetToken: string, password: string) => {
    try {
      setIsLoading(true);
      const response = await api.post(
        `/auth/reset-password?token=${resetToken}`,
        { password },
      );

      if (response.data.success) {
        return response.data;
      } else {
        throw new Error(response.data.message || "Password reset failed");
      }
    } catch (error: any) {
      throw new Error(
        error.response?.data?.message ||
          error.message ||
          "Password reset failed",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const continueAsGuest = async () => {
    try {
      setIsLoading(true);
      const newGuestId = generateGuestId();
      const guestUser = createGuestUser(newGuestId);

      setUser(guestUser);
      setIsGuest(true);
      setGuestId(newGuestId);
      setToken(null);

      // Store in electron-store
      const electronAPI = (window as any).electronAPI;
      if (electronAPI) {
        await electronAPI.setStore("guestId", newGuestId);
        await electronAPI.setStore("guestMode", true);
        await electronAPI.deleteStore("authToken");
        await electronAPI.deleteStore("user");
      }

      console.log("👤 Guest session created:", newGuestId);
    } catch (error) {
      console.error("Failed to create guest session:", error);
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  const upgradeGuestToUser = async (userData: RegisterData) => {
    try {
      setIsLoading(true);
      // Register the user
      const response = await api.post("/auth/register", userData);

      if (response.data.success) {
        // Clear guest session
        const electronAPI = (window as any).electronAPI;
        if (electronAPI) {
          await electronAPI.deleteStore("guestId");
          await electronAPI.deleteStore("guestMode");
        }

        // Login the user automatically
        const loginResponse = await api.post("/auth/login", {
          email: userData.email,
          password: userData.password,
        });

        if (loginResponse.data.success) {
          const { user, token } = loginResponse.data.data;
          setUser(user);
          setToken(token);
          setIsGuest(false);
          setGuestId(null);

          if (electronAPI) {
            await electronAPI.setStore("authToken", token);
            await electronAPI.setStore("user", JSON.stringify(user));
            await electronAPI.setStore("guestMode", false);
          }

          console.log("✅ Guest upgraded to user successfully");
          return loginResponse.data;
        }
      } else {
        throw new Error(response.data.message || "Registration failed");
      }
    } catch (error: any) {
      throw new Error(
        error.response?.data?.message || error.message || "Registration failed",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const value = {
    user,
    token,
    isAuthenticated: !!user || isGuest,
    isLoading,
    isGuest,
    guestId,
    login,
    register,
    logout,
    verifyEmail,
    forgotPassword,
    resetPassword,
    continueAsGuest,
    upgradeGuestToUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthContext;
