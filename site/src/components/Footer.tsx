import { Logo } from '../illustrations/Logo';
import { Post } from '../illustrations/Post';
import { DOCS, REPO, SECURITY_DOCS } from '../lib/links';
import { GitHubIcon } from './Icons';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <figure className="footer-quote">
          <Post size={72} mood="calm" className="footer-post" />
          <blockquote>
            <p>
              &ldquo;Don&rsquo;t ever take a fence down until you know the reason it was put
              up.&rdquo;
            </p>
          </blockquote>
          <figcaption>G. K. Chesterton</figcaption>
        </figure>

        <div className="footer-row">
          <div className="footer-brand">
            <a href="#top" className="brand" aria-label="Chesterton, back to top">
              <Logo size={26} />
              <span className="brand-name">Chesterton</span>
            </a>
            <p className="footer-tag">Every fence has a reason.</p>
          </div>
          <nav className="footer-links" aria-label="Footer">
            <a href={REPO} target="_blank" rel="noreferrer">
              <GitHubIcon size={14} /> GitHub
            </a>
            <a href={DOCS} target="_blank" rel="noreferrer">
              Docs
            </a>
            <a href={SECURITY_DOCS} target="_blank" rel="noreferrer">
              Security
            </a>
          </nav>
        </div>

        <div className="footer-meta">
          <span>Built for Atlassian Codegeist 2026</span>
          <span aria-hidden="true">·</span>
          <span>MIT licensed</span>
          <span aria-hidden="true">·</span>
          <span>Runs entirely on Atlassian Forge</span>
        </div>
      </div>
    </footer>
  );
}
