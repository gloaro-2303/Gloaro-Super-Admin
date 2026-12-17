import { createSlice, nanoid } from '@reduxjs/toolkit';

/** Transient toast queue plus the unread-notification badge count. */
const notificationsSlice = createSlice({
  name: 'notifications',
  initialState: { toasts: [], unread: 0 },
  reducers: {
    toastPushed: {
      reducer(state, { payload }) { state.toasts.push(payload); },
      prepare({ type = 'info', message, title, timeout = 4000 }) {
        return { payload: { id: nanoid(), type, message, title, timeout, createdAt: Date.now() } };
      },
    },
    toastDismissed(state, { payload: id }) {
      state.toasts = state.toasts.filter((toast) => toast.id !== id);
    },
    unreadSet(state, { payload }) { state.unread = Math.max(0, Number(payload) || 0); },
    unreadDecremented(state, { payload = 1 }) { state.unread = Math.max(0, state.unread - payload); },
  },
});

export const { toastPushed, toastDismissed, unreadSet, unreadDecremented } = notificationsSlice.actions;
export default notificationsSlice.reducer;

export const selectUnread = (state) => state.notifications.unread;
export const selectToasts = (state) => state.notifications.toasts;
