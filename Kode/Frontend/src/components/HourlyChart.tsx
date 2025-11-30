import { Card, CardContent, Typography } from "@mui/material";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import type { HourCount } from "../hooks/useParkingData";

type HourlyChartProps = {
  data: HourCount[];
};

export const HourlyChart = ({ data }: HourlyChartProps) => (
  <Card elevation={3} sx={{ height: 360 }}>
    <CardContent sx={{ height: "100%" }}>
      <Typography variant="h6" gutterBottom>
        Hourly Traffic (Selected Day)
      </Typography>
      <ResponsiveContainer width="100%" height="90%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.1)" />
          <XAxis dataKey="hour" />
          <YAxis allowDecimals={false} />
          <Tooltip />
          <Legend />
          <Bar dataKey="in" stackId="a" fill="#4caf50" name="Entries" />
          <Bar dataKey="out" stackId="a" fill="#ef5350" name="Exits" />
        </BarChart>
      </ResponsiveContainer>
    </CardContent>
  </Card>
);
