import React, { useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Lock, LogIn, UserPlus, X } from 'lucide-react';

/**
 * Branded modal shown when an unauthenticated guest tries to perform an interactive
 * mutation (voting, commenting, following, saving, joining communities, messaging, posting).
 * Reading and browsing remain unrestricted.
 */
export const AuthPromptModal = () => {
  const { authPrompt, closeAuthPrompt, setPostAuthRedirect, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (isAuthenticated && authPrompt) {
      closeAuthPrompt();
    }
  }, [isAuthenticated, authPrompt, closeAuthPrompt]);

  useEffect(() => {
    if (!authPrompt) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeAuthPrompt();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authPrompt, closeAuthPrompt]);

  if (!authPrompt) return null;

  const returnTarget =
    authPrompt.returnTo || `${location.pathname}${location.search}` || '/';

  const handleGoAuth = (path) => {
    setPostAuthRedirect(returnTarget);
    closeAuthPrompt();
    navigate(path, { state: { from: returnTarget } });
  };

  return (
    <div className="onboarding-overlay" onClick={closeAuthPrompt}>
      <div
        className="onboarding-modal-container"
        style={{ maxWidth: '430px', width: '92%' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="onboarding-card auth-prompt-card animate-fade-in">
          <button
            type="button"
            className="auth-prompt-close-btn"
            onClick={closeAuthPrompt}
            aria-label="Close sign in prompt"
          >
            <X size={18} />
          </button>

          <div className="auth-prompt-icon-badge">
            <Lock size={22} color="#008751" />
          </div>

          <h3 className="auth-prompt-title">Join the conversation</h3>
          <p className="auth-prompt-desc">
            Create a free account or sign in to <strong>{authPrompt.action}</strong>. Reading posts, browsing communities, and searching NewsCuddle is always open to everyone.
          </p>

          <div className="auth-prompt-actions">
            <button
              type="button"
              className="btn-primary auth-prompt-btn-primary"
              onClick={() => handleGoAuth('/signup')}
            >
              <UserPlus size={16} />
              <span>Create Account</span>
            </button>

            <button
              type="button"
              className="auth-prompt-btn-secondary"
              onClick={() => handleGoAuth('/login')}
            >
              <LogIn size={16} />
              <span>Log In</span>
            </button>
          </div>

          <button
            type="button"
            className="auth-prompt-guest-dismiss"
            onClick={closeAuthPrompt}
          >
            Continue browsing as guest
          </button>
        </div>
      </div>
    </div>
  );
};

export default AuthPromptModal;
