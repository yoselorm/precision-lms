import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as authApi from "../../api/auth";
import * as adminApi from "../../api/admin";
import { normalizeUser } from "../../api/normalize";

// No default logged-in user anymore — the app opens signed out so the
// public catalog / course pages are what an anonymous visitor sees first.
const initialState = {
  currentUser: null,
  viewingAsRole: null,
  isAuthenticated: false,
  // Sanctum bearer token + which guard issued it ("user" or "admin"), so
  // /me and /logout hit the matching endpoints.
  token: null,
  guard: null,
};

// Rejects with { message, status } — a 403 means the email isn't verified
// yet, so the sign-in form can offer to resend the link.
export const loginUser = createAsyncThunk("auth/loginUser", async ({ email, password, portal }, { rejectWithValue }) => {
  try {
    return await authApi.login(email, password, portal);
  } catch (err) {
    return rejectWithValue({ message: err.message, status: err.status ?? null });
  }
});

// Confirms the emailed verification link; signs the person in if the API
// hands back a session.
export const verifyEmail = createAsyncThunk("auth/verifyEmail", async ({ token }, { rejectWithValue }) => {
  try {
    const data = await authApi.verifyEmail(token);
    let user = data.user;
    if (data.token && !user) user = await authApi.fetchMe("user", data.token).catch(() => null);
    return { ...data, user };
  } catch (err) {
    return rejectWithValue(err.message);
  }
});

export const registerUser = createAsyncThunk("auth/registerUser", async (form, { rejectWithValue }) => {
  try {
    return await authApi.register(form);
  } catch (err) {
    return rejectWithValue(err.message);
  }
});

// Re-validates a persisted token on app start and refreshes the user record
// (status may have changed, e.g. a trainer got approved). A 401 is handled by
// the API client's unauthorized hook, which clears the session.
export const restoreSession = createAsyncThunk("auth/restoreSession", async (_, { getState }) => {
  const { guard, token } = getState().auth;
  const user = await authApi.fetchMe(guard);
  return { user, guard, token };
});

// Accepting an admin invitation sets the new admin's password. Anyone already
// signed in on this browser is signed out first (their token revoked), so
// the new account starts clean. If the API hands back a session, the new
// admin is signed straight in; otherwise the caller sends them to the login.
export const acceptInvitation = createAsyncThunk("auth/acceptInvitation", async ({ token, ...form }, { getState, dispatch, rejectWithValue }) => {
  try {
    const data = await adminApi.acceptInvitation(token, form);
    const previous = getState().auth;
    if (previous.token) {
      dispatch(logout());
      authApi.logout(previous.guard, previous.token).catch(() => {});
    }
    const session = data?.token ?? null;
    let user = data?.admin ?? data?.user ?? null;
    if (session && !user) user = await authApi.fetchMe("admin", session).catch(() => null);
    return { user, token: session, guard: "admin" };
  } catch (err) {
    return rejectWithValue(err.message);
  }
});

// Clear local state even if the server call fails — the user asked to leave.
export const logoutUser = createAsyncThunk("auth/logoutUser", async (_, { getState, dispatch }) => {
  const { guard, token } = getState().auth;
  dispatch(logout());
  if (token) await authApi.logout(guard, token).catch(() => {});
});

function applySession(state, { user, token, guard }) {
  state.currentUser = normalizeUser(user, guard);
  if (state.currentUser && state.currentUser.emailVerified === undefined) delete state.currentUser.emailVerified;
  state.viewingAsRole = state.currentUser?.role ?? null;
  state.isAuthenticated = true;
  state.token = token;
  state.guard = guard;
}

const authSlice = createSlice({
  name: "auth",
  initialState,
  reducers: {
    logout() {
      return initialState;
    },
    // The API refused a call because the email isn't verified.
    markEmailUnverified(state) {
      if (state.currentUser) state.currentUser.emailVerified = false;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginUser.fulfilled, (state, action) => applySession(state, action.payload))
      .addCase(registerUser.fulfilled, (state, action) => {
        // Pending trainers get no token — leave them signed out.
        if (action.payload.token) applySession(state, action.payload);
      })
      .addCase(verifyEmail.fulfilled, (state, action) => {
        if (action.payload.token && action.payload.user) applySession(state, action.payload);
        else if (state.currentUser) state.currentUser.emailVerified = true;
      })
      .addCase(acceptInvitation.fulfilled, (state, action) => {
        if (action.payload.token && action.payload.user) applySession(state, action.payload);
      })
      .addCase(restoreSession.fulfilled, (state, action) => {
        // Signed out (or into another account) while /me was in flight —
        // don't bring the old user back into a signed-out session.
        if (!state.isAuthenticated || state.token !== action.payload.token) return;
        const user = normalizeUser(action.payload.user, action.payload.guard);
        // /me works unverified; keep what a 403 told us if it doesn't say.
        if (user.emailVerified === undefined) {
          delete user.emailVerified;
          if (state.currentUser?.emailVerified === false) user.emailVerified = false;
        }
        state.currentUser = user;
        state.viewingAsRole = user.role;
      });
  },
});

export const { logout, markEmailUnverified } = authSlice.actions;
export default authSlice.reducer;

export const selectCurrentUser = (state) => state.auth.currentUser;
export const selectViewingAsRole = (state) => state.auth.viewingAsRole;
export const selectIsAuthenticated = (state) => state.auth.isAuthenticated;
export const selectAuthToken = (state) => state.auth.token;
