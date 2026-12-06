import type { RefObject } from "react";
import { Loader2, ShieldCheck, VideoOff } from "lucide-react";
import type { FaceStatus } from "./useIntegrity";
import { cn } from "@/lib/utils";

const FACE_TEXT: Record<FaceStatus, string> = {
  loading: "Starting face check…",
  ok: "Integrity active",
  no_face: "We can't see your face",
  multiple: "More than one face",
  unavailable: "Face check unavailable",
};

export default function CameraPreview({
  videoRef,
  cameraOn,
  face,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  cameraOn: boolean;
  face: FaceStatus;
}) {
  const warn = face === "no_face" || face === "multiple";
  return (
    <div
      className={cn(
        "fixed bottom-4 right-4 z-40 w-40 overflow-hidden rounded-xl border-2 bg-black shadow-2xl sm:w-56",
        !cameraOn ? "border-red-500" : warn ? "border-amber-400" : "border-emerald-400",
      )}
      data-testid="camera-preview"
      data-face={face}
    >
      <div className="relative aspect-[4/3]">
        <video ref={videoRef} autoPlay muted playsInline className="h-full w-full -scale-x-100 object-cover" data-testid="camera-video" />
        {cameraOn && <span className="pointer-events-none absolute inset-x-0 top-0 h-px animate-scan bg-brand/70" />}
        {!cameraOn && (
          <div className="absolute inset-0 grid place-items-center bg-black/80 text-center text-xs text-red-700">
            <span>
              <VideoOff className="mx-auto mb-1 size-5" /> Camera off
            </span>
          </div>
        )}
      </div>
      <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1.5 text-[11px]" data-testid="camera-status">
        {face === "loading" ? (
          <Loader2 className="size-3 animate-spin text-slate-600" />
        ) : (
          <span className={cn("size-1.5 rounded-full", warn ? "bg-amber-400" : face === "ok" ? "bg-emerald-400" : "bg-slate-400")} />
        )}
        <span className={warn ? "text-amber-700" : "text-slate-700"}>{cameraOn ? FACE_TEXT[face] : "Camera off"}</span>
      </div>
      <p className="flex items-center gap-1 border-t border-slate-200 bg-slate-100 px-2.5 py-1 text-[10px] text-slate-500">
        <ShieldCheck className="size-3 text-emerald-600" /> On-device · not recorded
      </p>
    </div>
  );
}
