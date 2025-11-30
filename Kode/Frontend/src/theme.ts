import { createTheme } from "@mui/material/styles";

export const theme = createTheme({
  palette: {
    mode: "dark",
    primary: {
      main: "#20c997",
      light: "#6be0be",
      dark: "#0e9e71",
    },
    secondary: {
      main: "#4dabf7",
      light: "#74c0fc",
      dark: "#1c7ed6",
    },
    background: {
      default: "#050b18",
      paper: "rgba(20, 26, 38, 0.85)",
    },
    success: {
      main: "#51cf66",
    },
    error: {
      main: "#ff6b6b",
    },
    warning: {
      main: "#ffd43b",
    },
  },
  typography: {
    fontFamily: "'InterVariable', 'Inter', 'Roboto', 'Helvetica', 'Arial', sans-serif",
    h3: {
      fontWeight: 700,
    },
    h6: {
      fontWeight: 600,
    },
    button: {
      textTransform: "none",
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 18,
  },
  components: {
    MuiCard: {
      styleOverrides: {
        root: {
          backgroundImage: "linear-gradient(135deg, rgba(22, 30, 46, 0.95), rgba(12, 17, 30, 0.95))",
          backdropFilter: "blur(12px)",
          border: "1px solid rgba(255, 255, 255, 0.05)",
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: "linear-gradient(135deg, rgba(22, 30, 46, 0.92), rgba(12, 17, 30, 0.92))",
          backdropFilter: "blur(10px)",
        },
      },
    },
  },
});
