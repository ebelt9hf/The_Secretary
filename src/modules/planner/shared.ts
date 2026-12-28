// What all planner files need: the window as the planner sees it, and the bridges to the React components.
import { closePlannerContextMenuStore, openPlannerContextMenuStore } from '../../store/plannerContextMenuStore';
import { plannerDialogsStoreBridge } from '../../store/plannerDialogsStore';
import { plannerStoreBridge } from '../../store/plannerStore';
import type { PlannerGlobalScope, PlannerWindow } from './types';

export const plWin = (): PlannerWindow => window as unknown as PlannerWindow;

export const plGlobal = (): PlannerGlobalScope => globalThis as unknown as PlannerGlobalScope;

export const _plannerBridge = plannerStoreBridge;

export const _plannerDialogsBridge = plannerDialogsStoreBridge;

export const _plannerContextMenuBridge = {
  open: openPlannerContextMenuStore,
  close: closePlannerContextMenuStore,
};
