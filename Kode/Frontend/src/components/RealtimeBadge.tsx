import { Chip } from "@mui/material";
import FlashOnIcon from "@mui/icons-material/FlashOn";

type RealtimeBadgeProps = {
  live: boolean;
};

export const RealtimeBadge = ({ live }: RealtimeBadgeProps) => (
  <Chip
    icon={<FlashOnIcon fontSize="small" />}
    label={live ? "Streaming live" : "Paused"}
    color={live ? "success" : "default"}
    variant={live ? "filled" : "outlined"}
    sx={{ borderRadius: 2 }}
  />
);
