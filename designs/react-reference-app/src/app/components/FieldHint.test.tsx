import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FieldHint } from './FieldHint';

describe('FieldHint', () => {
  it('is a muted paragraph its field can name', () => {
    // arrange
    // act
    render(
      <FieldHint id="email-hint" data-parity="email-hint">
        Use the same email.
      </FieldHint>,
    );

    // assert
    const hint = screen.getByText('Use the same email.');
    expect(hint.tagName).toBe('P');
    expect(hint).toHaveAttribute('id', 'email-hint');
    expect(hint).toHaveClass('text-sm', 'text-text-muted');
    expect(hint).toHaveAttribute('data-parity', 'email-hint');
  });
});
