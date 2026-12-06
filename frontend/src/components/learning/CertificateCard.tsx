import { useQuery } from "@tanstack/react-query";
import { Award, Download, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api";
import { downloadCertificatePdf } from "@/lib/certificate";
import type { Certificate } from "@/lib/types";
import { cn } from "@/lib/utils";

export const certificateKey = ["certificate"] as const;

/** Locked progress card until every topic is green; then a downloadable certificate. */
export default function CertificateCard() {
  const q = useQuery({ queryKey: certificateKey, queryFn: () => apiGet<Certificate>("/student/certificate") });
  const c = q.data;
  if (!c || c.total === 0) return null;
  const pct = Math.round((c.mastered / c.total) * 100);

  if (!c.eligible) {
    return (
      <section className="rounded-2xl border border-slate-200 bg-panel p-5 shadow-[0_2px_12px_rgba(15,23,42,0.04)]" data-testid="certificate-locked">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-slate-100 text-slate-500">
            <Lock className="size-5" />
          </span>
          <div className="flex-1">
            <p className="font-heading text-base font-semibold text-ink">Progress Certificate</p>
            <p className="text-xs text-slate-500" data-testid="certificate-progress-text">
              Turn every topic green to unlock it · {c.mastered}/{c.total} green
            </p>
          </div>
        </div>
        <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
          <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-[width] duration-500" style={{ width: `${pct}%` }} />
        </div>
      </section>
    );
  }

  return (
    <section
      className="relative overflow-hidden rounded-3xl border-2 border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50 p-6 text-center shadow-xl sm:p-8"
      data-testid="certificate-card"
    >
      <span className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-amber-200/40 blur-2xl" />
      <span className="mx-auto grid size-16 place-items-center rounded-2xl border-4 border-amber-200 bg-amber-500 text-ink shadow-lg">
        <Award className="size-8" />
      </span>
      <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.2em] text-amber-700">Certificate unlocked</p>
      <h2 className="mt-1 font-heading text-2xl font-bold text-ink">Every topic is green, {c.studentName.split(" ")[0]}!</h2>
      <p className="mt-1 text-sm text-slate-600">You proved real understanding of {c.subject}, not just watched videos.</p>
      <div className="mt-4 flex flex-wrap justify-center gap-1.5">
        {c.topics.map((t) => (
          <span key={t.id} className={cn("rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800")}>
            {t.title}
          </span>
        ))}
      </div>
      <Button
        className="mt-6 h-11 gap-2 rounded-xl bg-slate-900 px-6 text-white shadow-md hover:bg-slate-800"
        onClick={() => downloadCertificatePdf(c)}
        data-testid="certificate-download-button"
      >
        <Download className="size-4" /> Download certificate (PDF)
      </Button>
      <p className="mt-3 font-mono text-[11px] text-slate-500" data-testid="certificate-id">
        {c.certificateId}
      </p>
    </section>
  );
}
