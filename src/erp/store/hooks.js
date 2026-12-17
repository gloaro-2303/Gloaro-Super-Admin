import { useDispatch, useSelector, useStore } from 'react-redux';
import { hasPermission, hasRole } from './slices/auth';

export const useAppDispatch = useDispatch;
export const useAppSelector = useSelector;
export const useAppStore = useStore;

/** usePermission('fees.collect') or usePermission(['a', 'b']) (any-of). */
export function usePermission(perm) {
  return useSelector((state) => hasPermission(state, perm));
}

export function useRole(role) {
  return useSelector((state) => hasRole(state, role));
}
