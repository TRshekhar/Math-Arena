import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import { about } from '../../content/about.js';
import { fillTokens } from '../../utils/fillTokens';
import { usePageTitle } from '../../hooks/usePageTitle';
import { ROUTES } from '../../config/routes';

export default function AboutPage() {
  usePageTitle('About us');

  return (
    <>
      <PageHeader eyebrow={about.eyebrow} title={about.title} />
      <Container className="flex flex-col gap-8 pb-14">
        <div className="flex max-w-[62ch] flex-col gap-3 text-lg leading-relaxed text-muted">
          {about.paragraphs.map((text) => (
            <p key={text}>{fillTokens(text)}</p>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          {about.points.map((point) => (
            <Card key={point.title}>
              <h2 className="text-lg">{point.title}</h2>
              <p className="mt-1 text-muted">{point.text}</p>
            </Card>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <Button to={ROUTES.signup}>{about.cta.signup}</Button>
          <Button to={ROUTES.contact} variant="ghost">
            {about.cta.contact}
          </Button>
        </div>
      </Container>
    </>
  );
}
