import { useState } from "react";
import { Camera, CheckCircle2, EyeOff, Hourglass, Loader2, Maximize, MonitorX, ShieldCheck, Siren, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { AltStatus } from "@/lib/types";

interface Props {
  topicTitle: string;
  altStatus: AltStatus;
  starting: boolean;
  cameraError: string | null;
  cameraPermission: PermissionState | "unknown";
  requireFullscreen: boolean;
  requestingAlt: boolean;
  onStart: (parentConsent: boolean) => void;
  onRequestAlt: () => void;
  onStartAlt: () => void;
}

const MONITORED = [
  { icon: Camera, text: "Your camera shows a live preview while you answer. It must stay on the whole time." },
  { icon: Siren, text: "If the camera is turned off, disconnected or blocked, a siren sounds and the test pauses until it's back." },
  { icon: Maximize, text: "The test runs in full screen. While you're away from it, the questions are hidden." },
  { icon: MonitorX, text: "Switching tabs, leaving the window or leaving full screen pauses the test." },
  { icon: UserX, text: "On-device face checks: no face for 10 seconds or more than one face in view." },
];

export default function IntegrityConsent(props: Props) {
  const { topicTitle, altStatus, starting, cameraError, cameraPermission, requireFullscreen, requestingAlt, onStart, onRequestAlt, onStartAlt } = props;
  const [agree, setAgree] = useState(false);
  const [under18, setUnder18] = useState(false);
  const [declined, setDeclined] = useState(altStatus === "approved" || altStatus === "requested");

  return (
    <div className="mx-auto grid max-w-5xl gap-6 lg:grid-cols-[1.3fr_1fr]" data-testid="integrity-consent">
      <section className="rounded-2xl border border-slate-200 bg-panel p-6 sm:p-8">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-amber-700">Integrity Mode · {topicTitle}</p>
        <h1 className="mt-3 font-heading text-2xl font-black tracking-tight text-ink sm:text-3xl">Before you start</h1>
        <p className="mt-2 text-sm text-slate-600">Here is exactly what is monitored during the test and conclusion screens.</p>

        <ul className="mt-6 flex flex-col gap-3">
          {MONITORED.map(({ icon: Icon, text }) => (
            <li key={text} className="flex gap-3 rounded-xl border border-slate-200 bg-surface-muted p-3 text-sm text-slate-700">
              <Icon className="mt-0.5 size-4 shrink-0 text-brand-deep" />
              {text}
            </li>
          ))}
        </ul>

        <div className="mt-4 rounded-xl border border-red-200 bg-gradient-to-br from-red-50 to-amber-50 p-4 text-sm text-red-800" data-testid="warning-rule">
          <p className="font-semibold">3 violations terminate the test</p>
          <p className="mt-1 text-red-800/80">
            The first two violations show a warning. On the third, the camera stops, the test ends immediately and your teacher is notified.
            A terminated test is not scored red; your teacher decides whether to allow a retake or keep it terminated.
          </p>
        </div>

        <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700" data-testid="privacy-guarantee">
          <p className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="size-4 text-emerald-600" /> Your privacy
          </p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-emerald-700">
            <li>Video is processed on this device only. It is never recorded, uploaded or stored.</li>
            <li>Only the event type, time and duration are saved for your teacher to review.</li>
            <li>A single warning never changes your score — your teacher sees the full record.</li>
            <li>The camera turns off as soon as the session ends.</li>
          </ul>
        </div>

        <div className="mt-6 flex flex-col gap-3">
          <Label className="flex items-start gap-3 text-sm font-normal text-ink">
            <Checkbox checked={agree} onCheckedChange={(v) => setAgree(Boolean(v))} data-testid="consent-checkbox" />
            I understand what is monitored and I agree to use Integrity Mode for this test.
          </Label>
          <Label className="flex items-start gap-3 text-sm font-normal text-slate-600">
            <Checkbox checked={under18} onCheckedChange={(v) => setUnder18(Boolean(v))} data-testid="parent-consent-checkbox" />
            (Optional) I am under 18 and my parent or guardian has given consent.
          </Label>
        </div>

        {cameraPermission === "denied" && !cameraError && (
          <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900" role="status" data-testid="camera-permission-denied">
            Camera access is blocked for this site. Click the camera or lock icon in your browser's address bar, choose
            <strong> Allow</strong>, then try again.
          </p>
        )}
        {cameraError && (
          <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert" data-testid="camera-error">
            {cameraError}
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <Button size="lg" className="h-11 active:scale-[0.98]" disabled={!agree || starting} onClick={() => onStart(under18)} data-testid="start-integrity-test-button">
            {starting ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            {requireFullscreen ? "Turn on camera & start in full screen" : "Turn on camera & start"}
          </Button>
          <Button
            size="lg"
            variant="ghost"
            className="h-11 text-slate-600 hover:bg-slate-100 hover:text-ink"
            onClick={() => setDeclined(true)}
            data-testid="decline-consent-button"
          >
            <EyeOff className="size-4" /> I don't consent
          </Button>
        </div>
      </section>

      <aside className="flex flex-col gap-4">
        {declined ? (
          <div className="rounded-2xl border border-slate-200 bg-panel p-6" data-testid="alternative-panel">
            <h2 className="font-heading text-lg font-semibold text-ink">Teacher-approved alternative</h2>
            <p className="mt-2 text-sm text-slate-600">
              You can take a no-camera version of this test once your teacher approves it. Nothing is monitored in that version.
            </p>
            {altStatus === "approved" ? (
              <>
                <p className="mt-4 flex items-center gap-2 text-sm text-emerald-700" data-testid="alt-status-approved">
                  <CheckCircle2 className="size-4" /> Your teacher approved a no-camera test.
                </p>
                <Button className="mt-4 w-full" onClick={onStartAlt} disabled={starting} data-testid="start-alternative-test-button">
                  {starting && <Loader2 className="size-4 animate-spin" />} Start no-camera test
                </Button>
              </>
            ) : altStatus === "requested" ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-amber-700" data-testid="alt-status-requested">
                <Hourglass className="size-4" /> Request sent — waiting for your teacher to approve it.
              </p>
            ) : (
              <>
                {altStatus === "declined" && (
                  <p className="mt-4 text-sm text-red-700" data-testid="alt-status-declined">
                    Your last request was declined. You can ask again or use Integrity Mode.
                  </p>
                )}
                <Button variant="outline" className="mt-4 w-full border-slate-300 bg-transparent hover:border-brand hover:text-brand-deep" onClick={onRequestAlt} disabled={requestingAlt} data-testid="request-alternative-button">
                  {requestingAlt && <Loader2 className="size-4 animate-spin" />} Ask my teacher for a no-camera test
                </Button>
              </>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-panel p-6 text-sm text-slate-600">
            <h2 className="font-heading text-lg font-semibold text-ink">What happens next</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5">
              <li>Answer 5 multiple-choice questions.</li>
              <li>Write a short conclusion in your own words (pasting is turned off).</li>
              <li>The AI checks your answers and conclusion against the topic's key points and gives a signal.</li>
            </ol>
            <p className="mt-4 text-xs text-slate-500">You have 15 minutes. The timer pauses whenever the test is paused.</p>
          </div>
        )}
      </aside>
    </div>
  );
}
