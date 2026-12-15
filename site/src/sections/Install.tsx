import { CodeBlock } from '../components/CodeBlock';
import { ArrowUpRight } from '../components/Icons';
import { Reveal } from '../components/Reveal';
import { INSTALL_DOCS } from '../lib/links';

const STEPS = [
  {
    title: 'Register your copy',
    body: 'Creates your own app id in manifest.yml. Run npx forge login first if you haven’t.',
    code: 'npx forge register',
  },
  {
    title: 'Deploy it',
    body: 'Builds the functions and the UI and deploys them to Forge’s development environment.',
    code: 'npx forge deploy -e development',
  },
  {
    title: 'Install on your site',
    body: 'Then open any work item and add the Chesterton panel, or go to Apps → Chesterton.',
    code: 'npx forge install --product jira --site your-site.atlassian.net',
  },
];

export function Install() {
  return (
    <section id="install" className="section install" aria-labelledby="install-title">
      <div className="container install-grid">
        <Reveal className="install-copy">
          <p className="eyebrow">Install</p>
          <h2 id="install-title" className="h2">
            Up in three commands.
          </h2>
          <p className="lede">
            You need an Atlassian Cloud site where you can install apps (a free developer site
            works) and Node.js 22.23+ or 24.22+. Clone the repo, run <code>npm install</code>, then:
          </p>
          <div className="install-try card">
            <p className="install-try-title">Then try it in one minute</p>
            <p>
              In <strong>Chesterton settings</strong>, create the demo for a test project. Add the
              label <code>mobile-client</code> to one more work item, and watch &ldquo;REST for the
              mobile API&rdquo; go under review.
            </p>
          </div>
          <a className="text-link" href={INSTALL_DOCS} target="_blank" rel="noreferrer">
            Full install guide <ArrowUpRight size={14} />
          </a>
        </Reveal>

        <ol className="install-steps">
          {STEPS.map((s, i) => (
            <Reveal as="li" key={s.code} delay={i * 0.08} className="install-step">
              <span className="install-n" aria-hidden="true">
                {i + 1}
              </span>
              <div className="install-step-main">
                <h3>{s.title}</h3>
                <p>{s.body}</p>
                <CodeBlock code={s.code} label={s.title.toLowerCase()} />
              </div>
            </Reveal>
          ))}
        </ol>
      </div>
    </section>
  );
}
