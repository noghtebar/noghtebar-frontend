"use client";
import { useState } from "react";
import {
  Accordion,
  AccordionDetails,
  AccordionSummary,
  Box,
  MenuItem,
  TextField,
} from "@mui/material";
import { ChevronDown } from "lucide-react";
import { faqs } from "@/lib/public-content";
import PublicMaterial from "./public-material";

export default function FAQ() {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("همه");
  const rows = faqs.filter(
    (f) =>
      (role === "همه" || f.role === role) &&
      (f.q + " " + f.a).includes(query.trim()),
  );
  return (
    <PublicMaterial>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: { sm: "2fr 1fr" },
          gap: 2,
          mb: 3,
        }}
      >
        <TextField
          id="faq-search"
          label="جست‌وجوی پرسش"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="مدارک، نصب، پیگیری…"
        />
        <TextField
          id="faq-role"
          select
          label="موضوع"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          {["همه", ...new Set(faqs.map((f) => f.role))].map((r) => (
            <MenuItem key={r} value={r}>
              {r}
            </MenuItem>
          ))}
        </TextField>
      </Box>
      {rows.map((f) => (
        <Accordion key={f.q} variant="outlined" disableGutters>
          <AccordionSummary
            expandIcon={<ChevronDown size={20} />}
            id={"faq-q-" + faqs.indexOf(f)}
            aria-controls={"faq-a-" + faqs.indexOf(f)}
          >
            {f.q}
          </AccordionSummary>
          <AccordionDetails>{f.a}</AccordionDetails>
        </Accordion>
      ))}
      {!rows.length && (
        <p role="status">
          پرسشی با این عبارت پیدا نشد. از فرم تماس یا پشتیبانی حساب کمک بگیرید.
        </p>
      )}
    </PublicMaterial>
  );
}
