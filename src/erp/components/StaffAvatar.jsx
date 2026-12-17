// Employee profile picture used across the ERP (employee list, profile, leave, top bar).
// Photos are protected API files, so they are loaded with the session (blob) and cached per
// photo version: a new upload has a new version, so every screen shows it straight away.
import { useEffect, useState } from 'react';
import { api } from '../api';

const cache = new Map(); // `${url}|${version}` -> Promise<objectURL | null>

function load(url, version) {
  const key = `${url}|${version || ''}`;
  if (!cache.has(key)) {
    cache.set(key, api.get(url, { responseType: 'blob', params: version ? { v: version } : undefined })
      .then((response) => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(response.data) : null))
      .catch(() => {
        cache.delete(key); // try again next time (e.g. after a permission or network error)
        return null;
      }));
  }
  return cache.get(key);
}

/** Forget cached photos of one URL (call after upload / remove). */
export function invalidateStaffPhoto(url) {
  for (const key of [...cache.keys()]) if (key.startsWith(`${url}|`)) cache.delete(key);
}

export const staffPhotoUrl = (staffId) => (staffId ? `/hr/employees/${staffId}/photo` : null);

export function staffInitials(name) {
  return String(name || '?').replace(/^(mr|mrs|ms|dr|miss)\.?\s+/i, '').split(/\s+/).filter(Boolean)
    .map((part) => part[0]).slice(0, 2).join('').toUpperCase() || '?';
}

/** Loads a protected employee photo; null while loading, without a photo, or on error. */
export function useStaffPhoto(url, { enabled = true, version } = {}) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!enabled || !url) {
      setSrc(null);
      return undefined;
    }
    let alive = true;
    load(url, version).then((value) => alive && setSrc(value));
    return () => {
      alive = false;
    };
  }, [url, enabled, version]);
  return src;
}

/**
 * Round (or rounded-square) employee avatar with an initials fallback.
 * Pass `staffId` + `hasPhoto` (+ `photoVersion`) from API rows, or `url` for a custom endpoint
 * such as /hr/me/photo.
 */
export function StaffAvatar({
  staffId, url, name, hasPhoto = true, photoVersion, size = 'h-9 w-9 text-xs', shape = 'rounded-full', className = '',
  fallbackClassName = 'bg-primary/10 text-primary',
}) {
  const photoUrl = url || staffPhotoUrl(staffId);
  const src = useStaffPhoto(photoUrl, { enabled: Boolean(hasPhoto), version: photoVersion });
  if (src) {
    return <img src={src} alt={name ? `${name}` : ''} className={`${size} ${shape} shrink-0 object-cover ${className}`} />;
  }
  return (
    <span aria-hidden="true" className={`grid ${size} ${shape} shrink-0 place-items-center font-semibold ${fallbackClassName} ${className}`}>
      {staffInitials(name)}
    </span>
  );
}
