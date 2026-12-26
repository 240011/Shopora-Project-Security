import { useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { Shell } from '@/features/shared/components/Shell';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';
import { Notice } from '@/features/shared/components/UI';
import { ArrowRight } from 'lucide-react';

function csrfToken(): string | null {
  const m = document.cookie.match(/(?:^|; )shopora_csrf=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}

export function ForgotPassword() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken() || '' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Request failed');
      setMessage(data.message || 'If that email exists, a reset link has been sent.');
      if (data.token) setToken(data.token);
    } catch (err: any) {
      setError(err?.message || 'Something went wrong.');
    } finally {
      setPending(false);
    }
  };

  return (
    <Shell>
      <section className="auth-page wrap">
        <div className="auth-art">
          <div className="auth-art-text">
            <div className="eyebrow">A little joy, on its way</div>
            <h2 className="display">Good things<br />find their way<br /><i>to you.</i></h2>
          </div>
        </div>
        <form className="auth-form" onSubmit={submit}>
          <div className="eyebrow">Reset password</div>
          <h1 className="display">Forgot your password?</h1>
          <p>Enter your email and we'll send a reset link.</p>
          <Input label="Email address" type="email" value={email} onChange={(e: any) => setEmail(e.target.value)} required autoComplete="email" />
          {message && <Notice>{message}</Notice>}
          {token && (
            <div className="notice">
              <p>Dev reset token: <code>{token}</code></p>
              <Link href={`/account/reset-password?token=${token}`}>Reset password now</Link>
            </div>
          )}
          {error && <Notice error>{error}</Notice>}
          <Button type="submit" disabled={pending}>{pending ? 'One moment...' : 'Send reset link'} <ArrowRight size={16} /></Button>
          <div className="auth-switch">Remembered it? <Link href="/account/login">Sign in</Link></div>
        </form>
      </section>
    </Shell>
  );
}
