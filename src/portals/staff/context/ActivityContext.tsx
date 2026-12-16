// contexts/ActivityContext.tsx
import { createContext, useContext, useState, useCallback, ReactNode } from "react";

interface ActivityContextType {
  activityTimestamp: number;
  triggerRefresh: () => void;
}

const ActivityContext = createContext<ActivityContextType | undefined>(undefined);

export function ActivityProvider({ children }: { children: ReactNode }) {
  const [activityTimestamp, setActivityTimestamp] = useState(Date.now());

  const triggerRefresh = useCallback(() => {
    setActivityTimestamp(Date.now());
  }, []);

  return (
    <ActivityContext.Provider value={{ activityTimestamp, triggerRefresh }}>
      {children}
    </ActivityContext.Provider>
  );
}

export function useActivity() {
  const context = useContext(ActivityContext);
  if (!context) {
    throw new Error("useActivity must be used within an ActivityProvider");
  }
  return context;
}