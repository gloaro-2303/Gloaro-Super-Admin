/**
 * School logo + name from Master Settings > School Profile (useSchoolBranding), falling back
 * to the platform default.
 */
export function SchoolBranding({ brand, subtitle = 'School Management Platform' }) {
  const logoFit = brand.isDefault ? 'object-cover' : 'object-contain';
  return (
    <div className="flex items-center gap-3">
      <div className="login-logo flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-2xl p-1">
        <img src={brand.logoSrc} alt={brand.name} className={`h-full w-full rounded-xl ${logoFit}`} />
      </div>
      <div className="min-w-0">
        <div className="truncate text-[1.2rem] font-bold leading-tight text-[#0B1B3F]">{brand.name}</div>
        <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.15em] text-[#2563EB]">{subtitle}</div>
      </div>
    </div>
  );
}
