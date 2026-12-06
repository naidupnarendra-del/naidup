import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  Mail,
  RefreshCw,
  User,
} from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { emailSignUpSchema, onboardingSchema } from '@/src/validations/schemas';
import {
  createBusinessWorkspace,
  reloadCurrentUserAndToken,
  resendVerificationEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '@/src/services/auth';
import { loadDemoDataForBusiness } from '@/src/services/settings';
import { extractErrorMessage } from '@/src/services/firebase';
import { useAuth } from '@/src/hooks/useAuth';
import { useToast } from '@/src/components/common/ToastProvider';

type EmailSignUpValues = {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
};

type OnboardingFormValues = {
  fullName: string;
  businessName: string;
  phone?: string;
};

export default function RegisterPage() {
  const { authReady, user, business, refreshWorkspace, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [seedDemo, setSeedDemo] = useState(false);
  const [signingInGoogle, setSigningInGoogle] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const signUpForm = useForm<EmailSignUpValues>({
    resolver: zodResolver(emailSignUpSchema),
    defaultValues: {
      fullName: '',
      email: '',
      password: '',
      confirmPassword: '',
    },
  });

  const onboardingForm = useForm<OnboardingFormValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      fullName: '',
      businessName: '',
      phone: '',
    },
  });

  useEffect(() => {
    if (!authReady) return;
    if (business && user?.emailVerified) {
      navigate('/dashboard', { replace: true });
      return;
    }
    if (user?.displayName) {
      onboardingForm.setValue('fullName', user.displayName);
    }
  }, [authReady, user, business, navigate, onboardingForm]);

  const handleEmailSignUp = async (values: EmailSignUpValues) => {
    setServerError(null);
    try {
      await signUpWithEmail({
        email: values.email,
        password: values.password,
        fullName: values.fullName,
      });
      await refreshWorkspace();
      showToast(
        'info',
        `Account created! Verification email sent to ${values.email}. Please verify to continue.`
      );
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Could not create your account.'));
    }
  };

  const handleGoogleConnect = async () => {
    setServerError(null);
    setSigningInGoogle(true);
    try {
      const signedUser = await signInWithGoogle();
      const ws = await refreshWorkspace();
      if (ws.hasBusiness) {
        showToast('success', 'Welcome back! Redirecting to your business dashboard.');
        navigate('/dashboard');
        return;
      }
      if (signedUser.displayName) {
        onboardingForm.setValue('fullName', signedUser.displayName);
      }
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Google Sign-In failed.'));
    } finally {
      setSigningInGoogle(false);
    }
  };

  const handleCheckVerified = async () => {
    setServerError(null);
    setCheckingVerify(true);
    try {
      const verified = await reloadCurrentUserAndToken();
      if (!verified) {
        setServerError(
          'Email is not verified yet. Open the verification link sent to your inbox, then click Continue.'
        );
        return;
      }
      const ws = await refreshWorkspace();
      if (ws.hasBusiness) {
        showToast('success', 'Email verified! Opening your dashboard.');
        navigate('/dashboard');
      } else {
        showToast('success', 'Email verified! Complete your business setup below.');
      }
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Unable to verify status right now.'));
    } finally {
      setCheckingVerify(false);
    }
  };

  const handleResendVerification = async () => {
    setServerError(null);
    setResendingEmail(true);
    try {
      await resendVerificationEmail();
      showToast('success', `Verification email re-sent to ${user?.email}.`);
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Failed to resend verification email.'));
    } finally {
      setResendingEmail(false);
    }
  };

  const onOnboardingSubmit = async (values: OnboardingFormValues) => {
    setServerError(null);
    try {
      const created = await createBusinessWorkspace({
        fullName: values.fullName,
        businessName: values.businessName,
        phone: values.phone || '',
      });

      if (seedDemo) {
        await loadDemoDataForBusiness(created.business.id);
      }

      await refreshWorkspace();
      showToast('success', 'Business workspace created on Firebase.');
      navigate('/dashboard');
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Could not create business workspace.'));
    }
  };

  const titleText = !user
    ? 'Create your Stockify account'
    : !user.emailVerified
    ? 'Verify your email address'
    : 'Set up your Stockify business';

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-lg flex flex-col items-center">
        <Link to="/" className="mb-5">
          <BrandLogo />
        </Link>
        <h1 className="font-display text-2xl font-bold text-[#14213D] text-center">{titleText}</h1>
        <p className="mt-1.5 text-sm text-[#64748B] text-center">
          Digital inventory, GST invoicing, and real-time Cloud Firestore ledger.
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-lg">
        <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-5">
          {serverError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#DC2626]">
              {serverError}
            </div>
          )}

          {/* Step 1: Sign up with Email/Password OR Google */}
          {!user ? (
            <div className="space-y-4">
              <form
                onSubmit={signUpForm.handleSubmit(handleEmailSignUp)}
                className="space-y-3.5"
                noValidate
              >
                <div>
                  <label className="block text-sm font-medium text-[#1E293B] mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      autoComplete="name"
                      placeholder="e.g. Aarav Mehta"
                      {...signUpForm.register('fullName')}
                      className="w-full rounded-lg border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  {signUpForm.formState.errors.fullName && (
                    <p className="mt-1 text-xs text-[#DC2626]">
                      {signUpForm.formState.errors.fullName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-[#1E293B] mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      autoComplete="email"
                      placeholder="owner@yourstore.in"
                      {...signUpForm.register('email')}
                      className="w-full rounded-lg border border-slate-300 pl-10 pr-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  {signUpForm.formState.errors.email && (
                    <p className="mt-1 text-xs text-[#DC2626]">
                      {signUpForm.formState.errors.email.message}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-[#1E293B] mb-1">Password</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Min 6 characters"
                        {...signUpForm.register('password')}
                        className="w-full rounded-lg border border-slate-300 pl-9 pr-9 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((s) => !s)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#14213D]"
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {signUpForm.formState.errors.password && (
                      <p className="mt-1 text-xs text-[#DC2626]">
                        {signUpForm.formState.errors.password.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-[#1E293B] mb-1">
                      Confirm Password
                    </label>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      placeholder="Re-enter password"
                      {...signUpForm.register('confirmPassword')}
                      className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                    />
                    {signUpForm.formState.errors.confirmPassword && (
                      <p className="mt-1 text-xs text-[#DC2626]">
                        {signUpForm.formState.errors.confirmPassword.message}
                      </p>
                    )}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={signUpForm.formState.isSubmitting || signingInGoogle}
                  className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60 transition-colors"
                >
                  {signUpForm.formState.isSubmitting
                    ? 'Creating Account...'
                    : 'Sign Up with Email'}
                </button>
              </form>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200" />
                <span className="mx-3 shrink text-xs font-medium text-[#64748B]">or</span>
                <div className="flex-grow border-t border-slate-200" />
              </div>

              <button
                type="button"
                disabled={signingInGoogle || signUpForm.formState.isSubmitting}
                onClick={() => void handleGoogleConnect()}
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
                <span>{signingInGoogle ? 'Signing in...' : 'Continue with Google'}</span>
              </button>
            </div>
          ) : !user.emailVerified ? (
            /* Step 2: Email Verification Gate for Email/Password Accounts */
            <div className="space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#14213D]">
                  <Mail className="w-4 h-4 text-[#D97706] shrink-0" />
                  <span>Verification email sent</span>
                </div>
                <p className="text-xs text-[#1E293B] leading-relaxed">
                  We sent a verification link to{' '}
                  <strong className="font-semibold">{user.email}</strong>. Open the link in your
                  inbox (check spam if needed), then click <strong>I&apos;ve Verified — Continue</strong>{' '}
                  to unlock your workspace.
                </p>
              </div>

              <button
                type="button"
                disabled={checkingVerify}
                onClick={() => void handleCheckVerified()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#14213D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2F56] disabled:opacity-60"
              >
                <RefreshCw className={`w-4 h-4 ${checkingVerify ? 'animate-spin' : ''}`} />
                {checkingVerify ? 'Checking Verification...' : "I've Verified — Continue"}
              </button>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  disabled={resendingEmail}
                  onClick={() => void handleResendVerification()}
                  className="text-xs font-semibold text-[#2563EB] hover:underline disabled:opacity-60"
                >
                  {resendingEmail ? 'Sending...' : 'Resend Verification Email'}
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#14213D]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Use another account
                </button>
              </div>
            </div>
          ) : (
            /* Step 3: Business Onboarding */
            <form
              onSubmit={onboardingForm.handleSubmit(onOnboardingSubmit)}
              className="space-y-4"
              noValidate
            >
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-emerald-900 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                  <span className="truncate">Verified: {user.email}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#14213D] shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Switch
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1E293B] mb-1">Owner Full Name</label>
                <input
                  type="text"
                  placeholder="e.g. Aarav Mehta"
                  {...onboardingForm.register('fullName')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                />
                {onboardingForm.formState.errors.fullName && (
                  <p className="mt-1 text-xs text-[#DC2626]">
                    {onboardingForm.formState.errors.fullName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1E293B] mb-1">
                  Business / Store Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Mehta Traders Pvt Ltd"
                  {...onboardingForm.register('businessName')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                />
                {onboardingForm.formState.errors.businessName && (
                  <p className="mt-1 text-xs text-[#DC2626]">
                    {onboardingForm.formState.errors.businessName.message}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-[#1E293B] mb-1">Phone Number</label>
                <input
                  type="tel"
                  placeholder="+91 98765 43210"
                  {...onboardingForm.register('phone')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#2563EB]"
                />
                {onboardingForm.formState.errors.phone && (
                  <p className="mt-1 text-xs text-[#DC2626]">
                    {onboardingForm.formState.errors.phone.message}
                  </p>
                )}
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 text-xs text-[#1E293B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={seedDemo}
                  onChange={(e) => setSeedDemo(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#2563EB]"
                />
                <span>
                  Pre-load 15 Indian business sample products, categories, suppliers, and customers
                  (marked separately as demo data so you can explore immediately).
                </span>
              </label>

              <button
                type="submit"
                disabled={onboardingForm.formState.isSubmitting}
                className="w-full rounded-lg bg-[#14213D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2F56] disabled:opacity-60 transition-colors"
              >
                {onboardingForm.formState.isSubmitting
                  ? 'Creating Business Workspace...'
                  : 'Launch Business Workspace'}
              </button>
            </form>
          )}

          <div className="pt-4 border-t border-slate-200 text-center text-sm text-[#64748B]">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-[#2563EB] hover:underline">
              Sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
