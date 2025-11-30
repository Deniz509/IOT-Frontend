import { useEffect, useMemo, useState } from "react";
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  Timestamp,
} from "firebase/firestore";
import type { DocumentData } from "firebase/firestore";
import { firestore } from "../lib/firebase";

export interface ParkingEventDoc {
  broker: string;
  topic: string;
  payload: string;
  receivedAtUtc?: string;
  receivedAt?: Timestamp;
}

export interface HourCount {
  hour: string;
  in: number;
  out: number;
  total: number;
  period: string;
}

export interface DailyAggregate {
  date: string;
  totalIn: number;
  totalOut: number;
  netCount: number;
  busiestHour: string;
  busiestPeriod: string;
  busiestCount: number;
  hourlyCounts: HourCount[];
  zoneTotals: Record<string, { in: number; out: number; total: number }>;
  lastUpdated?: Timestamp;
}

export interface TotalsAggregate {
  totalIn: number;
  totalOut: number;
  netCount: number;
  lastUpdated?: Timestamp;
}

export interface SensorStatus {
  id: string;
  sensorId: string;
  zone: string;
  status: string;
  count?: number;
  updatedAt?: Timestamp;
}

interface ParkingData {
  events: ParkingEventDoc[];
  loadingEvents: boolean;
  daily: DailyAggregate[];
  totals: TotalsAggregate | null;
  currentCount: number | null;
  statuses: SensorStatus[];
  loadingDaily: boolean;
  eventsUpdatedAt: Date | null;
  isLive: boolean;
}

const normalizeHourlyCounts = (data?: Record<string, DocumentData>): HourCount[] => {
  if (!data) return [];
  return Object.entries(data)
    .map(([hour, value]) => {
      const record = value as Record<string, unknown>;
      return {
        hour,
        in: Number(record.in ?? 0),
        out: Number(record.out ?? 0),
        total: Number(record.total ?? Number(record.in ?? 0) + Number(record.out ?? 0)),
        period: String(record.period ?? ""),
      } satisfies HourCount;
    })
    .sort((a, b) => a.hour.localeCompare(b.hour));
};

const normalizeZoneTotals = (data?: Record<string, DocumentData>) => {
  if (!data) return {};
  return Object.entries(data).reduce<Record<string, { in: number; out: number; total: number }>>((acc, [key, value]) => {
    const record = value as Record<string, unknown>;
    acc[key] = {
      in: Number(record.in ?? 0),
      out: Number(record.out ?? 0),
      total: Number(record.total ?? Number(record.in ?? 0) + Number(record.out ?? 0)),
    };
    return acc;
  }, {});
};

const DAILY_DOC_EXCLUDES = new Set(["current", "totals"]);

export const useParkingData = (): ParkingData => {
  const [events, setEvents] = useState<ParkingEventDoc[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [daily, setDaily] = useState<DailyAggregate[]>([]);
  const [loadingDaily, setLoadingDaily] = useState(true);
  const [totals, setTotals] = useState<TotalsAggregate | null>(null);
  const [currentCount, setCurrentCount] = useState<number | null>(null);
  const [statuses, setStatuses] = useState<SensorStatus[]>([]);
  const [eventsUpdatedAt, setEventsUpdatedAt] = useState<Date | null>(null);
  const [isLive, setIsLive] = useState(false);

  useEffect(() => {
    const eventsRef = collection(firestore, "mqttMessages");
    const eventsQuery = query(eventsRef, orderBy("receivedAtUtc", "desc"), limit(50));
    const unsubscribe = onSnapshot(eventsQuery, (snapshot) => {
      setEvents(
        snapshot.docs.map((docSnap) => ({
          ...(docSnap.data() as ParkingEventDoc),
          receivedAtUtc: docSnap.get("receivedAtUtc") ?? undefined,
          receivedAt: docSnap.get("receivedAt") ?? undefined,
        }))
      );
      setLoadingEvents(false);
      setEventsUpdatedAt(new Date());
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!eventsUpdatedAt) {
      setIsLive(false);
      return;
    }
    setIsLive(true);
    const timer = setTimeout(() => setIsLive(false), 30000);
    return () => clearTimeout(timer);
  }, [eventsUpdatedAt]);

  useEffect(() => {
    const statsRef = collection(firestore, "parkingStats");
    const since = new Date();
    // Fetch a longer window so we still show data when the DB hasn't received fresh stats recently
    since.setDate(since.getDate() - 365);
    const sinceKey = since.toISOString().slice(0, 10);
    const statsQuery = query(statsRef, where("date", ">=", sinceKey), orderBy("date", "desc"), limit(30));

    const unsubscribe = onSnapshot(statsQuery, (snapshot) => {
      const nextDaily: DailyAggregate[] = [];
      snapshot.forEach((docSnap) => {
        const id = docSnap.id;
        if (DAILY_DOC_EXCLUDES.has(id) || id.startsWith("status-")) {
          return;
        }
        const data = docSnap.data();
        nextDaily.push({
          date: String(data.date ?? docSnap.id),
          totalIn: Number(data.totalIn ?? 0),
          totalOut: Number(data.totalOut ?? 0),
          netCount: Number(data.netCount ?? 0),
          busiestHour: String(data.busiestHour ?? "--"),
          busiestPeriod: String(data.busiestPeriod ?? "--"),
          busiestCount: Number(data.busiestCount ?? 0),
          hourlyCounts: normalizeHourlyCounts(data.hourlyCounts as Record<string, DocumentData> | undefined),
          zoneTotals: normalizeZoneTotals(data.zoneTotals as Record<string, DocumentData> | undefined),
          lastUpdated: data.lastUpdated as Timestamp | undefined,
        });
      });
      setDaily(nextDaily.sort((a, b) => b.date.localeCompare(a.date)));
      setLoadingDaily(false);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const totalsDoc = doc(firestore, "parkingStats", "totals");
    const unsubscribeTotals = onSnapshot(totalsDoc, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setTotals({
          totalIn: Number(data.totalIn ?? 0),
          totalOut: Number(data.totalOut ?? 0),
          netCount: Number(data.netCount ?? 0),
          lastUpdated: data.lastUpdated as Timestamp | undefined,
        });
      }
    });

    const currentDoc = doc(firestore, "parkingStats", "current");
    const unsubscribeCurrent = onSnapshot(currentDoc, (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        setCurrentCount(Number(data.currentCount ?? 0));
      }
    });

    const statusesQuery = query(collection(firestore, "parkingStats"), where("sensorId", ">", ""));
    const unsubscribeStatuses = onSnapshot(statusesQuery, (snapshot) => {
      const nextStatuses: SensorStatus[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          sensorId: String(data.sensorId ?? ""),
          zone: String(data.zone ?? "unknown"),
          status: String(data.status ?? "unknown"),
          count: data.count !== undefined ? Number(data.count) : undefined,
          updatedAt: data.updatedAt as Timestamp | undefined,
        };
      });
      setStatuses(nextStatuses);
    });

    return () => {
      unsubscribeTotals();
      unsubscribeCurrent();
      unsubscribeStatuses();
    };
  }, []);

  return useMemo(
    () => ({
      events,
      loadingEvents,
      daily,
      totals,
      currentCount,
      statuses,
      loadingDaily,
      eventsUpdatedAt,
      isLive,
    }),
    [events, loadingEvents, daily, totals, currentCount, statuses, loadingDaily, eventsUpdatedAt, isLive]
  );
};
