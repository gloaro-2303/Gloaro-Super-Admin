import { useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { selectToasts, toastDismissed, toastPushed } from '../../store/slices/notifications';

const SHOW = {
  success: toast.success,
  error: toast.error,
  loading: toast.loading,
};

/**
 * Drains the notifications slice's toast queue into react-hot-toast (the
 * existing <Toaster/>). Mounted once in main.jsx. Lets non-React code and
 * thunks raise toasts with dispatch(toastPushed({ type, message })).
 */
export function StoreToasts() {
  const dispatch = useDispatch();
  const queue = useSelector(selectToasts);
  useEffect(() => {
    queue.forEach((item) => {
      const raw = item.message;
      const message = typeof raw === 'string'
        ? raw
        : (raw?.response?.data?.message || raw?.message || 'Something went wrong. Please try again.');
      const text = item.title ? `${item.title}: ${message}` : String(message);
      (SHOW[item.type] || toast)(text, { id: item.id, duration: item.timeout });
      dispatch(toastDismissed(item.id));
    });
  }, [queue, dispatch]);
  return null;
}

/** notify.success('Saved') etc. from components. */
export function useNotify() {
  const dispatch = useDispatch();
  const push = (type) => (message, extra) => dispatch(toastPushed({ type, message, ...extra }));
  return { info: push('info'), success: push('success'), error: push('error'), warning: push('warning') };
}
