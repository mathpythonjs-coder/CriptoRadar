import { createContext, useContext, type ReactNode } from 'react';

const LearnContext = createContext(true);

export function LearnProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  return <LearnContext.Provider value={enabled}>{children}</LearnContext.Provider>;
}

export function useLearnMode(): boolean {
  return useContext(LearnContext);
}
