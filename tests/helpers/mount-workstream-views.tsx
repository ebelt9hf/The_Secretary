import React from 'react';
import { act, render } from '@testing-library/react';
import { WorkstreamChat } from '../../src/components/collab/WorkstreamChat';
import { WorkstreamOverview } from '../../src/components/collab/WorkstreamOverview';
import { WorkstreamMeetings } from '../../src/components/collab/WorkstreamMeetings';
import type {
  WorkstreamChatState,
  WorkstreamMeetingsState,
  WorkstreamOverviewState,
} from '../../src/types/secretary';

/** Mounts the React Overview on a state built by app-collab.js and returns its container. */
export function mountWorkstreamOverviewForTest(state: WorkstreamOverviewState): HTMLElement {
  const load = () => state;
  return render(<WorkstreamOverview load={load} />).container;
}

/** Mounts the React Meetings tab on a state built by app-collab.js and returns its container. */
export function mountWorkstreamMeetingsForTest(state: WorkstreamMeetingsState): HTMLElement {
  const load = () => state;
  return render(<WorkstreamMeetings load={load} />).container;
}

/** Mounts the React chat tab, waits for its saved history and returns its container. */
export async function mountWorkstreamChatForTest(state: WorkstreamChatState): Promise<HTMLElement> {
  const { container } = render(<WorkstreamChat state={state} />);
  await act(async () => {});
  return container;
}
