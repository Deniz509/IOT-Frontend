import { Card, CardContent, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { useState } from "react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from "recharts";
import type { DailyAggregate } from "../hooks/useParkingData";

type DailyTrendChartProps = {
  daily: DailyAggregate[];
};

export const DailyTrendChart = ({ daily }: DailyTrendChartProps) => {
  const [metric, setMetric] = useState<"net" | "in" | "out">("net");
  const chartData = daily
    .slice()
    .reverse()
    .map((day) => ({
      date: day.date.slice(5),
      entries: day.totalIn,
      exits: day.totalOut,
      net: day.netCount,
    }));

  return (
    <Card elevation={3} sx={{ height: 360 }}>
      <CardContent sx={{ height: "100%", display: "flex", flexDirection: "column" }}>
        <Typography variant="h6" gutterBottom>
          Daily Trends
        </Typography>
        <ToggleButtonGroup
          size="small"
          value={metric}
          exclusive
          onChange={(_, val) => val && setMetric(val)}
          sx={{ alignSelf: "flex-end", mb: 1 }}
        >
          <ToggleButton value="net">Net</ToggleButton>
          <ToggleButton value="in">Entries</ToggleButton>
          <ToggleButton value="out">Exits</ToggleButton>
        </ToggleButtonGroup>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
            <XAxis dataKey="date" />
            <YAxis allowDecimals={false} />
            <Tooltip />
            <Legend />
            {(metric === "net" || metric === "in") && <Line type="monotone" dataKey="entries" stroke="#4caf50" name="Entries" strokeWidth={2} />}
            {(metric === "net" || metric === "out") && <Line type="monotone" dataKey="exits" stroke="#ef5350" name="Exits" strokeWidth={2} />}
            {metric === "net" && <Line type="monotone" dataKey="net" stroke="#03a9f4" name="Net" strokeWidth={2} dot={false} />}
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};
