import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRight, Eye, EyeOff, Mail, Lock } from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { loginSchema } from '@/src/validations/schemas';
import { signInWithEmail, signInWithGoogle } from '@/src/services/auth';
import { extractErrorMessage } from '@/src/services/firebase';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';

type LoginFormValues = {
  email: string;
  password: string;
};

export default function LoginPage() {
  const { authReady, user, needsEmailVerification, needsOnboarding, business, refreshWorkspace } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  useEffect(() => {
    if (!authReady || !user) return;
    if (business && user.emailVerified) {
      navigate('/dashboard', { replace: true });
    } else if (needsEmailVerification || needsOnboarding) {
      navigate('/register', { replace: true });
    }
  }, [authReady, user, business, needsEmailVerification, needsOnboarding, navigate]);

  const onEmailSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      await signInWithEmail(values.email, values.password);
      const ws = await refreshWorkspace();
      if (ws.needsEmailVerification) {
        showToast('info', 'Please verify your email address to access your workspace.');
        navigate('/register');
      } else if (ws.hasBusiness) {
        showToast('success', 'Signed in to Stockify.');
        navigate('/dashboard');
      } else {
        showToast('info', 'Signed in! Complete your business profile to continue.');
        navigate('/register');
      }
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Unable to sign in.'));
    }
  };

  const handleGoogleSignIn = async () => {
    setServerError(null);
    setSigningInGoogle(true);
    try {
      await signInWithGoogle();
      const ws = await refreshWorkspace();
      if (ws.hasBusiness) {
        showToast('success', 'Signed in to Stockify.');
        navigate('/dashboard');
      } else {
        showToast('info', 'Google account verified. Complete your business profile to continue.');
        navigate('/register');
      }
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Google Sign-In failed or was cancelled.'));
    } finally {
      setSigningInGoogle(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md flex flex-col items-center">
        <Link to="/" className="mb-6">
          <BrandLogo />
        </Link>
        <h1 className="font-display text-2xl font-bold text-[#14213D] text-center">
          Sign in to Stockify
        </h1>
        <p className="mt-1.5 text-sm text-[#64748B] text-center">
          Manage Stock. Track Sales. Grow Smarter.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
          {serverError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#DC2626]">
              {serverError}
            </div>
          )}

          {/* Email & Password Form */}
          <form onSubmit={handleSubmit(onEmailSubmit)} className="space-y-4" noValidate>
            <div>
              <label className="block text-sm font-medium text-[#1E293B] mb-1">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  autoComplete="email"
                  placeholder="you@yourstore.in"
                  {...register('email')}
                  className="w-full rounded-lg border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                />
              </div>
              {errors.email && <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-sm font-medium text-[#1E293B]">Password</label>
                <Link to="/reset-password" className="text-xs font-medium text-[#2563EB] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register('password')}
                  className="w-full rounded-lg border border-slate-300 pl-10 pr-10 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#14213D]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {errors.password && <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={isSubmitting || signingInGoogle}
              className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
            >
              {isSubmitting ? 'Signing in...' : 'Sign In with Email'}
            </button>
          </form>

          <div className="relative flex items-center py-1">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 shrink text-xs font-medium text-[#64748B]">or</span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            disabled={signingInGoogle || isSubmitting}
            onClick={() => void handleGoogleSignIn()}
            className="w-full inline-flex items-center justify-center gap-3 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-[#14213D] hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{signingInGoogle ? 'Connecting with Google...' : 'Continue with Google'}</span>
          </button>

          <div className="pt-4 border-t border-slate-200 flex items-center justify-between text-xs text-[#64748B]">
            <Link to="/setup-guide" className="hover:text-[#14213D] font-medium">
              Firebase &amp; Vercel Guide
            </Link>
            <Link to="/register" className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:underline">
              Create account
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
