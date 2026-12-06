import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import AppShell, { Overline } from "@/components/layout/AppShell";
import { ErrorPanel, PageLoader } from "@/components/layout/States";
import AltRequestsPanel, { requestsKey } from "@/components/teacher/AltRequestsPanel";
import ClassOverview from "@/components/teacher/ClassOverview";
import ConceptHeatmapGrid from "@/components/teacher/ConceptHeatmap";
import ReviewQueue, { LiveTests, liveTestsKey, reviewQueueKey } from "@/components/teacher/ReviewQueue";
import StudentsTable from "@/components/teacher/StudentsTable";
import TopicsManager from "@/components/teacher/TopicsManager";
import { teacherTopicsKey } from "@/components/teacher/TopicEditor";
import { apiGet, errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { usePoll } from "@/lib/live";
import type { AltRequest, ConceptHeatmap, ReviewQueueItem, StudentRow, TeacherOverview, TeacherTopic } from "@/lib/types";

const TABS = ["overview", "reviews", "students", "heatmap", "requests", "topics"] as const;
const TRIGGER = "h-8 px-3 text-slate-600 data-active:bg-brand! data-active:text-ink! data-active:border-transparent!";

function Loadable<T>({ query, label, children }: { query: { data?: T; isPending: boolean; isError: boolean; error: unknown; refetch: () => unknown }; label: string; children: (data: T) => React.ReactNode }) {
  if (query.isPending) return <PageLoader label={label} />;
  if (query.isError || query.data === undefined) return <ErrorPanel title="Couldn't load this section" message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  return <>{children(query.data)}</>;
}

export default function TeacherDashboard() {
  const { profile } = useAuth();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const raw = params.get("tab") ?? "overview";
  const tab = (TABS as readonly string[]).includes(raw) ? raw : "overview";
  const goTo = (value: string) => setParams(value === "overview" ? {} : { tab: value }, { replace: true });
  const overview = useQuery({ queryKey: ["teacher-overview"], queryFn: () => apiGet<TeacherOverview>("/teacher/overview") });
  const reviews = useQuery({ queryKey: reviewQueueKey, queryFn: () => apiGet<ReviewQueueItem[]>("/teacher/reviews") });
  const live = useQuery({ queryKey: liveTestsKey, queryFn: () => apiGet<ReviewQueueItem[]>("/teacher/live-tests") });
  const previousSubmitted = useRef<number | null>(null);

  usePoll(() => {
    void qc.invalidateQueries({ queryKey: reviewQueueKey });
    void qc.invalidateQueries({ queryKey: liveTestsKey });
    void qc.invalidateQueries({ queryKey: ["teacher-overview"] });
    void qc.invalidateQueries({ queryKey: ["teacher-students"] });
    void qc.invalidateQueries({ queryKey: requestsKey });
  }, 10_000, !!profile?.uid);

  const pendingCount = reviews.data?.length;
  useEffect(() => {
    if (pendingCount === undefined) return;
    if (previousSubmitted.current !== null && pendingCount > previousSubmitted.current) toast.info("A new student submission is ready to review.");
    previousSubmitted.current = pendingCount;
  }, [pendingCount]);

  return (
    <AppShell>
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-3"><Overline>Teacher dashboard</Overline><span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700" data-testid="teacher-live-badge"><span className="size-2 animate-pulse rounded-full bg-emerald-500" /> Live</span></div>
        <h1 className="font-heading text-3xl font-black tracking-tight text-ink sm:text-4xl" data-testid="teacher-dashboard-title">Who actually understood, {profile?.name.split(" ")[0] ?? "teacher"}?</h1>
        <p className="max-w-2xl text-sm text-slate-600">AI signals update automatically. You decide when a topic is complete, when a student retries, and whether a terminated test can restart.</p>
      </div>
      <Tabs value={tab} onValueChange={(value) => goTo(String(value))} className="mt-8">
        <TabsList className="h-10 flex-wrap border border-slate-200 bg-panel p-1" data-testid="teacher-tabs">
          <TabsTrigger value="overview" className={TRIGGER} data-testid="tab-overview">Class overview</TabsTrigger>
          <TabsTrigger value="reviews" className={TRIGGER} data-testid="tab-reviews">Review <span className="ml-1 rounded-full bg-red-100 px-1.5 text-[10px] text-red-700">{overview.data?.totals.pendingReviews ?? 0}</span></TabsTrigger>
          <TabsTrigger value="students" className={TRIGGER} data-testid="tab-students">Students</TabsTrigger>
          <TabsTrigger value="heatmap" className={TRIGGER} data-testid="tab-heatmap">Concept heatmap</TabsTrigger>
          <TabsTrigger value="requests" className={TRIGGER} data-testid="tab-requests">No-camera requests</TabsTrigger>
          <TabsTrigger value="topics" className={TRIGGER} data-testid="tab-topics">Topics</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="mt-6"><Loadable query={overview} label="Loading class overview…">{(data) => <ClassOverview data={data} onGoTo={goTo} />}</Loadable></TabsContent>
        <TabsContent value="reviews" className="mt-6 space-y-5">
          <Loadable query={live} label="Loading live tests…">{(data) => <LiveTests rows={data} />}</Loadable>
          <Loadable query={reviews} label="Loading review queue…">{(data) => <ReviewQueue rows={data} />}</Loadable>
        </TabsContent>
        <TabsContent value="students" className="mt-6"><StudentsTab /></TabsContent>
        <TabsContent value="heatmap" className="mt-6"><HeatmapTab /></TabsContent>
        <TabsContent value="requests" className="mt-6"><RequestsTab /></TabsContent>
        <TabsContent value="topics" className="mt-6"><TopicsTab /></TabsContent>
      </Tabs>
    </AppShell>
  );
}

function StudentsTab() { const q = useQuery({ queryKey: ["teacher-students"], queryFn: () => apiGet<StudentRow[]>("/teacher/students") }); return <Loadable query={q} label="Loading students…">{(data) => <StudentsTable rows={data} />}</Loadable>; }
function HeatmapTab() { const q = useQuery({ queryKey: ["teacher-heatmap"], queryFn: () => apiGet<ConceptHeatmap>("/teacher/heatmap") }); return <Loadable query={q} label="Building the concept heatmap…">{(data) => <ConceptHeatmapGrid data={data} />}</Loadable>; }
function RequestsTab() { const q = useQuery({ queryKey: requestsKey, queryFn: () => apiGet<AltRequest[]>("/teacher/requests") }); return <Loadable query={q} label="Loading requests…">{(data) => <AltRequestsPanel rows={data} />}</Loadable>; }
function TopicsTab() { const q = useQuery({ queryKey: teacherTopicsKey, queryFn: () => apiGet<TeacherTopic[]>("/teacher/topics") }); return <Loadable query={q} label="Loading topics…">{(data) => <TopicsManager topics={data} />}</Loadable>; }