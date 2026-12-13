const SKIN = ['#F1C7A1', '#DDA67E', '#BE8157', '#8F5E40', '#F6D6B8'];
const HAIR = ['#1F2937', '#4B2E1E', '#111827', '#7C4A2D', '#A16207', '#374151'];
const SHIRT = ['#1E3A8A', '#0D9488', '#8E1B27', '#B45309', '#6D28D9', '#0369A1', '#475569', '#BE185D'];

// One seated person looking down at a phone. Colours come from the seat number, so the same seat always looks the same.
export default function Person({ seed, empty }) {
  const skin = SKIN[seed % SKIN.length];
  const hair = HAIR[(seed * 3 + 1) % HAIR.length];
  const shirt = SHIRT[(seed * 5 + 2) % SHIRT.length];
  const long = seed % 3 === 0;
  return (
    <svg viewBox="0 0 64 76" role="img" aria-hidden="true" className={empty ? 'h-auto w-full opacity-25 grayscale' : 'welcome-sit h-auto w-full'} style={{ animationDelay: `${(seed % 7) * 0.06}s` }}>
      {/* chair back and desk edge */}
      <rect x="9" y="26" width="46" height="40" rx="9" fill="#CBD5E1" />
      <rect x="2" y="62" width="60" height="9" rx="3" fill="#E2E8F0" stroke="#CBD5E1" />
      {/* hair behind the head for long hair */}
      {long && <rect x="19" y="10" width="26" height="30" rx="12" fill={hair} />}
      {/* shoulders and torso */}
      <path d="M12 66 C12 46 20 40 32 40 C44 40 52 46 52 66 Z" fill={shirt} />
      {/* head, bowed slightly towards the phone */}
      <g className={empty ? '' : 'welcome-head'}>
        <circle cx="32" cy="27" r="12" fill={skin} />
        <path d="M20 26 C20 14 26 11 32 11 C39 11 44 15 44 25 C40 21 26 21 20 26 Z" fill={hair} />
        <path d="M27 31 q2 1.6 4 0 M34 31 q2 1.6 4 0" stroke="#1F2937" strokeWidth="1.4" strokeLinecap="round" fill="none" />
      </g>
      {/* arms reaching to the phone */}
      <path d="M16 58 C16 52 22 50 28 52" stroke={shirt} strokeWidth="7" strokeLinecap="round" fill="none" />
      <path d="M48 58 C48 52 42 50 36 52" stroke={shirt} strokeWidth="7" strokeLinecap="round" fill="none" />
      {/* the phone, with its lit screen */}
      <rect x="25" y="46" width="14" height="19" rx="3" fill="#0F172A" />
      <rect x="27" y="48.5" width="10" height="14" rx="1.6" className={empty ? '' : 'welcome-screen'} fill={empty ? '#475569' : '#7DD3FC'} />
      <circle cx="26" cy="60" r="3" fill={skin} />
      <circle cx="38" cy="60" r="3" fill={skin} />
    </svg>
  );
}

