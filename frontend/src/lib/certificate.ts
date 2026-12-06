import { jsPDF } from "jspdf";
import type { Certificate } from "@/lib/types";

const AMBER: [number, number, number] = [245, 158, 11];
const ORANGE: [number, number, number] = [234, 88, 12];
const INK: [number, number, number] = [15, 23, 42];
const MUTED: [number, number, number] = [71, 85, 105];
const EMERALD: [number, number, number] = [5, 150, 105];

function fmtDate(iso: string | null): string {
  const d = iso ? new Date(iso) : new Date();
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
}

/** Draws a landscape A4 certificate with vector shapes and downloads it as a PDF. */
export function downloadCertificatePdf(cert: Certificate): void {
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  // warm background + graded band
  doc.setFillColor(251, 251, 249);
  doc.rect(0, 0, W, H, "F");
  const steps = 40;
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    doc.setFillColor(
      Math.round(AMBER[0] + (ORANGE[0] - AMBER[0]) * t),
      Math.round(AMBER[1] + (ORANGE[1] - AMBER[1]) * t),
      Math.round(AMBER[2] + (ORANGE[2] - AMBER[2]) * t),
    );
    doc.rect((W / steps) * i, 0, W / steps + 0.5, 9, "F");
  }
  doc.setDrawColor(...AMBER);
  doc.setLineWidth(1.2);
  doc.roundedRect(12, 18, W - 24, H - 30, 6, 6, "S");
  doc.setLineWidth(0.3);
  doc.setDrawColor(253, 230, 138);
  doc.roundedRect(16, 22, W - 32, H - 38, 4, 4, "S");

  // badge
  doc.setFillColor(...AMBER);
  doc.roundedRect(W / 2 - 11, 30, 22, 22, 5, 5, "F");
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("LT", W / 2, 44, { align: "center" });

  doc.setFontSize(10);
  doc.setTextColor(180, 83, 9);
  doc.text("LEARNTRACE AI  ·  CERTIFICATE OF UNDERSTANDING", W / 2, 62, { align: "center", charSpace: 0.8 });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(...MUTED);
  doc.text("This certifies that", W / 2, 76, { align: "center" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(32);
  doc.setTextColor(...INK);
  doc.text(cert.studentName, W / 2, 92, { align: "center" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(...MUTED);
  doc.text(
    `has shown genuine understanding of every topic in ${cert.subject} — verified by monitored tests,`,
    W / 2,
    104,
    { align: "center" },
  );
  doc.text("written explanations and AI evaluation, not just watched videos.", W / 2, 111, { align: "center" });

  // topics row
  const topics = cert.topics.slice(0, 8);
  const colW = Math.min(46, (W - 60) / Math.max(1, topics.length));
  const startX = W / 2 - (colW * topics.length) / 2;
  topics.forEach((t, i) => {
    const x = startX + colW * i;
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(167, 243, 208);
    doc.roundedRect(x + 2, 122, colW - 4, 22, 3, 3, "FD");
    doc.setTextColor(...EMERALD);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(t.title, colW - 8).slice(0, 2), x + colW / 2, 130, { align: "center" });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.text(t.score != null ? `Green · ${t.score}/100` : "Green", x + colW / 2, 140, { align: "center" });
  });

  // footer
  doc.setDrawColor(203, 213, 225);
  doc.line(40, H - 34, 110, H - 34);
  doc.line(W - 110, H - 34, W - 40, H - 34);
  doc.setFontSize(10);
  doc.setTextColor(...INK);
  doc.setFont("helvetica", "bold");
  doc.text(fmtDate(cert.issuedAt), 75, H - 38, { align: "center" });
  doc.text(cert.certificateId ?? "", W - 75, H - 38, { align: "center" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...MUTED);
  doc.text("Date issued", 75, H - 29, { align: "center" });
  doc.text("Certificate ID", W - 75, H - 29, { align: "center" });

  const safe = cert.studentName.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "student";
  doc.save(`LearnTrace-certificate-${safe}.pdf`);
}
