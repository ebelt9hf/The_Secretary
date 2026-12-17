import React from 'react';
import { useI18n } from '../../bridge/useI18n';
import type { TodoCardCallbacks, TodoCardData } from '../../types/secretary';
import { EmptyState } from '../ui/EmptyState';
import { TodoCard } from './TodoCard';

export interface TodosListViewProps {
  cards: TodoCardData[];
  callbacks: TodoCardCallbacks;
  emptyMessage?: string;
}

/**
 * Reusable declarative list of TodoCard items with shared EmptyState.
 */
export function TodosListView({
  cards,
  callbacks,
  emptyMessage,
}: TodosListViewProps): React.ReactElement {
  const { t } = useI18n();

  if (cards.length === 0) {
    return (
      <EmptyState
        title={emptyMessage || t('todo.empty', 'No tasks')}
        style={{ padding: '0.5rem' }}
      />
    );
  }

  return (
    <>
      {cards.map((card) => (
        <TodoCard key={card.id} card={card} callbacks={callbacks} />
      ))}
    </>
  );
}
