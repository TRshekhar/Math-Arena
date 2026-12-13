import Container from './Container.jsx';
import { fillTokens } from '../../utils/fillTokens';

// Title block used at the top of every inner page. Text may contain {{tokens}}.
export default function PageHeader({ eyebrow, title, subtitle, children }) {
  return (
    <Container className="flex flex-wrap items-end justify-between gap-4 pb-5 pt-9">
      <div className="flex min-w-0 flex-col gap-2.5">
        {eyebrow && <span className="eyebrow">{fillTokens(eyebrow)}</span>}
        <h1 className="text-[clamp(1.9rem,4vw,2.7rem)] leading-[1.06]">{fillTokens(title)}</h1>
        {subtitle && <p className="max-w-[60ch] text-muted">{fillTokens(subtitle)}</p>}
      </div>
      {children}
    </Container>
  );
}
