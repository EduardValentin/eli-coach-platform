import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';

import { AppProvider, useAppState } from './AppContext';

function PrototypeScopeProbe() {
  const { appState, setAppState } = useAppState();

  return (
    <>
      <output>{appState.prototypeMode}</output>
      <button
        type="button"
        onClick={() => setAppState({ prototypeMode: 'post-mvp' })}
      >
        Show Post-MVP
      </button>
    </>
  );
}

function renderScopeProbe(search = '') {
  window.history.replaceState(null, '', `/${search}`);

  return render(
    <MemoryRouter>
      <AppProvider>
        <PrototypeScopeProbe />
      </AppProvider>
    </MemoryRouter>,
  );
}

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('prototype scope', () => {
  it('starts in MVP mode', () => {
    // arrange
    renderScopeProbe();

    // act
    const scope = screen.getByRole('status');

    // assert
    expect(scope).toHaveTextContent('mvp');
  });

  it('restores Post-MVP mode from the URL', () => {
    // arrange
    renderScopeProbe('?scope=post-mvp');

    // act
    const scope = screen.getByRole('status');

    // assert
    expect(scope).toHaveTextContent('post-mvp');
  });

  it('persists Post-MVP mode in the URL', async () => {
    // arrange
    const user = userEvent.setup();
    renderScopeProbe();

    // act
    await user.click(screen.getByRole('button', { name: 'Show Post-MVP' }));

    // assert
    await waitFor(() => {
      expect(window.location.search).toBe('?scope=post-mvp');
    });
  });
});

function JourneyStageProbe() {
  const { appState } = useAppState();

  return <p>stage {appState.journeyStage}</p>;
}

