import { Card, CardContent, Typography } from "@mui/material";

type KpiCardProps = {
  title: string;
  value: string | number;
  subtitle?: string;
};

export const KpiCard = ({ title, value, subtitle }: KpiCardProps) => (
  <Card elevation={3} sx={{ height: "100%" }}>
    <CardContent>
      <Typography variant="subtitle2" color="text.secondary" gutterBottom>
        {title}
      </Typography>
      <Typography variant="h4" fontWeight={700} gutterBottom>
        {value}
      </Typography>
      {subtitle && (
        <Typography variant="body2" color="text.secondary">
          {subtitle}
        </Typography>
      )}
    </CardContent>
  </Card>
);
