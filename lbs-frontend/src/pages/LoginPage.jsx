
import { useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';


import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '@/components/ui/card';

import {
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck
} from 'lucide-react';

import campusBackground from '@/assets/jims-campus.jpg';
import jimsLogo from '@/assets/jims-logo.png';

export default function LoginPage() {

  const { login } = useAuth();


  // Form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Interface state
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Prevent duplicate login submissions
  const submissionLock = useRef(false);

  const handleEmailLogin = async (event) => {

    event.preventDefault();

    if (submissionLock.current) {
      return;
    }

    const normalizedEmail =
      email.trim().toLowerCase();

    setError('');

    // Basic client-side validation
    if (!normalizedEmail || !password) {

      setError('Please enter your email and password.');

      return;
    }

    submissionLock.current = true;
    setLoading(true);

    try {

      const success = await login(
        normalizedEmail,
        password
      );

      if (success) {

        setPassword('');
        setShowPassword(false);



      } else {

        setError(
          'Unable to sign in. Check your email and password.'
        );

      }

    } catch {

      // Do not expose internal authentication details
      setError(
        'Unable to sign in. Please try again.'
      );

    } finally {

      submissionLock.current = false;
      setLoading(false);

    }
  };

  return (

    <div className="relative isolate flex min-h-screen items-center justify-center bg-slate-900 px-4 py-6 sm:px-6 sm:py-8">

      {/* COLLEGE BACKGROUND */}

      <img
        src={campusBackground}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-center"
      />

      {/* BACKGROUND OVERLAY */}

      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-slate-950/40"
      />

      {/* LOGIN CONTAINER */}

      <main className="relative w-full max-w-md motion-safe:animate-fade-in">

        <Card className="overflow-hidden rounded-2xl border-0 bg-white text-slate-900 shadow-2xl">

          {/* JIMS LOGO AND BRANDING */}

          <div className="px-6 pb-5 pt-6 text-center sm:px-8">

            <img
              src={jimsLogo}
              alt="JIMS"
              className="mx-auto mb-4 h-14 w-auto max-w-full object-contain"
            />

            <h1 className="text-xl font-heading font-bold tracking-tight text-slate-900 sm:text-2xl">

              Logistics Booking System

            </h1>

            <p className="mt-2 text-sm leading-relaxed text-slate-600">

              Classroom, Lab &amp; Hall Management Portal

            </p>

          </div>

          {/* DIVIDER */}

          <div className="mx-6 border-t border-slate-200 sm:mx-8" />

          {/* LOGIN HEADER */}

          <CardHeader className="px-6 pb-4 pt-5 sm:px-8">

            <CardTitle className="text-xl font-heading font-semibold text-slate-900">

              Sign In

            </CardTitle>

            <CardDescription className="text-slate-600">

              Enter your college email and password

            </CardDescription>

          </CardHeader>

          {/* LOGIN FORM */}

          <CardContent className="px-6 pb-6 sm:px-8">

            <form
              onSubmit={handleEmailLogin}
              className="space-y-4"
              aria-busy={loading}
            >

              {/* EMAIL FIELD */}

              <div className="space-y-2">

                <Label
                  htmlFor="email"
                  className="font-medium text-slate-700"
                >

                  Email

                </Label>

                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value);
                    setError('');
                  }}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                  disabled={loading}
                  className="h-11 rounded-lg border-slate-300 bg-white text-base text-slate-900 placeholder:text-slate-500 sm:text-sm"
                  aria-describedby={
                    error ? 'login-error' : undefined
                  }
                />

              </div>

              {/* PASSWORD FIELD */}

              <div className="space-y-2">

                <Label
                  htmlFor="password"
                  className="font-medium text-slate-700"
                >

                  Password

                </Label>

                <div className="relative">

                  <Input
                    id="password"
                    name="password"
                    type={
                      showPassword
                        ? 'text'
                        : 'password'
                    }
                    placeholder="Enter your password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError('');
                    }}
                    autoComplete="current-password"
                    required
                    disabled={loading}
                    className="h-11 rounded-lg border-slate-300 bg-white pr-12 text-base text-slate-900 placeholder:text-slate-500 sm:text-sm"
                    aria-describedby={
                      error ? 'login-error' : undefined
                    }
                  />

                  {/* PASSWORD VISIBILITY TOGGLE */}

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword(
                        (previous) => !previous
                      )
                    }
                    className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-md text-slate-500 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={
                      showPassword
                        ? 'Hide password'
                        : 'Show password'
                    }
                    aria-controls="password"
                    disabled={loading}
                  >

                    {showPassword ? (

                      <EyeOff
                        className="h-4 w-4"
                        aria-hidden="true"
                      />

                    ) : (

                      <Eye
                        className="h-4 w-4"
                        aria-hidden="true"
                      />

                    )}

                  </button>

                </div>

              </div>

              {/* AUTHENTICATION ERROR */}

              {error && (

                <div
                  id="login-error"
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >

                  {error}

                </div>

              )}

              {/* SIGN IN BUTTON */}

              <Button
                type="submit"
                className="h-11 w-full rounded-lg font-semibold shadow-sm"
                disabled={loading}
              >

                {loading ? (

                  <>

                    <Loader2
                      className="mr-2 h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />

                    Signing in...

                  </>

                ) : (

                  'Sign In'

                )}

              </Button>

              {/* AUTHORIZED ACCESS NOTICE */}

              <div className="flex items-center justify-center gap-2 pt-1 text-center text-xs leading-relaxed text-slate-600">

                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-slate-500"
                  aria-hidden="true"
                />

                <span>

                  For authorized college personnel only

                </span>

              </div>

            </form>

          </CardContent>

          {/* INSTITUTIONAL FOOTER */}

          <div className="border-t border-slate-200 bg-slate-50 px-6 py-3 text-center">

            <p className="text-xs font-medium text-slate-600">

              Jagan Institute of Management Studies

            </p>

          </div>

        </Card>

        {/* PAGE FOOTER */}

        <p className="mt-4 text-center text-xs font-medium text-white drop-shadow-md">

          JIMS Institutional Portal

        </p>

      </main>

    </div>

  );
}
