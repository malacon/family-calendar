import type { useVoice } from './voice.ts';
import type { useWeather } from './weather.ts';
import type { useGoogle } from './google.ts';
import type { useDrive } from './drive.ts';
import type { useUpdates } from './updates.ts';
import { createContext, type ComponentChildren } from 'preact';
import { useContext } from 'preact/hooks';
import type { Dashboard, Mutation, Slot, Photo } from './domain/model.ts';
import type { Day } from './domain/dates.ts';
import type { HostStatus, Workspace } from './host.ts';
import type { usePhones } from './companion/access.ts';

export const pages = ['Home', 'Calendar', 'Lists', 'Meals', 'Family', 'Photos'] as const;
export type Page = (typeof pages)[number];
export type CalendarMode = 'Month' | 'Week' | 'Agenda';
export type CalendarView = {
  mode: CalendarMode;
  day: Day;
  preferredDay: number;
  expanded: boolean;
  // No filter shows all events. Null means events for everyone, and a member
  // ID shows that person's events together with the household's shared events.
  person?: string | null;
};
export type PlannerView = { day: Day; slot: Slot };
export type Navigation = { day?: Day; mode?: CalendarMode; slot?: Slot; listId?: string };
export type Session = HostStatus & { data: Dashboard };
export type ActiveApp = Session & {
  phones: ReturnType<typeof usePhones>;
  voice: ReturnType<typeof useVoice>;
  setAdminPin: (enabled: boolean) => void;
  setDedicated: (dedicated: boolean) => void;
  finishSetup: () => void;
  weather: ReturnType<typeof useWeather>;
  google: ReturnType<typeof useGoogle>;
  drive: ReturnType<typeof useDrive>;
  updates: ReturnType<typeof useUpdates>;
  schedule: Dashboard;
  album: (Photo & { google?: boolean })[];
  today: Day;
  time: string;
  page: Page;
  calendar: CalendarView;
  planner: PlannerView;
  listId: string;
  busy: boolean;
  error: string;
  setError: (reason: unknown) => void;
  setCalendar: (state: CalendarView) => void;
  setPlanner: (state: PlannerView) => void;
  setList: (id: string) => void;
  toggleFullscreen: () => void;
  go: (page: Page, where?: Navigation) => void;
  open: (dialog: ComponentChildren) => void;
  replace: (dialog: ComponentChildren) => void;
  close: (levels?: number) => void;
  closeAll: () => void;
  notify: (message: string) => void;
  change: (mutate: Mutation, message?: string, launchFullscreen?: boolean) => Promise<boolean>;
  task: (operation: () => Promise<void>) => Promise<boolean>;
  switchTo: (workspace: Workspace, data?: Dashboard) => Promise<void>;
};

export const AppContext = createContext<ActiveApp | null>(null);
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw Error('Calendar not ready.');
  return value;
}