function renderJourneyStage(search: string) {
  window.history.replaceState(null, '', `/${search}`);

  return render(
    <MemoryRouter>
      <AppProvider>
        <JourneyStageProbe />
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('journey stage dev param', () => {
  it('keeps program-ready in MVP', () => {
    // arrange
    // act
    renderJourneyStage('?jstage=program-ready');

    // assert
    expect(screen.getByText('stage program-ready')).toBeInTheDocument();
  });

  it('ignores review-call-scheduled in MVP', () => {
    // arrange
    // act
    renderJourneyStage('?jstage=review-call-scheduled');

    // assert
    expect(screen.getByText('stage approved')).toBeInTheDocument();
  });

  it('reads review-call-scheduled in Post-MVP', () => {
    // arrange
    // act
    renderJourneyStage('?scope=post-mvp&jstage=review-call-scheduled');

    // assert
    expect(screen.getByText('stage review-call-scheduled')).toBeInTheDocument();
  });

  it('lifts the stage to program-ready when a published program is seeded', () => {
    // arrange
    // act
    renderJourneyStage('?pseed=published&jstage=approved');

    // assert
    expect(screen.getByText('stage program-ready')).toBeInTheDocument();
  });

  it('lifts the default stage to program-ready for two versions', () => {
    // arrange
    // act
    renderJourneyStage('?pseed=two-versions');

    // assert
    expect(screen.getByText('stage program-ready')).toBeInTheDocument();
  });

  it('leaves the stage alone for a draft program seed', () => {
    // arrange
    // act
    renderJourneyStage('?pseed=draft&jstage=approved');

    // assert
    expect(screen.getByText('stage approved')).toBeInTheDocument();
  });
});

function SubscriptionParamsProbe() {
  const { appState, setAppState } = useAppState();

  return (
    <>
      <p>refund {appState.journeyRefund}</p>
      <p>start {appState.journeyStartPath}</p>
      <p>subscription {appState.journeySubscriptionStatus}</p>
      <p>payment problem {String(appState.journeyPaymentProblem)}</p>
      <p>paid {appState.journeyDaysSincePayment}</p>
      <p>cancel {appState.cancelOutcome}</p>
      <p>start now {appState.startNowOutcome}</p>
      <p>portal {appState.paymentPortalOutcome}</p>
      <p>card {appState.journeyCardOnFile}</p>
      <p>program ready {appState.journeyProgramReadyDay}</p>
      <button
        type="button"
        onClick={() =>
          setAppState({
            journeyPaymentProblem: true,
            journeyDaysSincePayment: '13',
            cancelOutcome: 'fails',
            startNowOutcome: 'fails',
            paymentPortalOutcome: 'fails',
            journeyCardOnFile: 'none',
          })
        }
      >
        Change the subscription params
      </button>
    </>
  );
}

function renderSubscriptionParams(search = '') {
  window.history.replaceState(null, '', `/${search}`);

  return render(
    <MemoryRouter>
      <AppProvider>
        <SubscriptionParamsProbe />
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('subscription dev params', () => {
  it('readies her program on the capture day from the URL', () => {
    // act
    renderSubscriptionParams('?jready=today');

    // assert
    expect(screen.getByText('program ready today')).toBeInTheDocument();
  });

  it('readies her program the day before by default', () => {
    // act
    renderSubscriptionParams('?jready=tomorrow');

    // assert
    expect(screen.getByText('program ready yesterday')).toBeInTheDocument();
  });

  it('reads every subscription param from the URL', () => {
    // arrange
    const search =
      '?jrefund=part-refunded&jpayproblem=1&jpaid=14&jcancel=fails&jstartnow=fails&jpayportal=fails&jcard=mastercard';

    // act
    renderSubscriptionParams(search);

    // assert
    expect(screen.getByText('refund part-refunded')).toBeInTheDocument();
    expect(screen.getByText('payment problem true')).toBeInTheDocument();
    expect(screen.getByText('paid 14')).toBeInTheDocument();
    expect(screen.getByText('cancel fails')).toBeInTheDocument();
    expect(screen.getByText('start now fails')).toBeInTheDocument();
    expect(screen.getByText('portal fails')).toBeInTheDocument();
    expect(screen.getByText('card mastercard')).toBeInTheDocument();
  });

  it('ends the subscription on the waiting path whenever a refund is set', () => {
    // arrange
    const search = '?jrefund=due&jsub=active&jstart=immediate';

    // act
    renderSubscriptionParams(search);

    // assert
    expect(screen.getByText('subscription ended')).toBeInTheDocument();
    expect(screen.getByText('start waiting')).toBeInTheDocument();
  });

  it('falls back to the defaults for unknown values', () => {
    // arrange
    const search =
      '?jrefund=maybe&jpaid=7&jcancel=already-ended&jstartnow=later&jpayportal=later&jcard=amex';

    // act
    renderSubscriptionParams(search);

    // assert
    expect(screen.getByText('refund none')).toBeInTheDocument();
    expect(screen.getByText('paid stage')).toBeInTheDocument();
    expect(screen.getByText('cancel works')).toBeInTheDocument();
    expect(screen.getByText('start now works')).toBeInTheDocument();
    expect(screen.getByText('portal works')).toBeInTheDocument();
    expect(screen.getByText('card visa')).toBeInTheDocument();
  });

  it('writes the changed params back to the URL', async () => {
    // arrange
    const user = userEvent.setup();
    renderSubscriptionParams();

    // act
    await user.click(
      screen.getByRole('button', { name: 'Change the subscription params' }),
    );

    // assert
    await waitFor(() => {
      expect(window.location.search).toBe(
        '?jpayproblem=1&jcard=none&jpaid=13&jcancel=fails&jstartnow=fails&jpayportal=fails',
      );
    });
  });
});

function ResourceWriteProbe() {
  const { appState, setAppState } = useAppState();

  return (
    <>
      <p>resource changes {appState.resourceWrite}</p>
      <button type="button" onClick={() => setAppState({ resourceWrite: 'fails' })}>
        Make resource changes fail
      </button>
    </>
  );
}

function renderResourceWrite(search = '') {
  window.history.replaceState(null, '', `/${search}`);

  return render(
    <MemoryRouter>
      <AppProvider>
        <ResourceWriteProbe />
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('resource changes dev param', () => {
  it('reads failing resource changes from the URL', () => {
    // arrange
    const search = '?rwrite=fails';

    // act
    renderResourceWrite(search);

    // assert
    expect(screen.getByText('resource changes fails')).toBeInTheDocument();
  });

  it('falls back to working resource changes for an unknown value', () => {
    // arrange
    const search = '?rwrite=sometimes';

    // act
    renderResourceWrite(search);

    // assert
    expect(screen.getByText('resource changes works')).toBeInTheDocument();
  });

  it('writes failing resource changes back to the URL', async () => {
    // arrange
    const user = userEvent.setup();
    renderResourceWrite();

    // act
    await user.click(screen.getByRole('button', { name: 'Make resource changes fail' }));

    // assert
    await waitFor(() => {
      expect(window.location.search).toBe('?rwrite=fails');
    });
  });
});

function ComingSoonProbe() {
  const { appState, setAppState } = useAppState();

  return (
    <>
      <output>{String(appState.isComingSoonMode)}</output>
      <button type="button" onClick={() => setAppState({ isComingSoonMode: true })}>
        Turn on
      </button>
      <button type="button" onClick={() => setAppState({ isComingSoonMode: false })}>
        Turn off
      </button>
    </>
  );
}

function renderComingSoonProbe(search = '') {
  window.history.replaceState(null, '', `/${search}`);

  return render(
    <MemoryRouter>
      <AppProvider>
        <ComingSoonProbe />
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('coming-soon mode', () => {
  it('is off by default', () => {
    // arrange
    renderComingSoonProbe();

    // act
    const mode = screen.getByRole('status');

    // assert
    expect(mode).toHaveTextContent('false');
  });

  it('is restored from the URL', () => {
    // arrange
    renderComingSoonProbe('?comingsoon=1');

    // act
    const mode = screen.getByRole('status');

    // assert
    expect(mode).toHaveTextContent('true');
  });

  it('writes the URL parameter when on and removes it when off', async () => {
    // arrange
    const user = userEvent.setup();
    renderComingSoonProbe();

    // act
    await user.click(screen.getByRole('button', { name: 'Turn on' }));

    // assert
    await waitFor(() => expect(window.location.search).toContain('comingsoon=1'));

    // act
    await user.click(screen.getByRole('button', { name: 'Turn off' }));

    // assert
    await waitFor(() => expect(window.location.search).not.toContain('comingsoon'));
  });
});
