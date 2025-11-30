import { Box, Card, CardContent, Chip, Typography } from "@mui/material";
import type { SensorStatus } from "../hooks/useParkingData";

type StatusGridProps = {
  statuses: SensorStatus[];
};

const statusColor = (status: string) => {
  switch (status.toLowerCase()) {
    case "online":
      return "success";
    case "offline":
      return "error";
    default:
      return "warning";
  }
};

export const StatusGrid = ({ statuses }: StatusGridProps) => {
  if (!statuses.length) {
    return (
      <Card elevation={2}>
        <CardContent>
          <Typography variant="body2" color="text.secondary">
            No status updates yet.
          </Typography>
        </CardContent>
      </Card>
    );
  }

  return (
    <Box display="grid" gridTemplateColumns={{ xs: "1fr", sm: "repeat(2, 1fr)" }} gap={2}>
      {statuses.map((status) => (
        <Card key={status.id} elevation={2}>
          <CardContent>
            <Typography variant="subtitle2" color="text.secondary" gutterBottom>
              {status.zone.toUpperCase()} / {status.sensorId}
            </Typography>
            <Chip label={status.status} color={statusColor(status.status)} sx={{ mb: 1 }} />
            {status.count !== undefined && (
              <Typography variant="body2" color="text.secondary">
                Count reported: {status.count}
              </Typography>
            )}
            {status.updatedAt && (
              <Typography variant="caption" color="text.secondary">
                Updated: {status.updatedAt.toDate().toLocaleString()}
              </Typography>
            )}
          </CardContent>
        </Card>
      ))}
    </Box>
  );
};
