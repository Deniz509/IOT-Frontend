import { Card, CardContent, Typography } from "@mui/material";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip, Legend } from "recharts";

type ZoneDistributionChartProps = {
  zones: Record<string, { in: number; out: number; total: number }>;
};

const COLORS = ["#20c997", "#4dabf7", "#ffd43b", "#ff6b6b", "#845ef7"];

export const ZoneDistributionChart = ({ zones }: ZoneDistributionChartProps) => {
  const data = Object.entries(zones).map(([name, values]) => ({
    name: name.toUpperCase(),
    value: values.total,
  }));

  if (!data.length) {
    return null;
  }

  return (
    <Card elevation={3} sx={{ height: 360 }}>
      <CardContent sx={{ height: "100%" }}>
        <Typography variant="h6" gutterBottom>
          Zone Distribution
        </Typography>
        <ResponsiveContainer width="100%" height="90%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="55%"
              outerRadius="80%"
              paddingAngle={5}
            >
              {data.map((entry, index) => (
                <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip formatter={(value: number) => value.toLocaleString()} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
};
