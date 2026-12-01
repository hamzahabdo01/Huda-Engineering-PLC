import { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Routes, Route, useNavigate, useLocation } from "react-router-dom"; // 👈 تم إضافة useLocation
import { ThemeProvider } from "next-themes";
import { lazyLoad } from "@/utils/lazyLoad";
import { supabase } from "@/integrations/supabase/client";
import ScrollToTop from "./components/ScrollToTop";
import BackToHomeButton from "./components/BackToHomeButton";

// Lazy load pages for better performance
const Index = lazyLoad(() => import("./pages/Index"));
const About = lazyLoad(() => import("./pages/About"));
const Services = lazyLoad(() => import("./pages/Services"));
const Projects = lazyLoad(() => import("./pages/Projects"));
const ProjectDetail = lazyLoad(() => import("./pages/ProjectDetail"));
const ApartmentDetail = lazyLoad(() => import("./pages/ApartmentDetail"));
const Contact = lazyLoad(() => import("./pages/Contact"));
const Auth = lazyLoad(() => import("./pages/Auth"));
const AdminDashboard = lazyLoad(() => import("./pages/AdminDashboard"));
const AdminDashboarddCRM = lazyLoad(() => import("./pages/AdminDashboarddCRM"));
const MarketerDashboard = lazyLoad(() => import("./pages/MarketerDashboard"));
const Booking = lazyLoad(() => import("./pages/Booking"));
const Announcements = lazyLoad(() => import("./pages/Announcements"));
const AnnouncementDetail = lazyLoad(() => import("./pages/AnnouncementDetail"));
const Maps = lazyLoad(() => import("./pages/Maps"));
const VirtualTour = lazyLoad(() => import("./pages/VirtualTour"));
const NotFound = lazyLoad(() => import("./pages/NotFound"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000,
      gcTime: 10 * 60 * 1000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// 👈 مكون إخفاء الزر في لوحات التحكم فقط
function ConditionalBackToHome() {
  const location = useLocation();
  
  // قائمة الصفحات التي نريد إخفاء الزر فيها
  const hiddenPaths = ["/admin-dashboarddCRM", "/admin-dashboard", "/marketer-dashboard"];

  if (hiddenPaths.includes(location.pathname)) {
    return null; // لا تعرض شيء
  }

  return <BackToHomeButton />;
}

// 👈 مكون لالتقاط حدث استعادة كلمة المرور والتوجيه لصفحة المسوق تلقائياً
function AuthListener() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        // منع تحويل صفحات الأدمن المفتوحة في تبويبات أخرى
        const isAdminPage =
          location.pathname === "/admin-dashboard" ||
          location.pathname === "/admin-dashboarddCRM";

        if (isAdminPage) return;

        // التوجيه لصفحة المسوق مع الحفاظ على معامل إعادة التعيين
        if (
          location.pathname !== "/marketer-dashboard" ||
          !location.search.includes("mode=reset")
        ) {
          navigate("/marketer-dashboard?mode=reset", { replace: true });
        }
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [navigate, location.pathname, location.search]);

  return null;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
        <TooltipProvider>
          <AuthListener />
          <Toaster />
          <Sonner />
          <ScrollToTop />
          
          {/* 👈 الزر سيعمل فقط في باقي الصفحات وسيختفي من لوحات التحكم */}
          <ConditionalBackToHome />

          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/about" element={<About />} />
            <Route path="/services" element={<Services />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="/projects/:id/apartment/:type" element={<ApartmentDetail />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/admin-dashboard" element={<AdminDashboard />} />
            <Route path="/admin-dashboarddCRM" element={<AdminDashboarddCRM />} />
            <Route path="/marketer-dashboard" element={<MarketerDashboard />} />
            <Route path="/booking" element={<Booking />} />
            <Route path="/announcements" element={<Announcements />} />
            <Route path="/announcements/:id" element={<AnnouncementDetail />} />
            <Route path="/maps" element={<Maps />} />
            <Route path="/virtual-tour" element={<VirtualTour />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;