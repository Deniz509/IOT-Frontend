import {
  Box,
  Chip,
  CircularProgress,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { Timestamp } from "firebase/firestore";
import type { ParkingEventDoc } from "../hooks/useParkingData";

export type EventsTableProps = {
  events: ParkingEventDoc[];
  loading: boolean;
};

export interface ParsedPayload {
  sensorId?: string;
  event?: string;
  count?: number;
  timestamp?: string;
}

const EVENT_COLORS: Record<string, "primary" | "success" | "error" | "warning"> = {
  vehicle_entered: "success",
  vehicle_exited: "error",
  motion_cleared: "warning",
};

export const parseEventPayload = (payload: string): ParsedPayload => {
  try {
    const data = JSON.parse(payload);
    return {
      sensorId: data.sensorId,
      event: data.event,
      count: data.count,
      timestamp: data.timestamp,
    };
  } catch (err) {
    return {};
  }
};

const formatTimestamp = (value?: string | Timestamp) => {
  if (!value) return "";
  if (typeof value === "string") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString();
    }
    return value;
  }
  return value.toDate().toLocaleString();
};

export const EventsTable = ({ events, loading }: EventsTableProps) => {
  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" height={200}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <TableContainer component={Paper} elevation={3} sx={{ maxHeight: 460 }}>
      <Table stickyHeader size="small">
        <TableHead>
          <TableRow>
            <TableCell>Time</TableCell>
            <TableCell>Broker</TableCell>
            <TableCell>Topic</TableCell>
            <TableCell>Sensor</TableCell>
            <TableCell>Event</TableCell>
            <TableCell align="right">Count</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {events.map((event) => {
            const parsed = parseEventPayload(event.payload ?? "");
            const time = formatTimestamp(parsed.timestamp ?? event.receivedAtUtc ?? event.receivedAt);
            const key = `${event.broker}-${event.topic}-${event.receivedAtUtc ?? Math.random()}`;
            const severity = parsed.event ? EVENT_COLORS[parsed.event] ?? "primary" : "primary";
            return (
              <TableRow key={key} hover sx={{ "&:hover": { backgroundColor: "rgba(32, 201, 151, 0.05)" } }}>
                <TableCell width={180}>{time}</TableCell>
                <TableCell>{event.broker}</TableCell>
                <TableCell>{event.topic}</TableCell>
                <TableCell>{parsed.sensorId ?? "-"}</TableCell>
                <TableCell>
                  {parsed.event ? (
                    <Chip
                      label={parsed.event.replace("_", " ")}
                      color={severity}
                      size="small"
                      variant="outlined"
                      sx={{ borderRadius: 2, textTransform: "capitalize" }}
                    />
                  ) : (
                    "-"
                  )}
                </TableCell>
                <TableCell align="right">{parsed.count ?? "-"}</TableCell>
              </TableRow>
            );
          })}
          {events.length === 0 && (
            <TableRow>
              <TableCell colSpan={6}>
                <Typography variant="body2" color="text.secondary" align="center" py={2}>
                  No events yet.
                </Typography>
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
};
