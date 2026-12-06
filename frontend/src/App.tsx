import { Navigate, Routes, Route } from "react-router-dom";
import ExplorePage from "@/pages/Explore";
import BadgesPage from "@/pages/Badges";
import HallOfFamePage from "@/pages/HallOfFame";
import ShopPage from "@/pages/Shop";
import PublicProfilePage from "@/pages/PublicProfile";
import PeoplePage from "@/pages/People";
import RequireRole from "@/components/layout/RequireRole";
import ServerWakeupBanner from "@/components/layout/ServerWakeupBanner";
import AttemptResultPage from "@/pages/AttemptResult";
import CompleteProfile from "@/pages/CompleteProfile";
import Landing from "@/pages/Landing";
import Login from "@/pages/Login";
import NotFound from "@/pages/NotFound";
import Signup from "@/pages/Signup";
import StudentHome from "@/pages/StudentHome";
import TeacherDashboard from "@/pages/TeacherDashboard";
import TeacherStudentReport from "@/pages/TeacherStudentReport";
import TestSessionPage from "@/pages/TestSession";
import TopicPage from "@/pages/TopicPage";
import ProfilePage from "@/pages/Profile";
import RequireAuth from "@/components/layout/RequireAuth";

// One <Route> per page in src/pages; BrowserRouter already wraps this in main.tsx.
export default function App() {
  return (
    <>
      <ServerWakeupBanner />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/sign-in/*" element={<Login />} />
        <Route path="/sign-up/*" element={<Signup />} />
        <Route path="/login" element={<Navigate to="/sign-in" replace />} />
        <Route path="/signup" element={<Navigate to="/sign-up" replace />} />
        <Route path="/forgot-password" element={<Navigate to="/sign-in" replace />} />
        <Route path="/complete-profile" element={<CompleteProfile />} />
        <Route path="/student" element={<RequireRole role="student"><StudentHome /></RequireRole>} />
        <Route path="/student/topics/:topicId" element={<RequireRole role="student"><TopicPage /></RequireRole>} />
        <Route path="/student/topics/:topicId/test" element={<RequireRole role="student"><TestSessionPage /></RequireRole>} />
        <Route path="/student/attempts/:attemptId" element={<RequireRole role="student"><AttemptResultPage /></RequireRole>} />
        <Route path="/teacher" element={<RequireRole role="teacher"><TeacherDashboard /></RequireRole>} />
        <Route path="/teacher/students/:uid" element={<RequireRole role="teacher"><TeacherStudentReport /></RequireRole>} />
        <Route path="/profile" element={<RequireAuth><ProfilePage /></RequireAuth>} />
        <Route path="/explore" element={<RequireRole role="student"><ExplorePage /></RequireRole>} />
        <Route path="/badges" element={<RequireAuth><BadgesPage /></RequireAuth>} />
        <Route path="/hall-of-fame" element={<RequireAuth><HallOfFamePage /></RequireAuth>} />
        <Route path="/shop" element={<RequireRole role="student"><ShopPage /></RequireRole>} />
        <Route path="/people" element={<RequireAuth><PeoplePage /></RequireAuth>} />
        <Route path="/u/:username" element={<RequireAuth><PublicProfilePage /></RequireAuth>} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </>
  );
}
