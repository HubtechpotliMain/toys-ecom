'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

interface TrainArrivalContextValue {
  trainEnabled: boolean;
  isParked: boolean;
  markParked: () => void;
}

const TrainArrivalContext = createContext<TrainArrivalContextValue>({
  trainEnabled: true,
  isParked: false,
  markParked: () => undefined,
});

export function TrainArrivalProvider({
  trainEnabled,
  children,
}: {
  trainEnabled: boolean;
  children: ReactNode;
}) {
  const [isParked, setIsParked] = useState(!trainEnabled);

  useEffect(() => {
    if (!trainEnabled) setIsParked(true);
  }, [trainEnabled]);

  const markParked = useCallback(() => setIsParked(true), []);

  const value = useMemo(
    () => ({ trainEnabled, isParked, markParked }),
    [trainEnabled, isParked, markParked],
  );

  return <TrainArrivalContext.Provider value={value}>{children}</TrainArrivalContext.Provider>;
}

export function useTrainArrival() {
  return useContext(TrainArrivalContext);
}
