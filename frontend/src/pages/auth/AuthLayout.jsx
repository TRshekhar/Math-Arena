import Icon from '../../components/ui/Icons.jsx';
import { landing } from '../../content/landing.js';
import { site } from '../../config/site';

// Shared shell for Log in, Sign up and Forgot password.
// The blue side panel only shows on large screens, so phones get the form alone.
export default function AuthLayout({ children }) {
  return (
    <div className="grid min-h-[640px] lg:grid-cols-2">
      <aside className="hidden flex-col justify-between gap-12 bg-action p-12 text-white lg:flex">
        <div className="flex max-w-[26rem] flex-col gap-4">
          <p className="font-display text-5xl font-extrabold leading-[1.05] tracking-tight">{site.brand.tagline}</p>
          <p className="text-lg text-[#CBD6F2]">{landing.subline}</p>
        </div>
        <ul className="m-0 flex list-none flex-col gap-4 p-0">
          {landing.strip.map((item) => (
            <li key={item.label} className="flex items-center gap-3.5 font-display text-lg font-extrabold tracking-tight">
              <Icon name={item.icon} className="h-9 w-9 shrink-0 text-white" />
              {item.label}
            </li>
          ))}
        </ul>
      </aside>

      <div className="flex items-center justify-center bg-alt py-12 pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))] sm:py-16">
        <div className="w-full max-w-[440px]">{children}</div>
      </div>
    </div>
  );
}
