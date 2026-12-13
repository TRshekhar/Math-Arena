import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Reveal from '../../components/ui/Reveal.jsx';
import Icon from '../../components/ui/Icons.jsx';
import DownloadMenu from './DownloadMenu.jsx';
import LiveRoundPreview from './LiveRoundPreview.jsx';
import { landing } from '../../content/landing.js';
import { features } from '../../config/features';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';
import { site } from '../../config/site';

export default function LandingPage() {
  usePageTitle(site.brand.tagline);

  return (
    <>
      <Container className="grid items-center gap-10 py-[clamp(2.5rem,7vw,5.5rem)] md:grid-cols-[1.05fr_0.95fr] md:gap-14">
        <div className="flex min-w-0 flex-col gap-6">
          <h1 className="text-[clamp(2.4rem,6vw,4rem)] leading-[1.02] tracking-[-0.025em]">{landing.headline}</h1>
          <p className="max-w-[30ch] text-xl text-muted">{landing.subline}</p>
          <div className="flex flex-wrap gap-3">
            <Button to={ROUTES.signup} size="lg">
              {landing.cta.web}
            </Button>
            {features.downloads && <DownloadMenu />}
          </div>
        </div>

        <LiveRoundPreview />
      </Container>

      <div className="border-y border-line bg-alt">
        <Container>
          <ul className="grid gap-4 py-7 sm:grid-cols-3 sm:gap-6">
            {landing.strip.map((item, index) => (
              <Reveal as="li" delay={index * 120} key={item.label} className="flex items-center gap-3.5 font-display text-[1.05rem] font-extrabold tracking-tight">
                <Icon name={item.icon} className="h-9 w-9 shrink-0 text-action" />
                {item.label}
              </Reveal>
            ))}
          </ul>
        </Container>
      </div>
    </>
  );
}
