import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Mail } from 'lucide-react';
import { BrandLogo } from '@/src/components/common/BrandLogo';
import { resetPasswordSchema } from '@/src/validations/schemas';
import { sendPasswordReset } from '@/src/services/auth';
import { extractErrorMessage } from '@/src/services/firebase';

type ResetValues = {
  email: string;
};

export default function ResetPasswordPage() {
  const [sentEmail, setSentEmail] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    try {
      await sendPasswordReset(values.email);
      setSentEmail(values.email.trim());
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Unable to send password reset email.'));
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4">
      <div className="sm:mx-auto sm:w-full sm:max-w-md flex flex-col items-center">
        <Link to="/" className="mb-6">
          <BrandLogo />
        </Link>
        <h1 className="font-display text-2xl font-bold text-[#14213D]">Reset Password</h1>
        <p className="mt-1.5 text-sm text-[#64748B] text-center">
          Enter your Email/Password account address to receive a Firebase reset link.
        </p>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md bg-white rounded-xl border border-slate-200 p-6 sm:p-8 shadow-sm space-y-4">
        {serverError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-[#DC2626]">
            {serverError}
          </div>
        )}

        {sentEmail ? (
          <div className="space-y-4 text-center">
            <div className="w-11 h-11 rounded-full bg-emerald-50 text-[#16A34A] flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <p className="text-sm text-[#1E293B] leading-relaxed">
              Password reset instructions have been sent to <strong>{sentEmail}</strong>. Check your
              inbox and follow the link to set a new password.
            </p>
            <Link
              to="/login"
              className="block w-full rounded-lg bg-[#14213D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E2F56]"
            >
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {isSubmitting ? 'Sending Reset Link...' : 'Send Password Reset Link'}
            </button>

            <div className="text-center pt-2">
              <Link to="/login" className="text-xs font-semibold text-[#64748B] hover:text-[#14213D]">
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
