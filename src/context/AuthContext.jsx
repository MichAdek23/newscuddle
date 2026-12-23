import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi, getStoredSession } from '../services/api';

const AuthContext = createContext(null);

const STORAGE_KEY = 'newscuddle_auth_session';
const PENDING_EMAIL_KEY = 'newscuddle_pending_email';
const OTP_PURPOSE_KEY = 'newscuddle_otp_purpose';
const VERIFIED_OTP_KEY = 'newscuddle_verified_otp';
const AUTH_REDIRECT_KEY = 'newscuddle_auth_redirect';

function persistSession(payload, remember = true) {
  const serialized = JSON.stringify(payload);
  if (remember) {
    localStorage.setItem(STORAGE_KEY, serialized);
    sessionStorage.removeItem(STORAGE_KEY);
  } else {
    sessionStorage.setItem(STORAGE_KEY, serialized);
    localStorage.removeItem(STORAGE_KEY);
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    const saved = getStoredSession();
    return saved?.user || null;
  });

  const [token, setToken] = useState(() => {
    const saved = getStoredSession();
    return saved?.token || null;
  });

  const [pendingEmail, setPendingEmailState] = useState(() => {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) || '';
  });

  const [otpPurpose, setOtpPurposeState] = useState(() => {
    return sessionStorage.getItem(OTP_PURPOSE_KEY); // 'account_verification' | 'password_reset'
  });

  const [verifiedOtpCode, setVerifiedOtpCodeState] = useState(() => {
    return sessionStorage.getItem(VERIFIED_OTP_KEY) || '';
  });

  const setPendingEmail = (email) => {
    setPendingEmailState(email);
    if (email) {
      sessionStorage.setItem(PENDING_EMAIL_KEY, email);
    } else {
      sessionStorage.removeItem(PENDING_EMAIL_KEY);
    }
  };

  const setOtpPurpose = (purpose) => {
    setOtpPurposeState(purpose);
    if (purpose) {
      sessionStorage.setItem(OTP_PURPOSE_KEY, purpose);
    } else {
      sessionStorage.removeItem(OTP_PURPOSE_KEY);
    }
  };

  const setVerifiedOtpCode = (code) => {
    setVerifiedOtpCodeState(code);
    if (code) {
      sessionStorage.setItem(VERIFIED_OTP_KEY, code);
    } else {
      sessionStorage.removeItem(VERIFIED_OTP_KEY);
    }
  };

  const [isLoading, setIsLoading] = useState(false);
  const [alert, setAlert] = useState(null); // { type: 'error' | 'success', message: '' }
  const [authPrompt, setAuthPrompt] = useState(null); // { action: string, returnTo: string }

  const openAuthPrompt = useCallback((action = 'participate on NewsCuddle', returnTo) => {
    const fallbackPath =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/';
    const target = returnTo || (fallbackPath.startsWith('/login') || fallbackPath.startsWith('/signup') || fallbackPath.startsWith('/register') ? '/' : fallbackPath);
    try {
      sessionStorage.setItem(AUTH_REDIRECT_KEY, target);
    } catch (_) {}
    setAuthPrompt({ action, returnTo: target });
  }, []);

  const closeAuthPrompt = useCallback(() => {
    setAuthPrompt(null);
  }, []);

  const requireAuth = useCallback(
    (action = 'continue', returnTo) => {
      if (user) return true;
      openAuthPrompt(action, returnTo);
      return false;
    },
    [user, openAuthPrompt]
  );

  const setPostAuthRedirect = useCallback((path) => {
    try {
      if (path && !path.startsWith('/login') && !path.startsWith('/signup') && !path.startsWith('/register')) {
        sessionStorage.setItem(AUTH_REDIRECT_KEY, path);
      }
    } catch (_) {}
  }, []);

  const consumePostAuthRedirect = useCallback(() => {
    try {
      const saved = sessionStorage.getItem(AUTH_REDIRECT_KEY);
      sessionStorage.removeItem(AUTH_REDIRECT_KEY);
      return saved || '';
    } catch (_) {
      return '';
    }
  }, []);

  // Refresh user state from MongoDB when a session exists on boot
  useEffect(() => {
    const saved = getStoredSession();
    if (!saved?.user || !saved?.token) return;
    let isMounted = true;
    authApi
      .getMe()
      .then((res) => {
        if (!isMounted || !res?.success || !res?.user) return;
        setUser(res.user);
        const remember = Boolean(localStorage.getItem(STORAGE_KEY));
        persistSession({ user: res.user, token: saved.token }, remember);
      })
      .catch(() => {
        // Keep cached session if offline
      });
    return () => {
      isMounted = false;
    };
  }, []);

  const showAlert = useCallback((message, type = 'error') => {
    setAlert({ type, message });
    setTimeout(() => {
      setAlert(null);
    }, 6000);
  }, []);

  const clearAlert = useCallback(() => setAlert(null), []);

  // Authenticate user with Go + MongoDB Atlas
  const login = async (email, password, rememberMe = true) => {
    setIsLoading(true);
    clearAlert();
    try {
      if (!email || !password) {
        throw new Error('Please enter both email and password.');
      }

      const data = await authApi.login({ email, password });

      // If user is not verified, require OTP verification before accessing app
      if (data.requiresVerification) {
        const userEmail = data.email || email;
        setPendingEmail(userEmail);
        setOtpPurpose('account_verification');
        showAlert(data.message || 'Please verify your account with the OTP sent to your email.', 'error');
        return { requiresVerification: true, email: userEmail };
      }

      // User is verified: initialize session
      setUser(data.user);
      setToken(data.token);
      persistSession({ user: data.user, token: data.token }, rememberMe);
      showAlert('Signed in successfully!', 'success');
      return { success: true };
    } catch (err) {
      showAlert(err.message, 'error');
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  };

  // Register new user: strictly requires OTP verification before dashboard access
  const register = async (userData) => {
    setIsLoading(true);
    clearAlert();
    try {
      const { firstName, lastName, username, email, password, confirmPassword, agreeTerms } = userData;

      if (!firstName || !lastName || !username || !email || !password) {
        throw new Error('Please fill in all required fields.');
      }
      if (!agreeTerms) {
        throw new Error('You must accept the Terms of Service & Privacy Policy to create an account.');
      }
      if (password !== confirmPassword) {
        throw new Error('Passwords do not match.');
      }

      const data = await authApi.register({
        firstName,
        lastName,
        username,
        email,
        password,
        confirmPassword,
      });

      if (data.token && data.user && !data.requiresVerification) {
        setUser(data.user);
        setToken(data.token);
        persistSession({ user: data.user, token: data.token }, true);
        showAlert(data.message || 'Account created! Welcome to NewsCuddle.', 'success');
        return { success: true };
      }

      // Account created -> save pending email and switch to OTP verification
      const userEmail = data.email || email;
      setPendingEmail(userEmail);
      setOtpPurpose('account_verification');
      showAlert(data.message || 'Account created! Enter the 6-digit OTP code sent to your email.', 'success');
      return { requiresVerification: true, email: userEmail };
    } catch (err) {
      showAlert(err.message, 'error');
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  };

  // Real-time username availability check against MongoDB
  const checkUsernameAvailability = useCallback(async (username) => {
    const clean = username.replace(/^@/, '').trim();
    if (!clean) return { available: false, message: '' };

    try {
      return await authApi.checkUsername(clean);
    } catch (_) {
      return { available: false, valid: false, message: 'Server unavailable for username verification' };
    }
  }, []);

  // Password reset request
  const requestPasswordReset = async (email) => {
    setIsLoading(true);
    clearAlert();
    try {
      if (!email) {
        throw new Error('Please enter your email address.');
      }

      const data = await authApi.forgotPassword(email);
      setPendingEmail(email);
      setOtpPurpose('password_reset');
      setVerifiedOtpCode('');
      showAlert(data.message || 'A 6-digit verification code has been sent to your email.', 'success');
      return { success: true };
    } catch (err) {
      showAlert(err.message, 'error');
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  };

  // Verify OTP for either account activation or password reset
  const verifyOtp = async (code, overrideEmail) => {
    setIsLoading(true);
    clearAlert();
    try {
      if (!code || code.length < 6) {
        throw new Error('Please enter a valid 6-digit code.');
      }
      const targetEmail = (overrideEmail || pendingEmail || '').trim();
      if (!targetEmail) {
        throw new Error('Please enter the email address associated with your account.');
      }
      if (overrideEmail && overrideEmail !== pendingEmail) {
        setPendingEmail(targetEmail);
      }

      const activePurpose = otpPurpose || 'account_verification';
      const data = await authApi.verifyOtp({
        email: targetEmail,
        code,
        type: activePurpose,
      });

      // Flow 1: Account verification completed -> User is now verified and gets access to application
      if (activePurpose === 'account_verification') {
        if (data.user && data.token) {
          setUser(data.user);
          setToken(data.token);
          persistSession({ user: data.user, token: data.token }, true);
        }
        setPendingEmail('');
        setOtpPurpose('');
        setVerifiedOtpCode('');
        showAlert('Account verified successfully! Welcome to NewsCuddle.', 'success');
        return { success: true, verified: true };
      }

      // Flow 2: Password reset OTP verified -> Proceed to set new password
      setVerifiedOtpCode(code);
      showAlert('Code verified! Please enter your new password.', 'success');
      return { success: true, proceedToReset: true };
    } catch (err) {
      showAlert(err.message, 'error');
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  };

  // Resend fresh OTP
  const resendOtp = async (overrideEmail) => {
    const targetEmail = (overrideEmail || pendingEmail || '').trim();
    if (!targetEmail) {
      showAlert('Please enter your email address first.', 'error');
      return false;
    }
    if (overrideEmail && overrideEmail !== pendingEmail) {
      setPendingEmail(targetEmail);
    }
    try {
      const data = await authApi.resendOtp({
        email: targetEmail,
        type: otpPurpose || 'account_verification',
      });
      showAlert(data.message || 'A new verification code has been sent to ' + targetEmail, 'success');
      return true;
    } catch (err) {
      showAlert(err.message, 'error');
      return false;
    }
  };

  // Set new password
  const resetPassword = async (newPassword, confirmPassword, code) => {
    setIsLoading(true);
    clearAlert();
    try {
      if (!pendingEmail) {
        throw new Error('Reset session expired. Please request a new password reset code.');
      }
      if (!newPassword || newPassword.length < 6) {
        throw new Error('Password must be at least 6 characters long.');
      }
      if (newPassword !== confirmPassword) {
        throw new Error('Passwords do not match.');
      }

      const data = await authApi.resetPassword({
        email: pendingEmail,
        code: code || verifiedOtpCode || '',
        newPassword,
      });

      setPendingEmail('');
      setOtpPurpose('');
      setVerifiedOtpCode('');
      showAlert(data.message || 'Password updated successfully! Please log in.', 'success');
      return { success: true };
    } catch (err) {
      showAlert(err.message, 'error');
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  };

  // Sign in or sign up with Google OAuth
  const googleLogin = async (payload) => {
    setIsLoading(true);
    clearAlert();
    try {
      if (!payload) {
        throw new Error('Google credential is required.');
      }
      const data = await authApi.googleAuth(payload);
      if (!data.success || !data.user || !data.token) {
        throw new Error(data.message || 'Google authentication failed.');
      }
      setUser(data.user);
      setToken(data.token);
      persistSession({ user: data.user, token: data.token }, true);
      showAlert(data.message || 'Signed in with Google!', 'success');
      return { success: true, isNewUser: data.isNewUser, user: data.user };
    } catch (err) {
      showAlert(err.message, 'error');
      return { success: false, error: err.message };
    } finally {
      setIsLoading(false);
    }
  };

  // Live user state updater for onboarding steps and profile updates
  const updateUser = (updatedUserOrFields) => {
    setUser((prev) => {
      const merged = typeof updatedUserOrFields === 'function'
        ? updatedUserOrFields(prev)
        : { ...prev, ...updatedUserOrFields };
      try {
        const saved = getStoredSession();
        const remember = Boolean(localStorage.getItem(STORAGE_KEY));
        persistSession({ ...(saved || {}), user: merged }, remember || !sessionStorage.getItem(STORAGE_KEY));
      } catch (_) {}

      // Dispatch global profile synchronization event across all visual components
      try {
        window.dispatchEvent(
          new CustomEvent('newscuddle:user_profile_updated', {
            detail: { user: merged },
          })
        );
      } catch (_) {}

      return merged;
    });
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    setAuthPrompt(null);
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(PENDING_EMAIL_KEY);
    sessionStorage.removeItem(OTP_PURPOSE_KEY);
    sessionStorage.removeItem(VERIFIED_OTP_KEY);
    sessionStorage.removeItem(AUTH_REDIRECT_KEY);
    showAlert('You have been logged out.', 'success');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        isLoading,
        alert,
        showAlert,
        clearAlert,
        authPrompt,
        openAuthPrompt,
        closeAuthPrompt,
        requireAuth,
        setPostAuthRedirect,
        consumePostAuthRedirect,
        pendingEmail,
        setPendingEmail,
        otpPurpose,
        setOtpPurpose,
        login,
        register,
        checkUsernameAvailability,
        requestPasswordReset,
        verifyOtp,
        resendOtp,
        resetPassword,
        googleLogin,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
