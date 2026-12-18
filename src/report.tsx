import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { CHANNELS, type Channel } from './domain/types';
import type { RangeSelection } from './ui/range';

interface ReportControls {
  selection: RangeSelection;
  compare: boolean;
  setRange: (s: RangeSelection, compare: boolean) => void;
  /** Dashboard channel filter. Never empty. */
  channels: Channel[];
  setChannels: (c: Channel[]) => void;
}

const Ctx = createContext<ReportControls | null>(null);

/** Range, comparison and channel filter survive switching between Dashboard and Campaigns. */
export function ReportControlsProvider({ children }: { children: ReactNode }) {
  const [selection, setSelection] = useState<RangeSelection>({ preset: '14d' });
  const [compare, setCompare] = useState(true);
  const [channels, setChannels] = useState<Channel[]>([...CHANNELS]);
  const value = useMemo(
    () => ({
      selection,
      compare,
      channels,
      setChannels,
      setRange: (s: RangeSelection, c: boolean) => {
        setSelection(s);
        setCompare(c);
      },
    }),
    [selection, compare, channels],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useReportControls() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useReportControls outside provider');
  return v;
}
