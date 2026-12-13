import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import Chip from '../../components/ui/Chip.jsx';
import { plans } from '../../content/plans.js';
import { usePageTitle } from '../../hooks/usePageTitle';
import { cn } from '../../utils/cn';

// Reachable only while features.subscriptions is true (see routes in App.jsx).
export default function PlansPage() {
  usePageTitle('Plans');

  return (
    <>
      <PageHeader eyebrow={plans.eyebrow} title={plans.title} subtitle={plans.subtitle} />
      <Container className="grid gap-4 md:grid-cols-3">
        {plans.tiers.map((tier) => (
          <Card key={tier.key} className={cn('flex flex-col gap-4', tier.current && 'border-2 border-action')}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg">{tier.name}</h2>
              {tier.current && <Chip tone="success">{plans.current}</Chip>}
            </div>
            <p className="font-display text-3xl font-extrabold tabular-nums">
              {tier.price ? (
                <>
                  {tier.price} <span className="font-sans text-sm font-medium text-muted">{plans.perMonth}</span>
                </>
              ) : (
                <span className="text-base font-semibold text-muted">{plans.priceTba}</span>
              )}
            </p>
            <ul className="m-0 flex flex-1 list-disc flex-col gap-1.5 pl-5">
              {tier.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <Button variant={tier.current ? 'ghost' : 'outline'} disabled>
              {tier.current ? plans.current : plans.unavailable}
            </Button>
          </Card>
        ))}
      </Container>
    </>
  );
}
