import { Chip, Stack } from "@mui/material";

const EVENT_LABELS: Record<string, string> = {
  vehicle_entered: "Vehicle Entered",
  vehicle_exited: "Vehicle Exited",
  motion_cleared: "Motion Cleared",
};

type EventFilterChipsProps = {
  active: string[];
  onChange: (next: string[]) => void;
};

export const EventFilterChips = ({ active, onChange }: EventFilterChipsProps) => {
  const toggle = (key: string) => {
    if (active.includes(key)) {
      onChange(active.filter((item) => item !== key));
    } else {
      onChange([...active, key]);
    }
  };

  return (
    <Stack direction="row" spacing={1} flexWrap="wrap">
      {Object.entries(EVENT_LABELS).map(([key, label]) => (
        <Chip
          key={key}
          label={label}
          color={active.includes(key) ? "primary" : "default"}
          variant={active.includes(key) ? "filled" : "outlined"}
          onClick={() => toggle(key)}
          sx={{ borderRadius: 2 }}
        />
      ))}
    </Stack>
  );
};
