/**
 * Connect Bookings API client for the FoodLoop app.
 *
 * Plain fetch (no SDK) — degrades gracefully when offline or unauthenticated.
 * The caller passes the Clerk session token.
 */

function apiBase(): string {
  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain) return `https://${domain}/api/connect`;
  return "/api/connect";
}

function authHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
}

export interface ServerBooking {
  id: string;
  partnerId: string;
  partnerName: string;
  sessionDate: string;
  sessionTime: string;
  sessionType: string;
  status: "pending" | "confirmed" | "cancelled" | "completed";
  notes: string | null;
  confirmationCode: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectSlot {
  slotId: string;
  dayOffset: number;
  date: string;
  time: string;
  durationMin: number;
  sessionType: string;
}

export interface CreateBookingInput {
  partnerId: string;
  partnerName: string;
  sessionDate: string;
  sessionTime: string;
  sessionType: string;
  notes?: string | null;
}

/** Fetch all bookings for the current user. Returns null on error. */
export async function fetchBookings(
  token: string,
): Promise<ServerBooking[] | null> {
  try {
    const res = await fetch(`${apiBase()}/bookings`, {
      headers: authHeaders(token),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data.bookings as ServerBooking[];
  } catch {
    return null;
  }
}

/** Create a booking. Returns the created booking or null on error. */
export async function createBooking(
  token: string,
  input: CreateBookingInput,
): Promise<ServerBooking | null> {
  try {
    const res = await fetch(`${apiBase()}/bookings`, {
      method: "POST",
      headers: authHeaders(token),
      body: JSON.stringify(input),
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerBooking;
  } catch {
    return null;
  }
}

/** Cancel a booking by ID. Returns the updated booking or null on error. */
export async function cancelBooking(
  token: string,
  bookingId: string,
): Promise<ServerBooking | null> {
  try {
    const res = await fetch(`${apiBase()}/bookings/${bookingId}/cancel`, {
      method: "PATCH",
      headers: authHeaders(token),
    });
    if (!res.ok) return null;
    return (await res.json()) as ServerBooking;
  } catch {
    return null;
  }
}

/** Fetch available slots for a partner. Returns empty array on error. */
export async function fetchPartnerSlots(
  token: string,
  partnerId: string,
): Promise<ConnectSlot[]> {
  try {
    const res = await fetch(
      `${apiBase()}/partners/${encodeURIComponent(partnerId)}/slots`,
      { headers: authHeaders(token) },
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data.slots ?? []) as ConnectSlot[];
  } catch {
    return [];
  }
}
