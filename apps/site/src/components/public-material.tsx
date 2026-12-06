"use client";
import type { ReactNode } from "react";
import { AppRouterCacheProvider } from "@mui/material-nextjs/v16-appRouter";
import { createTheme, ThemeProvider } from "@mui/material/styles";
import rtlPlugin from "@mui/stylis-plugin-rtl";
import { prefixer } from "stylis";
const theme = createTheme({
  direction: "rtl",
  palette: { primary: { main: "#076570" } },
  typography: { fontFamily: "Vazirmatn, Arial, sans-serif" },
  shape: { borderRadius: 12 },
});

export default function PublicMaterial({ children }: { children: ReactNode }) {
  return (
    <AppRouterCacheProvider
      options={{ key: "public-rtl", stylisPlugins: [prefixer, rtlPlugin] }}
    >
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </AppRouterCacheProvider>
  );
}
