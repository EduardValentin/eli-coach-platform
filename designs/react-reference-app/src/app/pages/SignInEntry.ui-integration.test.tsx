import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import { SignInEntry } from './SignInEntry';
import { AppProvider, useAppState } from '../context/AppContext';

const WAIT = { timeout: 4000 };

function SessionProbe() {
  const { appState } = useAppState();

  return <span data-testid="session">{appState.session}</span>;
}

function renderSignIn(address: string) {
  window.history.replaceState({}, '', address);

  render(
    <MemoryRouter initialEntries={[address]}>
      <AppProvider>
        <SessionProbe />
        <Routes>
          <Route element={<SignInEntry />} path="/sign-in" />
          <Route element={<p>coach portal page</p>} path="/coach" />
          <Route element={<p>client portal page</p>} path="/portal" />
          <Route element={<p>sign in failed page</p>} path="/sign-in-failed" />
        </Routes>
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('SignInEntry', () => {
  it('signs an anonymous visitor in as the coach and opens the coach portal', async () => {
    // arrange
    // act
    renderSignIn('/sign-in?signin=coach');

    // assert
    expect(await screen.findByText('coach portal page', undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByTestId('session')).toHaveTextContent('coach');
  });

  it('opens the sign-in failed page when provisioning fails', async () => {
    // arrange
    // act
    renderSignIn('/sign-in?signin=provisioning-failure');

    // assert
    expect(await screen.findByText('sign in failed page', undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByTestId('session')).toHaveTextContent('anonymous');
  });

  it('sends a signed-in client straight to the client portal', async () => {
    // arrange
    // act
    renderSignIn('/sign-in?session=client');

    // assert
    await waitFor(() => {
      expect(screen.getByText('client portal page')).toBeInTheDocument();
    });
  });

  it('ignores a redirect_url query parameter', async () => {
    // arrange
    // act
    renderSignIn('/sign-in?redirect_url=https://evil.example&signin=coach');

    // assert
    expect(await screen.findByText('coach portal page', undefined, WAIT)).toBeInTheDocument();
  });
});
