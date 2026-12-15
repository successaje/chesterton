import { Reveal } from '../components/Reveal';

const STORIES = [
  {
    n: '01',
    title: 'The retry loop',
    body: 'A payment timeout dropped 4% of orders, so someone added a retry. Months later a tidy-up removed the “pointless” loop. The outage came back on the first busy day.',
    lost: 'Why it was added',
  },
  {
    n: '02',
    title: 'The 2am cron job',
    body: 'One nightly CSV export. Nobody knows who reads it, so nobody turns it off. Finance moved to the API eighteen months ago.',
    lost: 'Who still needs it',
  },
  {
    n: '03',
    title: 'The GraphQL debate',
    body: 'Every quarter, the same hour spent explaining why not. The reason was “only two mobile clients”. There are four now, and nobody noticed.',
    lost: 'That the reason expired',
  },
  {
    n: '04',
    title: 'The refund rule',
    body: 'After a fraud spike, refunds over $500 needed a second approver. The fraud stopped long ago. The rule still slows support down every day.',
    lost: 'When it could end',
  },
  {
    n: '05',
    title: 'The coding agent',
    body: 'You ask an agent to “simplify the checkout module”. It does a good job, and removes the retry loop. It had no way to know.',
    lost: 'Any of it',
  },
];

export function Stories() {
  return (
    <section className="section stories" aria-labelledby="stories-title">
      <div className="container">
        <Reveal className="section-head">
          <p className="eyebrow">The problem</p>
          <h2 id="stories-title" className="h2">
            You&rsquo;ve lived these.
          </h2>
          <p className="lede">
            Each one is a decision that lost its memory. Wikis and ADRs record what was decided.
            They don&rsquo;t stop anyone undoing it, and they never say when the reason has gone.
          </p>
        </Reveal>

        <ol className="story-grid">
          {STORIES.map((s, i) => (
            <Reveal
              as="li"
              key={s.n}
              delay={i * 0.06}
              className={`story-card card${i === 4 ? ' story-agent' : ''}`}
            >
              <span className="story-n">{s.n}</span>
              <h3 className="story-title">{s.title}</h3>
              <p className="story-body">{s.body}</p>
              <p className="story-lost">
                <span>Lost:</span> {s.lost}
              </p>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
