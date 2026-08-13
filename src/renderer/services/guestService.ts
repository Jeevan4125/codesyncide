/**
 * Guest Service - Manages guest user sessions
 *
 * This service handles:
 * - Generating unique guest IDs
 * - Creating guest user objects
 * - Guest session management
 * - Guest to user upgrade utilities
 */

// Generate a unique guest ID
export const generateGuestId = (): string => {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 8);
  return `guest_${timestamp}_${random}`;
};

// Guest user interface
export interface GuestUser {
  id: string;
  name: string;
  email: null;
  role: "guest";
  isGuest: true;
}

// Create a guest user object
export const createGuestUser = (guestId: string): GuestUser => {
  return {
    id: guestId,
    name: "Guest User",
    email: null,
    role: "guest",
    isGuest: true,
  };
};

// Check if a user is a guest
export const isGuestUser = (user: any): boolean => {
  return user?.role === "guest" || user?.isGuest === true;
};

// Get guest display name
export const getGuestDisplayName = (user: GuestUser | null): string => {
  return user?.name || "Guest User";
};

// Check if guest session is valid
export const isValidGuestSession = (guestId: string | null): boolean => {
  if (!guestId) return false;
  return guestId.startsWith("guest_");
};

// Extract guest ID from string
export const extractGuestId = (id: string): string | null => {
  if (id && id.startsWith("guest_")) {
    return id;
  }
  return null;
};
