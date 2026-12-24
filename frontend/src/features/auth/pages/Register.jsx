import { useState } from "react";
import { useNavigate, Link } from "react-router"
import { useAuth } from "../hooks/useAuth";
import AuthLayout from "../components/AuthLayout";


const Register = () => {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { loading, handleRegister } = useAuth();
  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      await handleRegister({ username, email, password });
      navigate("/");
    }
    catch (err) {
      setError(
        err.response?.data?.message || "Registration failed"
      );
    }
    finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      <AuthLayout
        eyebrow="GET STARTED"
        title="Create your account"
        description="Set yourself up for more confident interviews and useful feedback."
        footer={<>Already have an account? <Link to="/">Sign in</Link></>}
      >
        {error && <div className="auth-error" role="alert">{error}</div>}
        <form className="auth-form" onSubmit={handleSubmit} aria-busy={isSubmitting}>
          <div className="auth-field">
            <label htmlFor="register-username">Your name</label>
            <input
              id="register-username"
              type="text"
              name="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="How should we address you?"
              autoComplete="name"
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="register-email">Email address</label>
            <input
              id="register-email"
              type="email"
              name="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </div>

          <div className="auth-field">
            <label htmlFor="register-password">Password</label>
            <input
              id="register-password"
              type="password"
              name="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a password"
              autoComplete="new-password"
              required
            />
          </div>

          <button className="auth-submit" type="submit" disabled={loading || isSubmitting}>
            {isSubmitting ? (
              <>
                <span className="auth-button-spinner" aria-hidden="true" />
                Creating account...
              </>
            ) : (
              <>
                Create account
                <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
                  <path d="M4 10h12M10 4l6 6-6 6" />
                </svg>
              </>
            )}
          </button>
        </form>
      </AuthLayout>
      {isSubmitting && (
        <div className="auth-loading-overlay" role="status" aria-live="polite">
          <div className="auth-loading-card">
            <span className="auth-loading-spinner" aria-hidden="true" />
            <strong>Creating your account</strong>
            <span>Please wait while we get everything ready.</span>
          </div>
        </div>
      )}
    </>
  )
}

export default Register
