import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sun, Moon, Sparkles, ArrowRight, Download } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { useOffline } from '../../context/OfflineContext';
import { ApiError } from '../../api/client';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { PasswordInput } from '../../components/ui/PasswordInput';
import { AppLogo } from '../../components/ui/AppLogo';
import { LedgerHeroAnimation } from './LedgerHeroAnimation';
import {
  COMMON_TIMEZONES,
  countLetters,
  hasWhitespace,
  normalizeName,
  validateEmail,
  validateName,
  validateNewPassword,
} from '../../utils/validation';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [currency, setCurrency] = useState('NGN');
  const [timezone, setTimezone] = useState(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch {
      return 'UTC';
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [lockCountdown, setLockCountdown] = useState(0);

  const { login, register, enterDemo } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { canInstall, isIosInstallable, triggerInstall } = useOffline();
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    if (lockCountdown <= 0) return;
    const t = setInterval(() => setLockCountdown((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [lockCountdown]);

  const clearFieldError = (field: string) => {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  /** Prevents space keystrokes on strict no-space fields (email, password, timezone). */
  const blockSpaceKey = (field: string) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === ' ') {
      e.preventDefault();
      setFieldErrors((prev) => ({ ...prev, [field]: 'Spaces are not allowed here' }));
    }
  };

  /** Allows a space on name fields only after at least 3 letters have been typed (e.g. "Ada Obi", not "A b c"). */
  const guardNameSpaceKey = (field: string, currentValue: string) => (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === ' ') {
      const firstSegment = currentValue.trimStart().split(' ')[0] ?? '';
      if (countLetters(firstSegment) < 3) {
        e.preventDefault();
        setFieldErrors((prev) => ({
          ...prev,
          [field]: 'Type at least 3 letters before adding a space (e.g. Ada Obi)',
        }));
      }
    }
  };

  const validateClient = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    const emailErr = validateEmail(email);
    if (emailErr) errors.email = emailErr;

    if (mode === 'login') {
      if (!password) errors.password = 'Password is required';
      else if (hasWhitespace(password)) errors.password = 'Password must not contain spaces';
    } else {
      const bizErr = validateName(businessName, 'Business name');
      if (bizErr) errors.businessName = bizErr;

      const ownerErr = validateName(ownerName, 'Owner name');
      if (ownerErr) errors.ownerName = ownerErr;

      if (hasWhitespace(timezone)) errors.timezone = 'Time zone must not contain spaces';

      const pwErr = validateNewPassword(password, email);
      if (pwErr) errors.password = pwErr;

      if (password !== confirmPassword) {
        errors.confirmPassword = 'Passwords do not match';
      }
    }
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError(null);

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    try {
      if (mode === 'login') {
        await login(email, password);
        toast.success('Welcome back', 'Signed in to Inventory App.');
      } else {
        await register({
          businessName: normalizeName(businessName),
          currency: currency.toUpperCase(),
          timezone: timezone || 'UTC',
          ownerName: normalizeName(ownerName),
          email,
          password,
        });
        toast.success('Business created', 'Your Inventory App workspace is ready.');
      }
      navigate('/');
    } catch (err) {
      if (err instanceof ApiError) {
        if (mode === 'register' && err.status === 403) {
          setBannerError('Public registration is currently disabled on this server. Contact your administrator.');
        } else {
          setBannerError(err.message);
        }
        if (err.errors) setFieldErrors(err.errors);
        if (err.status === 429 && err.retryAfterSeconds) {
          setLockCountdown(err.retryAfterSeconds);
        }
      } else {
        setBannerError('Something went wrong. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemo = async () => {
    await enterDemo('OWNER');
    toast.info('Interactive Demo Active', 'Explore all features or switch roles in the top banner.');
    navigate('/');
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#f3f7f5] dark:bg-[#060f0c]">
      {/* Left animated landing showcase */}
      <div className="hidden lg:flex lg:col-span-6 xl:col-span-6 relative overflow-hidden bg-gradient-to-br from-[#04241b] via-[#093d2f] to-[#062b21] text-white p-10 xl:p-12 flex-col justify-between">
        {/* Architectural ledger grid & ambient glows */}
        <div
          className="absolute inset-0 opacity-[0.07] pointer-events-none"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        {/* Bespoke editorial storehouse & leather ledger photography with Ken Burns motion */}
        <img
          src="/images/login-hero.jpg"
          alt=""
          aria-hidden="true"
          className="animate-ken-burns absolute inset-0 w-full h-full object-cover object-right opacity-55 pointer-events-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(125deg, rgba(4, 30, 23, 0.94) 0%, rgba(7, 49, 38, 0.78) 52%, rgba(4, 24, 18, 0.72) 100%)',
          }}
        />
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 18%, #34d399 0, transparent 42%), radial-gradient(circle at 85% 82%, #e2a93b 0, transparent 38%)',
          }}
        />

        {/* Brand header */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AppLogo size="lg" />
            <div>
              <p className="text-lg font-extrabold tracking-tight text-white">Inventory App</p>
              <p className="text-xs text-forest-200/80">Smart Stock &amp; Accounting Ledger</p>
            </div>
          </div>
        </div>

        {/* Animated Ledger & Stocks Showcase */}
        <div className="relative z-10 my-6 space-y-5">
          <div className="space-y-2 max-w-xl mx-auto">
            <h1 className="text-3xl xl:text-4xl font-extrabold leading-tight tracking-tight">
              Every unit tracked.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-300 via-forest-200 to-gold-200">
                Every ledger entry live.
              </span>
            </h1>
            <p className="text-xs xl:text-sm text-forest-100/80 leading-relaxed">
              Watch stock levels, purchases, sales, and immutable audit entries stay perfectly synchronized in real time.
            </p>
          </div>

          <LedgerHeroAnimation />
        </div>

        <p className="relative z-10 text-xs text-forest-200/70">
          Inventory App · Real-Time Stock Ledger, Sales Counter, AI Business Analysis &amp; Branded PDFs
        </p>
      </div>

      {/* Right form panel */}
      <div className="lg:col-span-6 xl:col-span-6 flex flex-col justify-center p-4 sm:p-10 relative">
        {/* Desktop floating top-right controls */}
        <div className="hidden lg:flex absolute top-5 right-5 items-center gap-2">
          {(canInstall || isIosInstallable) && (
            <button
              type="button"
              onClick={() => void triggerInstall()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-forest-500/40 bg-forest-700 hover:bg-forest-600 text-xs font-bold text-white transition-all shadow-sm"
            >
              <Download className="w-3.5 h-3.5 text-gold-300" />
              Install App
            </button>
          )}
          <button
            type="button"
            onClick={toggleTheme}
            className="flex items-center gap-2 px-3 py-2 rounded-xl border border-[#d4e1da] dark:border-[#1c352b] bg-white dark:bg-[#0c1a15] text-xs font-semibold text-[#294036] dark:text-[#c7ded4] hover:border-forest-500 transition-all shadow-sm"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-gold-400" /> : <Moon className="w-4 h-4 text-forest-700" />}
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>

        <div className="w-full max-w-md mx-auto">
          {/* Mobile non-overlapping header row */}
          <div className="lg:hidden flex items-center justify-between gap-2 mb-5">
            <div className="flex items-center gap-2.5 min-w-0">
              <AppLogo size="md" />
              <div className="min-w-0">
                <span className="text-base font-extrabold text-[#102019] dark:text-white block leading-tight truncate">
                  Inventory App
                </span>
                <span className="text-[11px] text-[#5d7469] dark:text-[#8ba89c] block truncate">
                  Smart Stock &amp; Ledger
                </span>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {(canInstall || isIosInstallable) && (
                <button
                  type="button"
                  onClick={() => void triggerInstall()}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-forest-700 hover:bg-forest-600 text-[11px] font-bold text-white shadow-sm"
                >
                  <Download className="w-3.5 h-3.5 text-gold-300" />
                  Install
                </button>
              )}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle light and dark theme"
                className="p-2 rounded-xl border border-[#d4e1da] dark:border-[#1c352b] bg-white dark:bg-[#0c1a15] text-[#294036] dark:text-[#c7ded4] shadow-sm"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4 text-gold-400" /> : <Moon className="w-4 h-4 text-forest-700" />}
              </button>
            </div>
          </div>

          <div className="card-surface animate-scale-in p-5 sm:p-8 shadow-xl shadow-forest-950/5 dark:shadow-black/30">
            {/* Mode tabs */}
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#e9f1ed] dark:bg-[#11221b] mb-6">
              {(['login', 'register'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setMode(tab);
                    setBannerError(null);
                    setFieldErrors({});
                    setLockCountdown(0);
                  }}
                  className={`py-2 text-xs font-bold rounded-lg transition-all ${
                    mode === tab
                      ? 'bg-white dark:bg-forest-700 text-forest-800 dark:text-white shadow-sm'
                      : 'text-[#546d62] dark:text-[#8ba89c] hover:text-[#102019] dark:hover:text-white'
                  }`}
                >
                  {tab === 'login' ? 'Sign In' : 'Register Business'}
                </button>
              ))}
            </div>

            <div className="mb-5">
              <h2 className="text-xl font-extrabold text-[#102019] dark:text-white">
                {mode === 'login' ? 'Sign in to Inventory App' : 'Create your business account'}
              </h2>
              <p className="text-xs text-[#5d7469] dark:text-[#8ba89c] mt-1">
                {mode === 'login'
                  ? 'Enter your email and password (no spaces).'
                  : 'Names must start with at least 3 letters before any space (e.g. Tariere Ebiware, Preye Owei).'}
              </p>
            </div>

            {bannerError && (
              <div className="mb-5 p-3.5 rounded-xl bg-terracotta-50 dark:bg-red-950/50 border border-terracotta-500/30 text-xs font-medium text-terracotta-700 dark:text-red-300">
                <p>{bannerError}</p>
                {lockCountdown > 0 && (
                  <p className="mt-1 font-mono font-bold">Retry available in {lockCountdown}s</p>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              {mode === 'register' && (
                <>
                  <Input
                    label="Business Name"
                    placeholder="Pereowei Mart"
                    value={businessName}
                    onKeyDown={guardNameSpaceKey('businessName', businessName)}
                    onChange={(e) => {
                      setBusinessName(e.target.value);
                      clearFieldError('businessName');
                    }}
                    error={fieldErrors.businessName}
                    hint="At least 3 letters before any space (e.g. Pereowei Mart)"
                    required
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Select
                      label="Currency"
                      value={currency}
                      onChange={(e) => {
                        setCurrency(e.target.value);
                        clearFieldError('currency');
                      }}
                      error={fieldErrors.currency}
                      disabled
                    >
                      <option value="NGN">NGN (₦) — Nigerian Naira</option>
                    </Select>
                    <div>
                      <Input
                        label="Time Zone"
                        list="iana-timezones"
                        placeholder="UTC"
                        value={timezone}
                        onKeyDown={blockSpaceKey('timezone')}
                        onChange={(e) => {
                          setTimezone(e.target.value);
                          clearFieldError('timezone');
                        }}
                        error={fieldErrors.timezone}
                      />
                      <datalist id="iana-timezones">
                        {COMMON_TIMEZONES.map((tz) => (
                          <option key={tz} value={tz} />
                        ))}
                      </datalist>
                    </div>
                  </div>
                  <Input
                    label="Owner Full Name"
                    placeholder="Tariere Ebiware"
                    value={ownerName}
                    onKeyDown={guardNameSpaceKey('ownerName', ownerName)}
                    onChange={(e) => {
                      setOwnerName(e.target.value);
                      clearFieldError('ownerName');
                    }}
                    error={fieldErrors.ownerName}
                    hint="At least 3 letters before any space (e.g. Tariere Ebiware)"
                    required
                  />
                </>
              )}

              <Input
                label="Email Address"
                type="email"
                autoComplete="email"
                placeholder="tariere@pereoweimart.ng"
                value={email}
                onKeyDown={blockSpaceKey('email')}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearFieldError('email');
                  if (lockCountdown > 0) setLockCountdown(0);
                }}
                error={fieldErrors.email}
                required
              />

              <PasswordInput
                label="Password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'register' ? '8–72 characters, no spaces' : '••••••••'}
                value={password}
                onKeyDown={blockSpaceKey('password')}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearFieldError('password');
                }}
                error={fieldErrors.password}
                required
              />

              {mode === 'register' && (
                <PasswordInput
                  label="Confirm Password"
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onKeyDown={blockSpaceKey('confirmPassword')}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearFieldError('confirmPassword');
                  }}
                  error={
                    fieldErrors.confirmPassword ||
                    (confirmPassword.length > 0 && confirmPassword !== password ? 'Passwords do not match' : undefined)
                  }
                  required
                />
              )}

              <Button
                type="submit"
                loading={submitting}
                disabled={mode === 'login' && lockCountdown > 0}
                className="w-full shimmer-cta"
                size="lg"
              >
                {mode === 'login' ? 'Sign In' : 'Create Business & Sign In'}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[#e2ece7] dark:border-[#1d362c]" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
                <span className="px-3 bg-white dark:bg-[#0c1a15] text-[#6d857a]">or explore instantly</span>
              </div>
            </div>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="w-full"
              onClick={handleDemo}
              icon={<Sparkles className="w-4 h-4 text-gold-500" />}
            >
              Launch Interactive Demo
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
