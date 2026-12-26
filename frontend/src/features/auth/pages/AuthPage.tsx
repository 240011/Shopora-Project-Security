import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { useRegister, useLogin, useGetCurrentUser } from '@workspace/api-client-react';
import { ArrowRight, Sparkles, CircleUserRound } from 'lucide-react';
import { Shell } from '@/features/shared/components/Shell';
import { Button } from '@/features/shared/components/UI';
import { Input } from '@/features/shared/components/UI';
import { Notice } from '@/features/shared/components/UI';

interface AuthPageProps {
  register?: boolean;
}

export function AuthPage({ register = false }: AuthPageProps) {
  const registerAction = useRegister();
  const loginAction = useLogin();
  const refresh = () => { };
  const [, setLocation] = useLocation();
  const [error, setError] = useState('');

  return (
    <Shell>
      <section className="auth-page wrap">
        <div className="auth-art">
          <div className="auth-art-text">
            <div className="eyebrow">A little joy, on its way</div>
            <h2 className="display">Good things<br />find their way<br /><i>to you.</i></h2>
            <p>Keep your favorites close, track your orders, and find the next thing you love.</p>
          </div>
          <div className="auth-art-bottom">THE SHOPORA CLUB \u00B7 GOOD FINDS ONLY</div>
        </div>
        <form className="auth-form" onSubmit={e => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          if (register) {
            const data = { name: String(f.get('name')), email: String(f.get('email')), password: String(f.get('password')) };
            registerAction.mutate({ data }, { onSuccess: () => { refresh(); setLocation('/account'); }, onError: () => setError("We couldn't sign you in with those details. Please check and try again.") });
          } else {
            const data = { email: String(f.get('email')), password: String(f.get('password')) };
            loginAction.mutate({ data }, { onSuccess: () => { refresh(); setLocation('/account'); }, onError: () => setError("We couldn't sign you in with those details. Please check and try again.") });
          }
        }}>
          <div className="eyebrow">{register ? 'Come on in' : 'Welcome back'}</div>
          <h1 className="display">{register ? 'Make yourself at home.' : 'Good to see you.'}</h1>
          <p>{register ? 'A Shopora account makes all the good stuff easier.' : 'Sign in to pick up where you left off.'}</p>
          {register && <Input label="Your name" name="name" required minLength={2} autoComplete="name" />}
          <Input label="Email address" type="email" name="email" required autoComplete="email" />
          <Input label="Password" type="password" name="password" required minLength={register ? 8 : 1} autoComplete={register ? 'new-password' : 'current-password'} />
          {error && <Notice error>{error}</Notice>}
          <Button type="submit" disabled={register ? registerAction.isPending : loginAction.isPending}>{(register ? registerAction.isPending : loginAction.isPending) ? 'One moment...' : register ? 'Create my account' : 'Sign in'} <ArrowRight size={16} /></Button>
          {!register && <div className="auth-switch"><Link href="/account/forgot-password">Forgot password?</Link></div>}
          <div className="auth-switch">{register ? 'Already have an account?' : 'New to Shopora?'} <Link href={register ? '/account/login' : '/account/register'}>{register ? 'Sign in' : 'Create an account'}</Link></div>
        </form>
      </section>
    </Shell>
  );
}