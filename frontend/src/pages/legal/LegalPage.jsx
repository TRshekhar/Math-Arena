import PageHeader from '../../components/ui/PageHeader.jsx';
import Container from '../../components/ui/Container.jsx';
import Button from '../../components/ui/Button.jsx';
import { site } from '../../config/site';
import { fillTokens, isComplete, pendingFields } from '../../utils/fillTokens';
import { usePageTitle } from '../../hooks/usePageTitle';

function Block({ block }) {
  switch (block.type) {
    case 'p':
      return <p className="max-w-[68ch] leading-relaxed">{fillTokens(block.text)}</p>;

    case 'ul':
      return (
        <ul className="m-0 flex max-w-[68ch] list-disc flex-col gap-2 pl-5 leading-relaxed">
          {block.items.map((item) => (
            <li key={item}>{fillTokens(item)}</li>
          ))}
        </ul>
      );

    case 'facts': {
      const rows = block.rows.filter((row) => !(row.optional && !isComplete(row.value)));
      if (!rows.length) return null;
      return (
        <dl className="m-0 grid max-w-[68ch] grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 rounded-md bg-alt p-4">
          {rows.map((row) => (
            <div key={row.label} className="contents">
              <dt className="text-muted">{row.label}</dt>
              <dd className="m-0 min-w-0 break-words font-medium">{fillTokens(row.value)}</dd>
            </div>
          ))}
        </dl>
      );
    }

    case 'processors':
      if (!site.processors.length) return null;
      return (
        <ul className="m-0 flex max-w-[68ch] list-none flex-col gap-2 p-0">
          {site.processors.map((item) => (
            <li key={item.name} className="rounded-md bg-alt p-3">
              <span className="font-semibold">{item.name}</span>
              <span className="text-muted">
                {' '}
                · {item.purpose}
                {item.location ? ` · ${item.location}` : ''}
              </span>
            </li>
          ))}
        </ul>
      );

    case 'retention':
      if (!site.retention.length) return null;
      return (
        <ul className="m-0 flex max-w-[68ch] list-none flex-col gap-2 p-0">
          {site.retention.map((item) => (
            <li key={item.data} className="rounded-md bg-alt p-3">
              <span className="font-semibold">{item.data}</span>
              <span className="text-muted"> · {item.period}</span>
            </li>
          ))}
        </ul>
      );

    default:
      return null;
  }
}

function Toc({ doc }) {
  return (
    <ol className="m-0 flex list-none flex-col gap-0.5 p-0 text-sm">
      {doc.sections.map((section, index) => (
        <li key={section.id}>
          <a
            href={`#${doc.id}-${section.id}`}
            className="flex gap-2 rounded-md px-2 py-1.5 text-muted no-underline hover:bg-alt hover:text-ink"
          >
            <span className="w-5 shrink-0 font-mono text-xs leading-5">{index + 1}.</span>
            <span>{fillTokens(section.title)}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

// Shared reader for Terms and Privacy. `doc` comes from content/legal.
export default function LegalPage({ doc, other }) {
  usePageTitle(doc.title);
  const pending = import.meta.env.DEV ? pendingFields() : [];

  return (
    <>
      <PageHeader eyebrow="Legal" title={doc.title}>
        <p className="font-mono text-xs text-muted">
          {fillTokens('Effective {{legal.effectiveDate}}')} · {fillTokens('Last updated {{legal.lastUpdated}}')}
        </p>
      </PageHeader>

      <Container className="pb-14">
        {pending.length > 0 && (
          <div className="mb-6 rounded-md border border-warn bg-warn-soft p-4 text-sm text-ink">
            <p className="font-semibold">Development notice: fill these in config/site.js before launch.</p>
            <p className="mt-1 font-mono text-xs">{pending.join(', ')}</p>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[250px_minmax(0,1fr)] lg:gap-12">
          <aside className="min-w-0">
            <details className="rounded-md border border-line bg-surface p-3 lg:hidden">
              <summary className="cursor-pointer font-semibold">Sections</summary>
              <div className="mt-2">
                <Toc doc={doc} />
              </div>
            </details>
            <nav aria-label="Sections" className="hidden lg:sticky lg:top-24 lg:block">
              <Toc doc={doc} />
            </nav>
          </aside>

          <article className="flex min-w-0 flex-col gap-8">
            {doc.intro && <p className="max-w-[68ch] text-lg leading-relaxed text-muted">{fillTokens(doc.intro)}</p>}

            {doc.sections.map((section, index) => (
              <section
                key={section.id}
                id={`${doc.id}-${section.id}`}
                className="flex scroll-mt-28 flex-col gap-3 border-t border-line pt-6"
              >
                <h2 className="text-xl">
                  <span className="mr-2 font-mono text-base text-muted">{index + 1}.</span>
                  {fillTokens(section.title)}
                </h2>
                {section.blocks.map((block, i) => (
                  <Block key={i} block={block} />
                ))}
              </section>
            ))}

            {other && (
              <div className="border-t border-line pt-6">
                <Button to={other.to} variant="outline">
                  {other.label}
                </Button>
              </div>
            )}
          </article>
        </div>
      </Container>
    </>
  );
}
