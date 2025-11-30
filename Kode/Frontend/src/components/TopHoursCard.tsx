import { Card, CardContent, List, ListItem, ListItemText, Typography } from "@mui/material";
import type { HourCount } from "../hooks/useParkingData";

type TopHoursCardProps = {
  hours: HourCount[];
  limit?: number;
};

export const TopHoursCard = ({ hours, limit = 5 }: TopHoursCardProps) => {
  const top = hours
    .filter((hour) => hour.total > 0)
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);

  if (!top.length) {
    return null;
  }

  return (
    <Card elevation={3}>
      <CardContent>
        <Typography variant="h6" gutterBottom>
          Peak Hours
        </Typography>
        <List>
          {top.map((hour) => (
            <ListItem key={hour.hour} disableGutters>
              <ListItemText
                primary={`${hour.period || `${hour.hour}:00`} · ${hour.total.toLocaleString()} events`}
                secondary={`Entries: ${hour.in.toLocaleString()} • Exits: ${hour.out.toLocaleString()}`}
              />
            </ListItem>
          ))}
        </List>
      </CardContent>
    </Card>
  );
};
