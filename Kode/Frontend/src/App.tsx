import { useEffect, useMemo, useState } from "react";
import {
  AppBar,
  Box,
  Button,
  Card,
  CardContent,
  Container,
  FormControl,
  IconButton,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Stack,
  Toolbar,
  Typography,
  CircularProgress,
  Divider,
  TextField,
  Alert,
} from "@mui/material";
import LogoutIcon from "@mui/icons-material/Logout";
import { useAuth } from "./context/AuthContext";
import { useParkingData } from "./hooks/useParkingData";
import { KpiCard } from "./components/KpiCard";
import { HourlyChart } from "./components/HourlyChart";
import { DailyTrendChart } from "./components/DailyTrendChart";
import { EventsTable, parseEventPayload } from "./components/EventsTable";
import { StatusGrid } from "./components/StatusGrid";
import { ZoneDistributionChart } from "./components/ZoneDistributionChart";
import { TopHoursCard } from "./components/TopHoursCard";
import { OccupancyGauge } from "./components/OccupancyGauge";
import { RealtimeBadge } from "./components/RealtimeBadge";
import { EventFilterChips } from "./components/EventFilterChips";

type LoginMode = "login" | "register";

type LoginViewProps = {
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (email: string, password: string) => Promise<void>;
};

const LOT_CAPACITY = Number(import.meta.env.VITE_PARKING_CAPACITY ?? 200);

const formatNumber = (value: number | null | undefined) =>
  value === null || value === undefined ? "-" : value.toLocaleString();

const emptyState = (
  <Box
    display="flex"
    flexDirection="column"
    alignItems="center"
    justifyContent="center"
    minHeight="60vh"
    gap={2}
  >
    <CircularProgress />
    <Typography variant="body1" color="text.secondary">
      Loading data from Firestore...
    </Typography>
  </Box>
);

