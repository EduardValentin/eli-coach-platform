import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Store } from './Store';
import { AppProvider } from '../context/AppContext';
import { AssessmentCallProvider } from '../context/AssessmentCallContext';
import { ClientJourneyProvider } from '../context/ClientJourneyContext';
import { CartDrawer } from '../components/CartDrawer';
import { StoreProvider, listedValuesInDisplayOrder, offeredStoreProducts, PRODUCT_CATEGORIES, PRODUCT_GOALS } from '../context/StoreContext';

function renderStore(url = '/store') {
  window.history.replaceState({}, '', url);

  return render(
    <MemoryRouter initialEntries={[url]}>
      <AppProvider>
        <StoreProvider>
          <AssessmentCallProvider>
            <ClientJourneyProvider>
              <Store />
              <CartDrawer />
            </ClientJourneyProvider>
          </AssessmentCallProvider>
        </StoreProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

class IntersectionObserverStub {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}

describe('Store currency', () => {
  beforeAll(() => {
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('prices the plans in euros until the visitor chooses otherwise', () => {
    // arrange
    renderStore();

    // act
    const currencies = within(screen.getByRole('radiogroup', { name: 'Currency' })).getAllByRole('radio');

    // assert
    expect(currencies.map((currency) => currency.textContent?.trim())).toEqual(['EUR', 'USD']);
    expect(screen.getByRole('radio', { name: 'EUR' })).toBeChecked();
    expect(screen.getByText('€39.00')).toBeInTheDocument();
    expect(screen.queryByText('$45.00')).not.toBeInTheDocument();
  });

  it('switches every price to its fixed dollar amount and remembers the choice', async () => {
    // arrange
    const user = userEvent.setup();
    const { unmount } = renderStore();

    // act
    await user.click(screen.getByRole('radio', { name: 'USD' }));

    // assert
    expect(screen.getByText('$45.00')).toBeInTheDocument();
    expect(screen.getByText('$55.00')).toBeInTheDocument();
    expect(screen.queryByText('€39.00')).not.toBeInTheDocument();

    // act
    unmount();
    renderStore();

    // assert
    expect(screen.getByRole('radio', { name: 'USD' })).toBeChecked();
    expect(screen.getByText('$45.00')).toBeInTheDocument();
  });

  it('falls back to euros when the remembered choice cannot be read', () => {
    // arrange
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    // act
    renderStore();

    // assert
    expect(screen.getByRole('radio', { name: 'EUR' })).toBeChecked();
    expect(screen.getByText('€39.00')).toBeInTheDocument();
  });
});

describe('Store paid products offering', () => {
  beforeAll(() => {
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('shows only free resources under the free-only heading when paid products are off', () => {
    // arrange
    renderStore('/store?paidproducts=0');

    // act
    const addActions = screen.getAllByRole('button', { name: /^Get .+ for free$/ });

    // assert
    expect(screen.getByRole('heading', { level: 1, name: 'Free resources' })).toBeInTheDocument();
    expect(screen.getByText('Free workout and nutrition guides to get you started.')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: 'Currency' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 2, name: 'Plans' })).toBeNull();
    expect(screen.queryByRole('heading', { level: 2, name: 'Free resources' })).toBeNull();
    expect(addActions).toHaveLength(3);
    expect(screen.queryByRole('button', { name: /^Add .+ to cart$/ })).toBeNull();
  });

  it('drops paid items from a saved cart when paid products are off', async () => {
    // arrange
    const user = userEvent.setup();
    localStorage.setItem(
      'evoa.storeCart',
      JSON.stringify({ productIds: ['fat-loss-30', 'hormone-harmony-ebook'], version: 1 }),
    );
    renderStore('/store?paidproducts=0');

    // act
    await user.click(screen.getAllByRole('button', { name: 'Open cart' })[0]);

    // assert
    const cart = screen.getByRole('dialog');
    expect(within(cart).getByText('Hormone Harmony E-Book')).toBeInTheDocument();
    expect(within(cart).queryByText('30-Day Fat Loss Plan')).toBeNull();
    expect(localStorage.getItem('evoa.storeCart')).not.toContain('fat-loss-30');
  });

  it("keeps today's store when paid products are on", () => {
    // arrange
    renderStore('/store');

    // act
    const heading = screen.getByRole('heading', { level: 1, name: 'Find the right plan' });

    // assert
    expect(heading).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Currency' })).toBeInTheDocument();
  });
});

describe('Store filter chips', () => {
  beforeAll(() => {
    vi.stubGlobal('IntersectionObserver', IntersectionObserverStub);
  });

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    localStorage.clear();
  });

  function chipNames(groupName: string) {
    return within(screen.getByRole('group', { name: groupName }))
      .getAllByRole('radio')
      .map((chip) => chip.textContent);
  }

  it('offers only the types and goals of the free products when paid products are off', () => {
    // arrange
    const freeProducts = offeredStoreProducts({ isStorePaidProductsOffered: false });
    const freeTypes = listedValuesInDisplayOrder(freeProducts.flatMap((product) => product.categories), PRODUCT_CATEGORIES);
    const freeGoals = listedValuesInDisplayOrder(freeProducts.flatMap((product) => product.goals), PRODUCT_GOALS);
    renderStore('/store?paidproducts=0');

    // act
    const types = chipNames('Filter by Type');
    const goals = chipNames('Filter by Goal');

    // assert
    expect(types).toEqual(['All', ...freeTypes]);
    expect(goals).toEqual(['All', ...freeGoals]);
  });

  it('keeps only the listed values, in the constants order', () => {
    // arrange
    const listed = ['Wellness', 'Muscle Building'] as const;

    // act
    const values = listedValuesInDisplayOrder(listed, PRODUCT_GOALS);

    // assert
    expect(values).toEqual(['Muscle Building', 'Wellness']);
  });

  it('offers no chips for a dimension with a single listed value', () => {
    // arrange
    const listed = ['Fat Loss', 'Fat Loss'] as const;

    // act
    const values = listedValuesInDisplayOrder(listed, PRODUCT_GOALS);

    // assert
    expect(values).toEqual([]);
  });

  it('keeps every type and goal when paid products are on', () => {
    // arrange
    renderStore('/store');

    // act
    const types = chipNames('Filter by Type');
    const goals = chipNames('Filter by Goal');

    // assert
    expect(types).toEqual(['All', ...PRODUCT_CATEGORIES]);
    expect(goals).toEqual(['All', ...PRODUCT_GOALS]);
  });
});
