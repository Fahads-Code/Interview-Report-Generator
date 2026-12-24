import './AuthLayout.css';

const AuthBrandMark = () => (
  <span className="auth-brand-mark" aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none">
      <path d="M12 2 2 7l10 5 10-5-10-5ZM2 17l10 5 10-5M2 12l10 5 10-5" />
    </svg>
  </span>
);

const AuthLayout = ({ eyebrow, title, description, children, footer }) => (
  <main className="auth-page">
    <section className="auth-story" aria-label="About Job Pilot">
      <div className="auth-brand">
        <AuthBrandMark />
        <span>Job Pilot</span>
      </div>

      <div className="auth-story-content">
        <span className="auth-story-kicker">
          <span className="auth-kicker-dot" />
          YOUR NEXT OPPORTUNITY STARTS HERE
        </span>
        <h2>Make every interview count.</h2>
        <p>
          Turn your interview experience into clear insights and a stronger
          story for what comes next.
        </p>

        <div className="auth-preview" aria-hidden="true">
          <div className="auth-preview-top">
            <span className="auth-preview-icon">✳</span>
            <span className="auth-preview-label">INTERVIEW INSIGHTS</span>
            <span className="auth-preview-status">Ready</span>
          </div>
          <div className="auth-preview-title">Your progress, at a glance</div>
          <div className="auth-preview-chart">
            <span style={{ height: '38%' }} />
            <span style={{ height: '56%' }} />
            <span style={{ height: '47%' }} />
            <span style={{ height: '72%' }} />
            <span style={{ height: '62%' }} />
            <span style={{ height: '88%' }} />
            <span style={{ height: '76%' }} />
          </div>
          <div className="auth-preview-footer">
            <span>Confidence</span>
            <strong>Growing every time</strong>
          </div>
        </div>
      </div>

      <div className="auth-story-footer">
        <span>Thoughtful preparation. Better conversations.</span>
        <span>© {new Date().getFullYear()} Job Pilot</span>
      </div>
    </section>

    <section className="auth-panel">
      <div className="auth-mobile-brand">
        <AuthBrandMark />
        <span>Job Pilot</span>
      </div>

      <div className="auth-form-wrap">
        <header className="auth-heading">
          <span className="auth-eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
        {children}
        <div className="auth-form-footer">{footer}</div>
      </div>
      <div className="auth-panel-legal">A little preparation goes a long way.</div>
    </section>
  </main>
);

export default AuthLayout;
