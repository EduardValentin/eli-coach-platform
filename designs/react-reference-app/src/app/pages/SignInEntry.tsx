import { useEffect } from 'react';
import { Navigate, useNavigate } from 'react-router';
import { isSignedIn, useAppState } from '../context/AppContext';
import { completeSignIn, type PrototypeAccountRole } from '../services/authService';

const PORTAL_BY_ROLE: Record<PrototypeAccountRole, string> = {
  client: '/portal',
  coach: '/coach',
};

export function SignInEntry() {
  const { appState, setAppState } = useAppState();
  const navigate = useNavigate();
  const { session, signInOutcome } = appState;
  const signedIn = isSignedIn(session);

  useEffect(() => {
    if (signedIn) return;
    let isCurrent = true;
    completeSignIn(signInOutcome).then(
      (role) => {
        if (!isCurrent) return;
        setAppState({ session: role });
        navigate(PORTAL_BY_ROLE[role], { replace: true });
      },
      () => {
        if (isCurrent) navigate('/sign-in-failed', { replace: true });
      },
    );
    return () => {
      isCurrent = false;
    };
    // The sign-in runs once on mount; later session changes are handled by the redirect below.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (session === 'coach') return <Navigate to={PORTAL_BY_ROLE.coach} replace />;
  if (session === 'client') return <Navigate to={PORTAL_BY_ROLE.client} replace />;
  return null;
}
