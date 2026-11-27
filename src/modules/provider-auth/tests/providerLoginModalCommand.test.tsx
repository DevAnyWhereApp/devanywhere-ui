import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import ProviderLoginModal from '@/modules/provider-auth/ProviderLoginModal';
import type { LLMProvider } from '@/shared/types';

// The login modal is a thin shell around an embedded terminal: the only
// provider-specific fact is which command it launches. Pinning kimi's device-code
// login here keeps the modal the single place a provider's login command lives.

const shellProps: { command?: string } = {};

// StandaloneShell drives a real PTY, so the test swaps in a prop recorder;
// vi.mock is hoisted above the imports by vitest regardless of its position.
vi.mock('@/modules/standalone-shell', () => ({
  StandaloneShell: (props: { command: string }) => {
    shellProps.command = props.command;
    return null;
  },
}));

describe('the provider login modal command mapping', () => {
  afterEach(() => {
    cleanup();
  });

  it('launches the kimi device-code login under a Kimi title', () => {
    render(<ProviderLoginModal isOpen onClose={() => {}} provider={'kimi' as LLMProvider} />);

    expect(shellProps.command).toBe('kimi login');
    expect(document.querySelector('h3')?.textContent).toBe('Kimi CLI Login');
  });

  it('keeps the existing providers unchanged', () => {
    render(<ProviderLoginModal isOpen onClose={() => {}} provider="opencode" />);
    expect(shellProps.command).toBe('opencode auth login');

    cleanup();
    render(<ProviderLoginModal isOpen onClose={() => {}} provider="claude" />);
    expect(shellProps.command).toBe('claude --dangerously-skip-permissions /login');
  });
});