const LoginView = ({ onLogin, onRegister }: LoginViewProps) => {
  const [mode, setMode] = useState<LoginMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (mode === "register") {
        if (password !== confirm) {
          setError("Passwords do not match");
          return;
        }
        await onRegister(email, password);
      } else {
        await onLogin(email, password);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Authentication failed";
      setError(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Box
      minHeight="100vh"
      display="flex"
      flexDirection="column"
      alignItems="center"
      justifyContent="center"
      px={2}
      gap={3}
    >
      <Box textAlign="center">
        <Typography variant="h3" fontWeight={700} gutterBottom>
          Smart Parking Dashboard
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Sign in to access live parking occupancy data.
        </Typography>
      </Box>
      <Paper elevation={4} sx={{ p: 4, width: "100%", maxWidth: 420 }}>
        <Stack component="form" spacing={2} onSubmit={handleSubmit}>
          <TextField
            label="Email"
            type="email"
            fullWidth
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            label="Password"
            type="password"
            fullWidth
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {mode === "register" && (
            <TextField
              label="Confirm password"
              type="password"
              fullWidth
              required
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <Button type="submit" variant="contained" size="large" disabled={submitting}>
            {mode === "login" ? "Sign in" : "Create account"}
          </Button>
          <Button
            type="button"
            variant="text"
            onClick={() => {
              setMode((prev) => (prev === "login" ? "register" : "login"));
              setError(null);
            }}
          >
            {mode === "login"
              ? "Need an account? Create one"
              : "Already have an account? Sign in"}
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
};

const Dashboard = () => {
  const {
    events,
    loadingEvents,
    daily,
    totals,
    currentCount,
    statuses,
    loadingDaily,
    eventsUpdatedAt,
    isLive,
  } = useParkingData();

  const [selectedDate, setSelectedDate] = useState<string | undefined>();
  const [activeFilters, setActiveFilters] = useState<string[]>([]);

  useEffect(() => {
    if (!selectedDate && daily.length > 0) {
      setSelectedDate(daily[0].date);
    }
  }, [daily, selectedDate]);

  const selectedDay = useMemo(
    () => daily.find((day) => day.date === selectedDate) ?? daily[0],
    [daily, selectedDate]
  );

  const filteredEvents = useMemo(() => {
    if (!activeFilters.length) return events;
    return events.filter((event) => {
      const parsed = parseEventPayload(event.payload ?? "");
      return parsed.event ? activeFilters.includes(parsed.event) : false;
    });
  }, [events, activeFilters]);

  const trendText = useMemo(() => {
    if (!selectedDay) return "";
    const previous = daily.find((day) => day.date !== selectedDay.date);
    if (!previous) return "";
    const diff = selectedDay.netCount - previous.netCount;
    if (diff === 0) return "No change vs. previous day";
    const sign = diff > 0 ? "+" : "";
    return `${sign}${diff} net vs. ${previous.date}`;
  }, [daily, selectedDay]);

  const liveTimestamp = eventsUpdatedAt ? eventsUpdatedAt.toLocaleTimeString() : "--";
  const occupancyValue = currentCount ?? selectedDay?.netCount ?? 0;

  if ((loadingDaily && !daily.length) || !selectedDay) {
    return emptyState;
  }

  return (
    <Stack spacing={4} py={4}>
      <Stack direction={{ xs: "column", lg: "row" }} spacing={3}>
        <Box flex={1}>
          <OccupancyGauge
            current={Math.max(occupancyValue, 0)}
            capacity={LOT_CAPACITY}
            trend={trendText}
          />
        </Box>
        <Box flex={1} display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }} gap={2}>
          <KpiCard
            title="Entries Today"
            value={formatNumber(selectedDay.totalIn)}
            subtitle="Total vehicles entered"
          />
          <KpiCard
            title="Exits Today"
            value={formatNumber(selectedDay.totalOut)}
            subtitle="Total vehicles exited"
          />
          <KpiCard
            title="Net Movement"
            value={formatNumber(selectedDay.netCount)}
            subtitle="Entries minus exits"
          />
          <Card elevation={4}>
            <CardContent>
              <Stack spacing={1}>
                <Typography variant="subtitle2" color="text.secondary">
                  Stream status
                </Typography>
                <RealtimeBadge live={isLive} />
                <Typography variant="body2" color="text.secondary">
                  Last update: {liveTimestamp}
                </Typography>
              </Stack>
            </CardContent>
          </Card>
        </Box>
      </Stack>

      <Paper elevation={3} sx={{ p: 3 }}>
        <Stack direction={{ xs: "column", md: "row" }} spacing={3} alignItems={{ md: "center" }}>
          <Box flex={1}>
            <Typography variant="h6" gutterBottom>
              Daily overview
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Select a day to update hourly charts and zone breakdown. Use filters to focus the live feed.
            </Typography>
          </Box>
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel id="day-select-label">Day</InputLabel>
            <Select
              labelId="day-select-label"
              label="Day"
              value={selectedDay?.date ?? ""}
              onChange={(event) => setSelectedDate(event.target.value)}
            >
              {daily.map((day) => (
                <MenuItem key={day.date} value={day.date}>
                  {day.date}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Stack direction="row" spacing={2} flexWrap="wrap">
          <EventFilterChips active={activeFilters} onChange={setActiveFilters} />
        </Stack>
        <Stack spacing={0.5} mt={2}>
          {Object.entries(selectedDay.zoneTotals ?? {}).map(([zone, totals]) => (
            <Typography key={zone} variant="body2" color="text.secondary">
              {zone.toUpperCase()}: {totals.in} in / {totals.out} out (total {totals.total})
            </Typography>
          ))}
        </Stack>
      </Paper>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "repeat(2, minmax(0, 1fr))" }} gap={3}>
        <HourlyChart data={selectedDay.hourlyCounts} />
        <DailyTrendChart daily={daily.slice(0, 14)} />
      </Box>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", lg: "repeat(2, minmax(0, 1fr))" }} gap={3}>
        <ZoneDistributionChart zones={selectedDay.zoneTotals} />
        <TopHoursCard hours={selectedDay.hourlyCounts} />
      </Box>

      <Box display="grid" gridTemplateColumns={{ xs: "1fr", xl: "1fr 1fr" }} gap={3}>
        <EventsTable events={filteredEvents} loading={loadingEvents} />
        <StatusGrid statuses={statuses} />
      </Box>

      {totals && (
        <Paper elevation={3} sx={{ p: 3 }}>
          <Typography variant="subtitle1" gutterBottom>
            Lifetime totals
          </Typography>
          <Stack direction={{ xs: "column", md: "row" }} spacing={4}>
            <Typography variant="body2" color="text.secondary">
              Total entries: {formatNumber(totals.totalIn)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Total exits: {formatNumber(totals.totalOut)}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Net balance: {formatNumber(totals.netCount)}
            </Typography>
          </Stack>
        </Paper>
      )}
    </Stack>
  );
};

const App = () => {
  const { user, loading, login, register, logout } = useAuth();

  if (loading) {
    return emptyState;
  }

  if (!user) {
    return <LoginView onLogin={login} onRegister={register} />;
  }

  return (
    <Box minHeight="100vh" display="flex" flexDirection="column">
      <AppBar position="static" color="transparent" elevation={0}>
        <Toolbar>
          <Typography variant="h6" flexGrow={1} fontWeight={700}>
            Smart Parking Dashboard
          </Typography>
          <Stack direction="row" spacing={2} alignItems="center">
            <Typography variant="body2" color="text.secondary">
              {user.email}
            </Typography>
            <IconButton color="inherit" onClick={logout}>
              <LogoutIcon />
            </IconButton>
          </Stack>
        </Toolbar>
      </AppBar>
      <Container maxWidth="xl" sx={{ pb: 6, flexGrow: 1 }}>
        <Dashboard />
      </Container>
    </Box>
  );
};

export default App;
