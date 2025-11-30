import { Card, CardContent, Stack, Typography } from "@mui/material";
import {
  RadialBarChart,
  RadialBar,
  ResponsiveContainer,
  PolarAngleAxis,
} from "recharts";

const buildGaugeData = (value: number, max: number) => {
  const pct = Math.min(Math.max(value / max, 0), 1);
  return [
    {
      name: "occupancy",
      value: pct * 100,
      fill: "url(#gaugeGradient)",
    },
  ];
};

type OccupancyGaugeProps = {
  current: number;
  capacity: number;
  trend?: string;
};

export const OccupancyGauge = ({ current, capacity, trend }: OccupancyGaugeProps) => {
  const data = buildGaugeData(current, capacity || 1);
  const pct = Math.round((current / (capacity || 1)) * 100);

  return (
    <Card elevation={4} sx={{ height: "100%" }}>
      <CardContent sx={{ height: "100%" }}>
        <Typography variant="subtitle2" color="text.secondary" gutterBottom>
          Live Occupancy
        </Typography>
        <Stack direction={{ xs: "column", md: "row" }} alignItems="center" spacing={3}>
          <BoxWithGauge data={data} pct={pct} />
          <Stack spacing={1}>
            <Typography variant="h3" fontWeight={700}>
              {current.toLocaleString()} / {capacity.toLocaleString()}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {pct}% of configured capacity
            </Typography>
            {trend && (
              <Typography variant="body2" color="success.main">
                {trend}
              </Typography>
            )}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
};

type BoxWithGaugeProps = {
  data: { name: string; value: number; fill: string }[];
  pct: number;
};

const BoxWithGauge = ({ data, pct }: BoxWithGaugeProps) => (
  <Stack sx={{ width: 220, height: 220, position: "relative" }} alignItems="center" justifyContent="center">
    <ResponsiveContainer width="100%" height="100%">
      <RadialBarChart
        innerRadius="60%"
        outerRadius="100%"
        startAngle={225}
        endAngle={-45}
        data={data}
      >
        <defs>
          <linearGradient id="gaugeGradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#20c997" />
            <stop offset="100%" stopColor="#4dabf7" />
          </linearGradient>
        </defs>
        <PolarAngleAxis
          type="number"
          domain={[0, 100]}
          tick={false}
        />
        <RadialBar
          dataKey="value"
          cornerRadius={10}
          background={{ fill: "rgba(255,255,255,0.06)" }}
        />
      </RadialBarChart>
    </ResponsiveContainer>
    <Typography variant="h5" fontWeight={700} position="absolute">
      {pct}%
    </Typography>
  </Stack>
);

