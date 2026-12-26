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

export function ResetPassword() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const [token, setToken] = useState(params.get('token') || '');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [, setLocation] = useLocation();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setPending(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken() || '' },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || 'Reset failed');
      setMessage('Password reset successfully. You can now sign in.');
      setTimeout(() => setLocation('/account/login'), 1500);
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
          <h1 className="display">Choose a new password.</h1>
          <Input label="Reset token" name="token" value={token} onChange={(e: any) => setToken(e.target.value)} required />
          <Input label="New password" type="password" name="password" value={password} onChange={(e: any) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" />
          {message && <Notice>{message}</Notice>}
          {error && <Notice error>{error}</Notice>}
          <Button type="submit" disabled={pending}>{pending ? 'One moment...' : 'Reset password'} <ArrowRight size={16} /></Button>
          <div className="auth-switch"><Link href="/account/login">Back to sign in</Link></div>
        </form>
      </section>
    </Shell>
  );
}
