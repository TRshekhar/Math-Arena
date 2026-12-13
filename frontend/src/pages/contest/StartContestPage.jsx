import { Link } from 'react-router-dom';
import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Icon from '../../components/ui/Icons.jsx';
import QuestionsSection from './components/QuestionsSection.jsx';
import { useContest } from '../../context/ContestContext.jsx';
import { contest } from '../../content/contest.js';
import { ROUTES } from '../../config/routes';
import { usePageTitle } from '../../hooks/usePageTitle';

const copy = contest.start;

export default function StartContestPage() {
  usePageTitle('Create contest');
  const { setMode } = useContest();

  return (
    <>
      <PageHeader eyebrow={copy.eyebrow} title={copy.title} />
      <Container className="grid gap-4 md:grid-cols-2">
        {copy.modes.map((mode) => (
          <Link
            key={mode.key}
            to={ROUTES.dashboard}
            onClick={() => setMode(mode.key)}
            className="flex min-w-0 flex-col gap-4 rounded-lg border-[1.5px] border-line bg-surface p-6 text-ink no-underline transition-shadow hover:border-action hover:shadow-pop"
          >
            <Icon name={mode.icon} className="h-14 w-14 text-action" />
            <h2 className="text-xl">{mode.title}</h2>
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-muted">
              {mode.points.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <span className="mt-1 inline-flex self-start rounded-md bg-action px-4 py-2.5 text-[0.95rem] font-semibold text-white">
              {copy.choose} {mode.title.toLowerCase()}
            </span>
          </Link>
        ))}
      </Container>

      <Container className="pb-4 pt-12">
        <QuestionsSection />
      </Container>
    </>
  );
}
