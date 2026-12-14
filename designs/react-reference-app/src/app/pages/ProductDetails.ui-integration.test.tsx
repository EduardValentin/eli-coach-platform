import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ProductDetails } from './ProductDetails';
import { AppProvider } from '../context/AppContext';
import { AssessmentCallProvider } from '../context/AssessmentCallContext';
import { ClientJourneyProvider } from '../context/ClientJourneyContext';
import { STORE_PRODUCTS, StoreProvider } from '../context/StoreContext';

function renderProduct(productId: string, search = '') {
  const url = `/store/${productId}${search}`;
  window.history.replaceState({}, '', url);

  return render(
    <MemoryRouter initialEntries={[url]}>
      <AppProvider>
        <StoreProvider>
          <AssessmentCallProvider>
            <ClientJourneyProvider>
              <Routes>
                <Route path="/store/:productId" element={<ProductDetails />} />
              </Routes>
            </ClientJourneyProvider>
          </AssessmentCallProvider>
        </StoreProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('ProductDetails included items', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists the included items of a paid product', () => {
    renderProduct('fat-loss-30');

    const list = screen.getByRole('heading', { name: "What's included:" }).nextElementSibling as HTMLElement;

    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '4-Week Workout Calendar',
      'Video Demonstrations',
      'Progress Tracker PDF',
    ]);
  });

  it('lists the included items of a free product', () => {
    renderProduct('ab-challenge-10');

    const list = screen.getByRole('heading', { name: "What's included:" }).nextElementSibling as HTMLElement;

    expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      '10-Day Follow-Along Videos',
      'Core Engagement Tutorial',
    ]);
  });

  it('shows no "What\'s included:" heading for a product without included items', () => {
    const product = STORE_PRODUCTS.find((candidate) => candidate.id === 'fat-loss-30')!;
    const included = product.includes;
    product.includes = [];

    try {
      renderProduct('fat-loss-30');

      expect(screen.queryByRole('heading', { name: "What's included:" })).not.toBeInTheDocument();
    } finally {
      product.includes = included;
    }
  });
});

describe('ProductDetails paid products offering', () => {
  beforeAll(() => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  it('shows the not-found page for a paid product when paid products are off', () => {
    // arrange
    renderProduct('fat-loss-30', '?paidproducts=0');

    // act
    const heading = screen.getByRole('heading', { name: 'Product Not Found' });

    // assert
    expect(heading).toBeInTheDocument();
    expect(screen.queryByText('30-Day Fat Loss Plan')).toBeNull();
  });
});
