import assert from 'node:assert/strict';

import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, test, vi } from 'vitest';

import '@/modules/i18n';
import QueuedMessageCard from '@/modules/chat/composer/QueuedMessageCard';

/**
 * The queued card's steer action: while the provider can take a message into
 * the running turn and one is going, the card gains the action that upgrades
 * the queued message to a steer. Without the capability (or with no turn
 * running) the card shows only edit and delete, as before.
 */

const renderCard = ({ onSteer }: { onSteer?: () => void } = {}) => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(
    <QueuedMessageCard
      content="use the other file"
      attachmentCount={0}
      onEdit={onEdit}
      onDelete={onDelete}
      onSteer={onSteer}
    />,
  );
  return { onEdit, onDelete };
};

const steerButton = () => screen.queryByRole('button', { name: 'Steer into the running turn' });

afterEach(() => {
  vi.restoreAllMocks();
});

test('the card offers the steer action when the provider can take the message into the turn', () => {
  const onSteer = vi.fn();
  renderCard({ onSteer });

  fireEvent.click(screen.getByRole('button', { name: 'Steer into the running turn' }));
  assert.deepEqual(onSteer.mock.calls.length, 1);
});

test('without the capability the card keeps its two former actions only', () => {
  renderCard();

  assert.equal(steerButton(), null);
  assert.ok(screen.getByRole('button', { name: 'Edit queued message' }));
  assert.ok(screen.getByRole('button', { name: 'Delete queued message' }));
});
