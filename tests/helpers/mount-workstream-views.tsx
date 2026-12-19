import React from 'react';
import { render } from '@testing-library/react';
import { WorkstreamOverview } from '../../src/components/collab/WorkstreamOverview';
import type { WorkstreamOverviewState } from '../../src/types/secretary';

/** Mounts the React Overview on a state built by app-collab.js and returns its container. */
export function mountWorkstreamOverviewForTest(state: WorkstreamOverviewState): HTMLElement {
  const load = () => state;
  return render(<WorkstreamOverview load={load} />).container;
}
