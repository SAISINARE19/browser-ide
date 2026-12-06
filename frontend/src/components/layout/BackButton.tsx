import { useNavigate } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function BackButton({ to, label = "Back" }: { to?: string; label?: string }) {
  const navigate = useNavigate();
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="-ml-2 w-fit text-slate-600 hover:bg-amber-50 hover:text-amber-900"
      onClick={() => to ? navigate(to) : navigate(-1)}
      data-testid="nav-back-button"
    >
      <ArrowLeft className="size-4" /> {label}
    </Button>
  );
}