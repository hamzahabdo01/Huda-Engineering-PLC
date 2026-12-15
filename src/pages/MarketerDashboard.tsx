import React, { useState, useEffect, useRef, useCallback } from "react";
import { useLocation } from "react-router-dom";
import { supabase } from "../integrations/supabase/client";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  User,
  UserPlus,
  Phone,
  ShieldCheck,
  ArrowRight,
  Sparkles,
  KeyRound,
  Briefcase,
  Upload,
  Calendar,
  Receipt as ReceiptIcon,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";

// --- Types & Interfaces ---
export interface Floor {
  id: string;
  project_id: string;
  floor_name: string;
}

export interface UnitType {
  id: string;
  project_id: string;
  title: string;
  area: number;
  totalPrice?: number;
  downPayment?: number;
  installmentYears?: number;
  monthlyInstallment?: number;
}

export type UnitStatus =
  | "available"
  | "unavailable"
  | "pending"
  | "reserved"
  | string;

export interface Project {
  id: string;
  name?: string;
  title?: string;
  subtitle?: string;
}

export interface ReceiptRecord {
  id: string;
  lead_id: string;
  receipt_url: string;
  upload_date: string;
  status: "pending" | "approved" | "rejected";
  notes?: string;
}

export interface Lead {
  id: string;
  name: string;
  phone: string;
  source?: string;
  apartment_id?: string;
  unit_key?: string;
  project_id?: string;
  marketer_id?: string;
  marketer_name?: string;
  status: string;
  payment_type?: "full" | "progressive";
  total_payment?: number;
  down_payment?: number;
  installment_plan?: string;
  memo?: string;
  cpo?: string;
  receipt_url?: string;
  receipts?: ReceiptRecord[];
  created_at?: string;
  site_visit?: boolean;
  office_visit?: boolean;
  site_visit_date?: string | null;
  office_visit_date?: string | null;
}

export interface MarketerProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  status?: string;
  marketer_type?: string;
}

export interface SelectedUnit {
  key: string;
  floorName: string;
  unitTypeId: string;
  label: string;
  details: UnitType;
}

const isFullFinishStatus = (status?: string | null): boolean =>
  (status || "").toLowerCase().includes("full finish");

const getBaseStatus = (status?: string | null): string => {
  const clean = (status || "").toLowerCase().trim();
  if (!clean) return "unavailable";
  if (clean === "full finish") return "available";
  return clean.split("|")[0].trim();
};

const buildMatrixStatus = (
  baseStatus: string,
  isFullFinish: boolean,
): string => {
  if (!isFullFinish) return baseStatus;
  if (baseStatus === "available") return "Full Finish";
  return `${baseStatus}|Full Finish`;
};

// قائمة الدول ومفاتيح الاتصال
const COUNTRY_CODES = [
  { code: "+251", label: "🇪🇹 Ethiopia (+251)" },
  { code: "+966", label: "🇸🇦 Saudi Arabia (+966)" },
  { code: "+971", label: "🇦🇪 UAE (+971)" },
  { code: "+965", label: "🇰🇼 Kuwait (+965)" },
  { code: "+974", label: "🇶🇦 Qatar (+974)" },
  { code: "+20", label: "🇪🇬 Egypt (+20)" },
  { code: "+1", label: "🇺🇸 USA/Canada (+1)" },
  { code: "+44", label: "🇬🇧 UK (+44)" },
  { code: "+212", label: "🇲🇦 Morocco (+212)" },
  { code: "+213", label: "🇩🇿 Algeria (+213)" },
  { code: "+216", label: "🇹🇳 Tunisia (+216)" },
  { code: "+249", label: "🇸🇩 Sudan (+249)" },
  { code: "+962", label: "🇯🇴 Jordan (+962)" },
  { code: "+961", label: "🇱🇧 Lebanon (+961)" },
  { code: "+968", label: "🇴🇲 Oman (+968)" },
  { code: "+973", label: "🇧🇭 Bahrain (+973)" },
  { code: "+964", label: "🇮🇶 Iraq (+964)" },
  { code: "+90", label: "🇹🇷 Turkey (+90)" },
  { code: "+49", label: "🇩🇪 Germany (+49)" },
  { code: "+33", label: "🇫🇷 France (+33)" },
  { code: "+39", label: "🇮🇹 Italy (+39)" },
  { code: "+86", label: "🇨🇳 China (+86)" },
  { code: "+91", label: "🇮🇳 India (+91)" },
  { code: "+61", label: "🇦🇺 Australia (+61)" },
];

function SearchableCountrySelect({
  value,
  onChange,
  disabled = false,
  isDark = false,
}: {
  value: string;
  onChange: (code: string) => void;
  disabled?: boolean;
  isDark?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selected =
    COUNTRY_CODES.find((c) => c.code === value) || COUNTRY_CODES[0];

  const filtered = COUNTRY_CODES.filter(
    (c) =>
      c.label.toLowerCase().includes(search.toLowerCase()) ||
      c.code.includes(search),
  );

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent | TouchEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  return (
    <div className="relative flex-shrink-0" ref={dropdownRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setIsOpen(!isOpen)}
        className={`h-full px-2.5 py-2.5 border rounded-lg text-xs font-semibold outline-none flex items-center justify-between min-w-[105px] sm:min-w-[120px] max-w-[135px] transition-all touch-manipulation ${
          disabled
            ? "bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed"
            : isDark
              ? "bg-slate-950/60 border-slate-800 text-white focus:border-teal-500"
              : "bg-white border-gray-300 text-gray-800 focus:ring-1 focus:ring-[#00474b]"
        }`}
      >
        <span className="truncate">{selected.label}</span>
        <span
          className={`ml-1 text-[9px] ${isDark ? "text-slate-400" : "text-gray-500"}`}
        >
          ▼
        </span>
      </button>

      {isOpen && !disabled && (
        <div
          className={`absolute z-50 mt-1 w-64 max-w-[85vw] border rounded-xl shadow-2xl p-2 max-h-60 overflow-y-auto left-0 overscroll-contain ${
            isDark
              ? "bg-slate-900 border-slate-800 text-white"
              : "bg-white border-gray-200 text-gray-800"
          }`}
        >
          <input
            type="text"
            placeholder="🔍 Search country or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full p-2 border rounded-lg text-base sm:text-xs mb-2 outline-none ${
              isDark
                ? "bg-slate-950 border-slate-800 text-white placeholder-slate-500 focus:border-teal-500"
                : "bg-gray-50 border-gray-300 text-gray-800 focus:ring-1 focus:ring-[#00474b]"
            }`}
          />
          <div className="space-y-1">
            {filtered.length > 0 ? (
              filtered.map((c) => (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => {
                    onChange(c.code);
                    setIsOpen(false);
                    setSearch("");
                  }}
                  className={`w-full text-left px-2.5 py-2 sm:py-1.5 text-xs rounded-lg transition touch-manipulation ${
                    value === c.code
                      ? "bg-[#00474b] text-white font-bold"
                      : isDark
                        ? "text-slate-300 hover:bg-slate-800 hover:text-white"
                        : "text-gray-700 hover:bg-teal-50"
                  }`}
                >
                  {c.label}
                </button>
              ))
            ) : (
              <div
                className={`text-xs p-2 text-center ${isDark ? "text-slate-500" : "text-gray-400"}`}
              >
                No country found
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function MarketerDashboard() {
  const location = useLocation();

  const isRecoveryFlow = useCallback(() => {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash;
    return params.get("mode") === "reset" || hash.includes("type=recovery");
  }, []);

  const initialRecovery = isRecoveryFlow();

  // --- Auth & User State ---
  const [currentMarketer, setCurrentMarketer] =
    useState<MarketerProfile | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [isSignUp, setIsSignUp] = useState(false);
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [isUpdatePassword, setIsUpdatePassword] = useState(initialRecovery);
  const isUpdatePasswordRef = useRef(initialRecovery);
  const formSectionRef = useRef<HTMLDivElement>(null);

  const setUpdatePasswordMode = (val: boolean) => {
    isUpdatePasswordRef.current = val;
    setIsUpdatePassword(val);
  };

  const [authLoading, setAuthLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Auth Inputs
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupCountryCode, setSignupCountryCode] = useState("+251");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupType, setSignupType] = useState<
    "Internal Sale" | "Freelance" | "Agent"
  >("Internal Sale");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");

  // Password Reset Inputs
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [authError, setAuthError] = useState("");
  const [authSuccess, setAuthSuccess] = useState("");

  // --- Dynamic Relational Database States ---
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [floors, setFloors] = useState<Floor[]>([]);
  const [unitTypes, setUnitTypes] = useState<UnitType[]>([]);
  const [matrix, setMatrix] = useState<Record<string, string>>({});

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  // Dynamic Selection States
  const [selectedUnits, setSelectedUnits] = useState<SelectedUnit[]>([]);

  // Action / Status Dropdown State & Visits
  const [actionStatus, setActionStatus] = useState<
    "New" | "Request for Qualification" | "Qualified" | "Negotiation" | "Closed"
  >("New");
  const [siteVisit, setSiteVisit] = useState<boolean>(false);
  const [officeVisit, setOfficeVisit] = useState<boolean>(false);
  const [siteVisitDate, setSiteVisitDate] = useState<string | null>(null);
  const [officeVisitDate, setOfficeVisitDate] = useState<string | null>(null);

  // Negotiation & Closed Extra Fields State
  const [paymentType, setPaymentType] = useState<"full" | "progressive">(
    "progressive",
  );
  const [totalPayment, setTotalPayment] = useState<string>("");
  const [downPayment, setDownPayment] = useState<string>("");
  const [installmentPlan, setInstallmentPlan] = useState<string>("");
  const [agreementStartDate, setAgreementStartDate] = useState<string>(
    new Date().toISOString().split("T")[0],
  );
  const [agreementYears, setAgreementYears] = useState<string>("2");
  const [paymentIntervalMonths, setPaymentIntervalMonths] =
    useState<string>("3");
  const [memo, setMemo] = useState<string>("");

  // CPO Image Upload State
  const [cpoFile, setCpoFile] = useState<File | null>(null);
  const [cpoUrl, setCpoUrl] = useState<string>("");
  const [uploadingCpo, setUploadingCpo] = useState<boolean>(false);

  // Receipt Upload State (For Closed Details - Multiple Files Support)
  const [receiptFiles, setReceiptFiles] = useState<File[]>([]);
  const [receiptUrl, setReceiptUrl] = useState<string>("");
  const [uploadingReceipt, setUploadingReceipt] = useState<boolean>(false);
  const [isSavingLead, setIsSavingLead] = useState<boolean>(false);
  const isSavingLeadRef = useRef<boolean>(false);

  // Leads State & Country Code State
  const [leads, setLeads] = useState<Lead[]>([]);
  const [clientName, setClientName] = useState("");
  const [countryCode, setCountryCode] = useState("+251");
  const [clientPhone, setClientPhone] = useState("");
  const [clientSource, setClientSource] = useState("Facebook boost");
  const [customSource, setCustomSource] = useState("");

  // Leads Filter Tabs State
  const [leadTab, setLeadTab] = useState<
    | "All"
    | "New"
    | "Request for Qualification"
    | "Qualified"
    | "Negotiation"
    | "Closed"
  >("All");

  // Edit Mode State
  const [editingLeadId, setEditingLeadId] = useState<string | null>(null);

  // حالة قفل وتثبيت رقم الهاتف في التفاوض وما بعده
  const isPhoneDisabled =
    actionStatus === "Negotiation" || actionStatus === "Closed";

  // دالة مساعدة لتوليد التاريخ والوقت تلقائياً
  const getCurrentDateTime = () => {
    const now = new Date();
    return now.toLocaleString("en-US", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const formatFloorName = (name: string) => {
    const clean = (name || "").trim();
    if (!clean) return "";
    return clean.toLowerCase().endsWith("floor") ? clean : `${clean} Floor`;
  };

  const normalizeStatus = (
    statusStr?: string,
  ):
    | "New"
    | "Request for Qualification"
    | "Qualified"
    | "Negotiation"
    | "Closed" => {
    if (!statusStr) return "New";
    const s = statusStr.trim().toLowerCase();
    if (
      s === "request for qualification" ||
      s === "rfq" ||
      s === "pending qualification"
    ) {
      return "Request for Qualification";
    }
    if (s === "qualified") return "Qualified";
    if (s === "negotiation") return "Negotiation";
    if (s === "closed") return "Closed";
    return "New";
  };

  const formatCurrencyInput = (value: string | number): string => {
    const str = String(value)
      .replace(/,/g, "")
      .replace(/[^\d.]/g, "");
    if (!str) return "";
    const parts = str.split(".");
    const integerPart = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    if (parts.length > 1) {
      return `${integerPart}.${parts.slice(1).join("")}`;
    }
    return integerPart;
  };

  const parseCurrencyValue = (value: string): number | null => {
    const cleaned = value.replace(/,/g, "").trim();
    if (!cleaned) return null;
    const num = parseFloat(cleaned);
    return isNaN(num) ? null : num;
  };

  const formatCleanPhone = (code: string, phone: string) => {
    const rawNumber = phone.replace(/[^0-9]/g, "").replace(/^0+/, "");
    return {
      fullPhone: `${code} ${rawNumber}`,
      numericPhone: `${code.replace(/[^0-9]/g, "")}${rawNumber}`,
    };
  };

  const fetchProjects = useCallback(async () => {
    setLoadingProjects(true);
    try {
      const { data, error } = await supabase
        .from("projects")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;

      if (data && data.length > 0) {
        const formatted: Project[] = data.map((p: any) => ({
          id: p.id,
          name: p.name || p.title || "Untitled Project",
          subtitle: p.subtitle || "",
        }));

        setProjects(formatted);

        setSelectedProjectId((prev) => {
          if (!prev || !formatted.some((p) => p.id === prev)) {
            return formatted[0].id;
          }
          return prev;
        });
      } else {
        setProjects([]);
      }
    } catch (err: any) {
      console.error("Error fetching projects:", err.message);
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  const fetchFloors = useCallback(async (projectId: string) => {
    const { data, error } = await supabase
      .from("srm_floors")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (!error && data) {
      setFloors(data);
    }
  }, []);

  const fetchUnitTypes = useCallback(async (projectId: string) => {
    const { data, error } = await supabase
      .from("srm_unit_types")
      .select("*")
      .eq("project_id", projectId)
      .order("created_at", { ascending: true });

    if (!error && data) {
      const formatted: UnitType[] = data.map((ut: any) => ({
        id: ut.id,
        project_id: ut.project_id,
        title: ut.title,
        area: ut.area,
        totalPrice: ut.total_price || ut.totalPrice,
        downPayment: ut.down_payment || ut.downPayment,
        installmentYears: ut.installment_years || ut.installmentYears,
        monthlyInstallment: ut.monthly_installment || ut.monthlyInstallment,
      }));
      setUnitTypes(formatted);
    }
  }, []);

  const fetchMatrixData = useCallback(async (projectId: string) => {
    const { data, error } = await supabase
      .from("srm_matrix_cells")
      .select("*")
      .eq("project_id", projectId);

    if (!error && data) {
      const matrixMap: Record<string, string> = {};
      data.forEach((item: any) => {
        const floorClean = (item.floor_name || "").trim();
        const uId = item.unit_type_id || item.unit_id || "";
        const uTitle = (
          item.unit_type_title ||
          item.unit_title ||
          item.title ||
          ""
        ).trim();

        if (floorClean) {
          if (uId) {
            matrixMap[`${floorClean}___${uId}`] = item.status;
            if (item.floor_name)
              matrixMap[`${item.floor_name}___${uId}`] = item.status;
          }
          if (uTitle) {
            matrixMap[`${floorClean}___${uTitle}`] = item.status;
            if (item.floor_name)
              matrixMap[`${item.floor_name}___${uTitle}`] = item.status;
          }
        }
      });
      setMatrix(matrixMap);
    }
  }, []);

  const fetchProjectDetails = useCallback(
    async (projectId: string) => {
      setLoadingDetails(true);
      await Promise.all([
        fetchFloors(projectId),
        fetchUnitTypes(projectId),
        fetchMatrixData(projectId),
      ]);
      setLoadingDetails(false);
    },
    [fetchFloors, fetchUnitTypes, fetchMatrixData],
  );

  const fetchLeadsForMarketer = useCallback(
    async (marketerId: string, marketerName: string) => {
      try {
        const { data: leadsData, error } = await supabase
          .from("leads")
          .select("*")
          .or(`marketer_id.eq.${marketerId},marketer_name.eq.${marketerName}`)
          .order("created_at", { ascending: false });

        if (!error && leadsData) {
          const leadIds = leadsData.map((l) => l.id);
          const receiptsMap: Record<string, ReceiptRecord[]> = {};

          if (leadIds.length > 0) {
            const { data: receiptsData } = await supabase
              .from("receipts")
              .select("*")
              .in("lead_id", leadIds)
              .order("upload_date", { ascending: false });

            if (receiptsData) {
              receiptsData.forEach((rc: any) => {
                if (!receiptsMap[rc.lead_id]) {
                  receiptsMap[rc.lead_id] = [];
                }
                receiptsMap[rc.lead_id].push({
                  id: rc.id,
                  lead_id: rc.lead_id,
                  receipt_url: rc.receipt_url,
                  upload_date: rc.upload_date || rc.created_at,
                  status: rc.status || "pending",
                  notes: rc.notes,
                });
              });
            }
          }

          const leadsWithReceipts = leadsData.map((l) => ({
            ...l,
            receipts: receiptsMap[l.id] || [],
          }));

          setLeads(leadsWithReceipts);
        }
      } catch (err) {
        console.error("Error fetching leads:", err);
      }
    },
    [],
  );

  const fetchMarketerProfile = useCallback(
    async (userId: string) => {
      if (isUpdatePasswordRef.current) return;

      try {
        const { data, error } = await supabase
          .from("marketers")
          .select("*")
          .eq("id", userId)
          .maybeSingle();

        if (error) throw error;

        if (data) {
          const isApproved = data.status === "approved";

          if (!isApproved && !isUpdatePasswordRef.current) {
            setAuthError(
              "⏳ Your account is pending admin approval. Access is restricted.",
            );
            setCurrentMarketer(null);
            await supabase.auth.signOut();
          } else if (isApproved && !isUpdatePasswordRef.current) {
            setCurrentMarketer(data);
            fetchLeadsForMarketer(data.id, data.name);
          }
        } else {
          if (!isUpdatePasswordRef.current) {
            setAuthError("❌ Profile record not found in marketers table.");
            setCurrentMarketer(null);
          }
        }
      } catch (err) {
        console.error("Error fetching profile:", err);
      } finally {
        setLoadingUser(false);
      }
    },
    [fetchLeadsForMarketer],
  );

  useEffect(() => {
    if (isRecoveryFlow()) {
      setUpdatePasswordMode(true);
      setIsForgotPassword(false);
      setIsSignUp(false);
      setCurrentMarketer(null);
      setLoadingUser(false);
    }
  }, [location.search, isRecoveryFlow]);

  useEffect(() => {
    fetchProjects();

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (event === "PASSWORD_RECOVERY" || isRecoveryFlow()) {
          setUpdatePasswordMode(true);
          setIsForgotPassword(false);
          setIsSignUp(false);
          setCurrentMarketer(null);
          setLoadingUser(false);
          return;
        }

        if (isUpdatePasswordRef.current) {
          setLoadingUser(false);
          return;
        }

        if (session?.user) {
          fetchMarketerProfile(session.user.id);
        } else {
          setCurrentMarketer(null);
          setLoadingUser(false);
        }
      },
    );

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, [fetchProjects, fetchMarketerProfile, isRecoveryFlow]);

  useEffect(() => {
    if (!selectedProjectId) return;

    fetchProjectDetails(selectedProjectId);

    const matrixChannel = supabase
      .channel(`realtime-matrix-${selectedProjectId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "srm_matrix_cells",
          filter: `project_id=eq.${selectedProjectId}`,
        },
        () => {
          fetchMatrixData(selectedProjectId);
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(matrixChannel);
    };
  }, [selectedProjectId, fetchProjectDetails, fetchMatrixData]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");
    setAuthLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail,
        password: loginPassword,
      });

      if (error) {
        setAuthError(`❌ Login failed: ${error.message}`);
        setAuthLoading(false);
        return;
      }

      if (data.user) {
        await fetchMarketerProfile(data.user.id);
      }
    } catch (err: any) {
      setAuthError(`❌ An unexpected error occurred: ${err.message}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");

    if (!loginEmail.trim()) {
      setAuthError("❌ Please enter your email address first.");
      return;
    }

    setAuthLoading(true);

    try {
      const redirectUrl = `${window.location.origin}/marketer-dashboard?mode=reset`;

      const { error } = await supabase.auth.resetPasswordForEmail(loginEmail, {
        redirectTo: redirectUrl,
      });

      if (error) {
        setAuthError(`❌ ${error.message}`);
      } else {
        setAuthSuccess(
          "✅ Password reset link has been sent to your email inbox!",
        );
      }
    } catch (err: any) {
      setAuthError(`❌ ${err.message}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSetNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");

    if (newPassword !== confirmNewPassword) {
      setAuthError("❌ Passwords do not match.");
      return;
    }

    setAuthLoading(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.updateUser({
          password: newPassword,
        });

      if (authError) {
        setAuthError(`❌ Auth error: ${authError.message}`);
        setAuthLoading(false);
        return;
      }

      if (authData?.user) {
        const { error: dbError } = await supabase
          .from("marketers")
          .update({
            status: "pending",
          })
          .eq("id", authData.user.id);

        if (dbError) {
          setAuthError(
            `❌ Failed to update status in Database: ${dbError.message}`,
          );
          setAuthLoading(false);
          return;
        }

        window.history.replaceState(null, "", window.location.pathname);
        await supabase.auth.signOut();

        setUpdatePasswordMode(false);
        setCurrentMarketer(null);
        setNewPassword("");
        setConfirmNewPassword("");
        setAuthSuccess(
          "✅ Password updated successfully! Your account status is now PENDING and awaiting Admin re-approval.",
        );
      }
    } catch (err: any) {
      setAuthError(`❌ ${err.message}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError("");
    setAuthSuccess("");

    if (signupPassword !== signupConfirmPassword) {
      setAuthError("❌ Passwords do not match.");
      return;
    }

    const { fullPhone } = formatCleanPhone(signupCountryCode, signupPhone);

    setAuthLoading(true);

    try {
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email: signupEmail,
        password: signupPassword,
        options: {
          data: {
            name: signupName,
            phone: fullPhone,
            marketer_type: signupType,
          },
        },
      });

      if (authError) {
        setAuthError(`❌ ${authError.message}`);
        setAuthLoading(false);
        return;
      }

      if (authData.user) {
        const { error: dbError } = await supabase.from("marketers").insert([
          {
            id: authData.user.id,
            name: signupName,
            email: signupEmail,
            phone: fullPhone,
            status: "pending",
            marketer_type: signupType,
          },
        ]);

        if (dbError) {
          setAuthError(
            `⚠️ Account created, but database record failed: ${dbError.message}`,
          );
        } else {
          setAuthSuccess(
            "✅ Registration successful! Your account is now awaiting admin approval.",
          );
          setSignupName("");
          setSignupEmail("");
          setSignupPhone("");
          setSignupType("Internal Sale");
          setSignupPassword("");
          setSignupConfirmPassword("");
        }
      }
    } catch (err: any) {
      setAuthError(`❌ ${err.message}`);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCurrentMarketer(null);
  };

  const resetForm = () => {
    setEditingLeadId(null);
    setClientName("");
    setClientPhone("");
    setCountryCode("+251");
    setClientSource("Facebook boost");
    setCustomSource("");
    setActionStatus("New");
    setSiteVisit(false);
    setOfficeVisit(false);
    setSiteVisitDate(null);
    setOfficeVisitDate(null);
    setSelectedUnits([]);
    setPaymentType("progressive");
    setTotalPayment("");
    setDownPayment("");
    setInstallmentPlan("");
    setInstallmentPlan("");
    setAgreementStartDate(new Date().toISOString().split("T")[0]);
    setAgreementYears("2");
    setPaymentIntervalMonths("3");
    setMemo("");
    setCpoFile(null);
    setCpoUrl("");
    setReceiptFiles([]); // 👈 تفريغ مصفوفة الإيصالات
    setReceiptUrl("");
  };

  const handleEditLead = (lead: Lead) => {
    setEditingLeadId(lead.id);
    setClientName(lead.name || "");

    let phoneNum = (lead.phone || "").trim();
    const matchedCountry = COUNTRY_CODES.find((c) =>
      phoneNum.startsWith(c.code),
    );

    if (matchedCountry) {
      setCountryCode(matchedCountry.code);
      phoneNum = phoneNum
        .slice(matchedCountry.code.length)
        .trim()
        .replace(/^0+/, "");
    } else {
      setCountryCode("+251");
      phoneNum = phoneNum
        .replace(/^\+251/, "")
        .trim()
        .replace(/^0+/, "");
    }
    setClientPhone(phoneNum);

    setInstallmentPlan(lead.installment_plan || "");
    if (lead.installment_plan) {
      const startMatch = lead.installment_plan.match(/Start:\s*([\d-]+)/);
      const intervalMatch = lead.installment_plan.match(
        /Every\s+(\d+)\s+Month/,
      );
      const yearsMatch = lead.installment_plan.match(/\((\d+)\s+Years/);

      setAgreementStartDate(
        startMatch
          ? startMatch[1]
          : /^\d{4}-\d{2}-\d{2}$/.test(lead.installment_plan)
            ? lead.installment_plan
            : new Date().toISOString().split("T")[0],
      );
      setPaymentIntervalMonths(intervalMatch ? intervalMatch[1] : "3");
      setAgreementYears(yearsMatch ? yearsMatch[1] : "2");
    } else {
      setAgreementStartDate(new Date().toISOString().split("T")[0]);
      setPaymentIntervalMonths("3");
      setAgreementYears("2");
    }

    const defaultSources = [
      "Facebook boost",
      "telegram",
      "YouTube",
      "Instagram",
      "survey",
      "called call",
      "purchased leads",
      "walk in",
      "company lead",
      "linkedin",
      "company boost",
    ];

    if (lead.source && !defaultSources.includes(lead.source)) {
      setClientSource("Other");
      setCustomSource(lead.source);
    } else {
      setClientSource(lead.source || "Facebook boost");
      setCustomSource("");
    }

    setActionStatus(normalizeStatus(lead.status));
    setSiteVisit(lead.site_visit || false);
    setOfficeVisit(lead.office_visit || false);
    setSiteVisitDate(lead.site_visit_date || null);
    setOfficeVisitDate(lead.office_visit_date || null);
    setPaymentType(lead.payment_type || "progressive");
    setTotalPayment(
      lead.total_payment ? formatCurrencyInput(lead.total_payment) : "",
    );
    setDownPayment(
      lead.down_payment ? formatCurrencyInput(lead.down_payment) : "",
    );
    setInstallmentPlan(lead.installment_plan || "");
    setMemo(lead.memo || "");
    setCpoUrl(lead.cpo || "");
    setCpoFile(null);
    setReceiptUrl(lead.receipt_url || "");
    setReceiptFiles([]); // 👈 تفريغ الإيصالات الجديدة عند فتح التعديل

    if (lead.unit_key) {
      const keys = lead.unit_key.split(" | ");
      const restoredUnits: SelectedUnit[] = [];

      keys.forEach((k) => {
        const parts = k.split("___");
        if (parts.length === 2) {
          const floorName = parts[0];
          const unitTypeId = parts[1];
          const matchedUt = unitTypes.find((ut) => ut.id === unitTypeId);

          if (matchedUt) {
            restoredUnits.push({
              key: k,
              floorName,
              unitTypeId,
              label: `${formatFloorName(floorName)} [${matchedUt.title} (${matchedUt.area}m²)]`,
              details: matchedUt,
            });
          }
        }
      });
      setSelectedUnits(restoredUnits);
    } else {
      setSelectedUnits([]);
    }

    // تمرير سلس مباشرة إلى نموذج التعديل في الآيفون والشاشات الصغيرة
    setTimeout(() => {
      if (formSectionRef.current) {
        formSectionRef.current.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }, 100);
  };

  const handleDeleteLead = async (leadId: string) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this client/lead?",
    );
    if (!confirmDelete) return;

    try {
      const { error } = await supabase.from("leads").delete().eq("id", leadId);

      if (error) {
        alert(`❌ Failed to delete lead! Database error: ${error.message}`);
        return;
      }

      setLeads((prev) => prev.filter((l) => l.id !== leadId));

      if (editingLeadId === leadId) {
        resetForm();
      }

      alert("✅ Client deleted successfully!");
    } catch (err: any) {
      alert(`❌ Unexpected Error: ${err.message}`);
    }
  };

  const handleCellClick = (
    floorName: string,
    unitType: UnitType,
    status: string,
  ) => {
    if (actionStatus === "New") {
      alert(
        'ℹ️ Action Status is set to "New". Unit selection is not required for New leads.',
      );
      return;
    }

    const key = `${floorName}___${unitType.id}`;
    const formattedFloor = formatFloorName(floorName);
    const label = `${formattedFloor} [${unitType.title} (${unitType.area}m²)]`;
    const statusLower = getBaseStatus(status);

    if (statusLower === "available" || statusLower === "full finish") {
      setSelectedUnits((prev) => {
        const exists = prev.some((u) => u.key === key);
        if (exists) {
          return prev.filter((u) => u.key !== key);
        } else {
          if (
            actionStatus === "Request for Qualification" ||
            actionStatus === "Qualified"
          ) {
            return [
              ...prev,
              {
                key,
                floorName,
                unitTypeId: unitType.id,
                label,
                details: unitType,
              },
            ];
          } else {
            return [
              {
                key,
                floorName,
                unitTypeId: unitType.id,
                label,
                details: unitType,
              },
            ];
          }
        }
      });
    } else if (statusLower === "pending") {
      alert(
        `⏳ Unit on ${formattedFloor} (${unitType.title}) is PENDING approval.`,
      );
    } else if (statusLower === "reserved") {
      alert(
        `🟡 Unit on ${formattedFloor} (${unitType.title}) is already RESERVED.`,
      );
    } else {
      alert(
        `🔴 Unit on ${formattedFloor} (${unitType.title}) is marked as "${status.toUpperCase()}" and is NOT available.`,
      );
    }
  };

  const handleSaveLeadWithAction = async (e: React.FormEvent) => {
    e.preventDefault();

    // 🛑 منع إرسال الطلب أكثر من مرة أثناء ضعف الشبكة
    if (isSavingLeadRef.current) return;

    const cleanPhone = clientPhone.trim();

    if (!clientName || !cleanPhone) {
      alert("⚠️ Please fill in both client name and phone number.");
      return;
    }

    if (clientSource === "Other" && !customSource.trim()) {
      alert("⚠️ Please specify the lead source in the text field.");
      return;
    }

    if (!selectedProjectId) {
      alert("⚠️ No active project selected.");
      return;
    }

    const { fullPhone } = formatCleanPhone(countryCode, cleanPhone);
    const targetStatus = normalizeStatus(actionStatus);

    if (targetStatus !== "New" && selectedUnits.length === 0) {
      alert(
        `⚠️ To change status to "${targetStatus}", please select at least one available GREEN unit from the inventory table first!`,
      );
      return;
    }

    // 🔒 تفعيل القفل قبل أي عملية رفع أو اتصال بقاعدة البيانات
    isSavingLeadRef.current = true;
    setIsSavingLead(true);

    try {
      // 📤 رفع صورة CPO إن وجدت
      let uploadedCpoUrl = cpoUrl;
      if (targetStatus === "Request for Qualification" && cpoFile) {
        setUploadingCpo(true);
        try {
          const fileExt = cpoFile.name.split(".").pop();
          const fileName = `${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
          const filePath = `cpo_documents/${fileName}`;

          const { error: uploadError } = await supabase.storage
            .from("cpo-files")
            .upload(filePath, cpoFile);

          if (uploadError) {
            const { error: fallbackError } = await supabase.storage
              .from("leads")
              .upload(filePath, cpoFile);

            if (fallbackError) {
              console.error("CPO Upload Error:", uploadError);
              alert(
                `⚠️ Warning: Failed to upload CPO image (${uploadError.message}). Saving lead without new image.`,
              );
            } else {
              const { data: publicUrlData } = supabase.storage
                .from("leads")
                .getPublicUrl(filePath);
              uploadedCpoUrl = publicUrlData.publicUrl;
            }
          } else {
            const { data: publicUrlData } = supabase.storage
              .from("cpo-files")
              .getPublicUrl(filePath);
            uploadedCpoUrl = publicUrlData.publicUrl;
          }
        } catch (err: any) {
          console.error("Upload Error:", err);
        } finally {
          setUploadingCpo(false);
        }
      }

      // 🧾 📤 رفع صور/ملفات الإيصالات المتعددة
      const uploadedReceiptUrls: string[] = [];
      if (targetStatus === "Closed" && receiptFiles.length > 0) {
        setUploadingReceipt(true);
        try {
          for (const file of receiptFiles) {
            const fileExt = file.name.split(".").pop();
            const fileName = `receipt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}.${fileExt}`;
            const filePath = `receipts/${fileName}`;

            const { error: uploadError } = await supabase.storage
              .from("cpo-files")
              .upload(filePath, file);

            if (uploadError) {
              console.error("Receipt Upload Error:", uploadError);
              alert(
                `⚠️ خطأ أثناء رفع الإيصال (${file.name}): ${uploadError.message}`,
              );
            } else {
              const { data: publicUrlData } = supabase.storage
                .from("cpo-files")
                .getPublicUrl(filePath);
              uploadedReceiptUrls.push(publicUrlData.publicUrl);
            }
          }
        } catch (err: any) {
          console.error("Receipt Upload Error:", err);
        } finally {
          setUploadingReceipt(false);
        }
      }

      // الاحتفاظ بآخر رابط إيصال في حقل الجدول الأساسي للتوافق
      const primaryReceiptUrl =
        uploadedReceiptUrls.length > 0
          ? uploadedReceiptUrls[uploadedReceiptUrls.length - 1]
          : receiptUrl;

      const apartmentLabels = selectedUnits.map((u) => u.label).join(" | ");
      const unitKeys = selectedUnits.map((u) => u.key).join(" | ");

      const finalSource =
        clientSource === "Other" ? customSource.trim() : clientSource;

const intervalNum = Math.max(1, Number(paymentIntervalMonths) || 1);
const yearsNum = Math.max(1, Number(agreementYears) || 2);
const installmentCount = Math.floor((yearsNum * 12) / intervalNum);
const intervalLabel =
  intervalNum === 1 ? "Every 1 Month" : `Every ${intervalNum} Months`;

const formattedInstallmentPlan =
  paymentType === "full"
    ? "Full Cash"
    : `Start: ${agreementStartDate} | ${intervalLabel} (${yearsNum} Years Agreement, ${installmentCount} Installments)`;

      const leadPayload: any = {
        name: clientName,
        phone: fullPhone,
        source: finalSource,
        apartment_id: apartmentLabels || null,
        unit_key: unitKeys || null,
        project_id: selectedProjectId,
        marketer_id: currentMarketer?.id,
        marketer_name: currentMarketer?.name,
        status: targetStatus,
        site_visit: siteVisit,
        office_visit: officeVisit,
        site_visit_date: siteVisit ? siteVisitDate : null,
        office_visit_date: officeVisit ? officeVisitDate : null,
        cpo: uploadedCpoUrl || null,
        receipt_url: primaryReceiptUrl || null,
        payment_type:
          targetStatus === "Negotiation" || targetStatus === "Closed"
            ? paymentType
            : null,
        total_payment:
          (targetStatus === "Negotiation" || targetStatus === "Closed") &&
          totalPayment
            ? parseCurrencyValue(totalPayment)
            : null,
        down_payment:
          (targetStatus === "Negotiation" || targetStatus === "Closed") &&
          downPayment
            ? parseCurrencyValue(downPayment)
            : null,
        installment_plan:
          targetStatus === "Negotiation" || targetStatus === "Closed"
            ? formattedInstallmentPlan
            : null,
        memo:
          (targetStatus === "Negotiation" || targetStatus === "Closed") && memo
            ? memo
            : null,
      };

      let savedLeadId = editingLeadId;

      if (editingLeadId) {
        const { data: updatedData, error: updateError } = await supabase
          .from("leads")
          .update(leadPayload)
          .eq("id", editingLeadId)
          .select();

        if (updateError) {
          alert(
            `❌ Failed to update lead! Database error: ${updateError.message}`,
          );
          return;
        }

        if (!updatedData || updatedData.length === 0) {
          alert(
            '❌ Database update failed! Check Supabase RLS policies for UPDATE on the "leads" table.',
          );
          return;
        }

        const savedLead = updatedData[0];
        setLeads((prev) =>
          prev.map((l) =>
            l.id === editingLeadId
              ? { ...savedLead, receipts: l.receipts || [] }
              : l,
          ),
        );
      } else {
        // 🛡️ فحص منع التكرار: إذا تم حفظ نفس الرقم في نفس المشروع خلال آخر دقيقتين
        const twoMinutesAgo = new Date(
          Date.now() - 2 * 60 * 1000,
        ).toISOString();

        const { data: recentDuplicates } = await supabase
          .from("leads")
          .select("id")
          .eq("phone", fullPhone)
          .eq("project_id", selectedProjectId)
          .gte("created_at", twoMinutesAgo)
          .limit(1);

        if (recentDuplicates && recentDuplicates.length > 0) {
          alert("⚠️ This client was already saved just now!");
          if (currentMarketer) {
            fetchLeadsForMarketer(currentMarketer.id, currentMarketer.name);
          }
          resetForm();
          return;
        }

        const { data: leadData, error: leadError } = await supabase
          .from("leads")
          .insert([leadPayload])
          .select();

        if (leadError) {
          alert(`❌ Failed to save lead! Database error: ${leadError.message}`);
          return;
        }

        if (leadData && leadData[0]) {
          savedLeadId = leadData[0].id;
          setLeads((prev) => [{ ...leadData[0], receipts: [] }, ...prev]);
        }
      }

      // 📜 حفظ جميع الإيصالات المرفوعة في جدول receipts دفعة واحدة
      if (uploadedReceiptUrls.length > 0 && savedLeadId) {
        const receiptsPayload = uploadedReceiptUrls.map((url) => ({
          lead_id: savedLeadId,
          receipt_url: url,
          upload_date: new Date().toISOString(),
          status: "pending",
          notes: memo || `Receipt uploaded for Closed Deal`,
        }));

        const { data: insertedReceipts, error: receiptDbError } = await supabase
          .from("receipts")
          .insert(receiptsPayload)
          .select();

        if (!receiptDbError && insertedReceipts) {
          setLeads((prev) =>
            prev.map((l) => {
              if (l.id === savedLeadId) {
                return {
                  ...l,
                  receipts: [...insertedReceipts, ...(l.receipts || [])],
                };
              }
              return l;
            }),
          );
        } else if (receiptDbError) {
          console.warn(
            "Could not insert to receipts table:",
            receiptDbError.message,
          );
        }
      }

      if (selectedUnits.length > 0 && targetStatus !== "New") {
        const baseCellStatus =
          targetStatus === "Request for Qualification"
            ? "pending"
            : targetStatus === "Closed"
              ? "unavailable"
              : "reserved";

        for (const unit of selectedUnits) {
          const currentCellStatus =
            matrix[`${unit.floorName.trim()}___${unit.unitTypeId}`] ||
            matrix[`${unit.floorName}___${unit.unitTypeId}`] ||
            "";
          const finalCellStatus = buildMatrixStatus(
            baseCellStatus,
            isFullFinishStatus(currentCellStatus),
          );

          await supabase.from("srm_matrix_cells").upsert(
            {
              project_id: selectedProjectId,
              floor_name: unit.floorName,
              unit_type_id: unit.unitTypeId,
              status: finalCellStatus,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "project_id,floor_name,unit_type_id" },
          );
        }
        await fetchMatrixData(selectedProjectId);
      }

      // ========================================================
      // 👇 إرسال الإشعار للأدمن بعد نجاح حفظ البيانات 👇
      // ========================================================
      if (
        (targetStatus === "Request for Qualification" && uploadedCpoUrl) ||
        (targetStatus === "Closed" && uploadedReceiptUrls.length > 0)
      ) {
        console.log("Triggering Admin Notification Edge Function...");

        try {
          const filesToSend =
            targetStatus === "Request for Qualification"
              ? [uploadedCpoUrl]
              : uploadedReceiptUrls;

          const { data: invokeData, error: invokeError } =
            await supabase.functions.invoke("notify-admin", {
              body: {
                leadId: savedLeadId,
                marketerName: currentMarketer?.name || "Unknown Marketer",
                clientName: clientName,
                actionType:
                  targetStatus === "Request for Qualification"
                    ? "CPO"
                    : "RECEIPT",
                status: targetStatus,
                project:
                  projects.find((p) => p.id === selectedProjectId)?.name ||
                  "N/A",
                unit: apartmentLabels || "N/A",
                files: filesToSend,
              },
            });

          if (invokeError) {
            console.error("Supabase Invoke Error:", invokeError);
            alert(
              `⚠️ Warning: Lead saved, but failed to send email notification to Admin. Error: ${invokeError.message}`,
            );
          } else {
            console.log("Edge Function Response:", invokeData);
            if (invokeData && invokeData.error) {
              alert(
                `⚠️ Warning: Email notification failed at Resend API. Error: ${invokeData.error.message || invokeData.error}`,
              );
            }
          }
        } catch (notifyError: any) {
          console.error("Failed to send admin notification:", notifyError);
          alert(
            `⚠️ Critical Error calling Edge Function: ${notifyError.message}`,
          );
        }
      }
      // ========================================================

      alert(
        `✅ Lead successfully ${editingLeadId ? "updated" : "saved"} as "${targetStatus}"!`,
      );
      setLeadTab(targetStatus);
      resetForm();
    } catch (err: any) {
      alert(`❌ Unexpected Error: ${err.message}`);
    } finally {
      // 🔓 فك القفل دائماً سواء نجح الحفظ أو فشل
      isSavingLeadRef.current = false;
      setIsSavingLead(false);
    }
  };

  const filteredLeads =
    leadTab === "All"
      ? leads
      : leads.filter((l) => normalizeStatus(l.status) === leadTab);

  if (loadingUser) {
    return (
      <div className="min-h-[100dvh] bg-slate-950 flex items-center justify-center text-white p-4">
        <div className="text-center">
          <div className="w-10 h-10 border-4 border-teal-500 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-xs font-semibold text-slate-400">
            Loading application...
          </p>
        </div>
      </div>
    );
  }

  // SCREEN 1: AUTHENTICATION SCREEN
  if (!currentMarketer || isUpdatePassword) {
    return (
      <div
        className="min-h-[100dvh] w-full flex items-center justify-center bg-slate-950 p-3 sm:p-6 lg:p-8 pb-8 font-sans overflow-x-hidden"
        dir="ltr"
      >
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 bg-slate-900 rounded-2xl sm:rounded-3xl overflow-hidden shadow-2xl border border-slate-800/80">
          <div className="relative hidden lg:flex lg:col-span-5 flex-col justify-between p-8 xl:p-10 overflow-hidden">
            <img
              src="https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?q=80&w=1200&auto=format&fit=crop"
              alt="Luxury Architecture"
              className="absolute inset-0 h-full w-full object-cover scale-105 transition-transform duration-1000 hover:scale-100"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-teal-950/80 to-teal-900/40" />

            <div className="relative z-10">
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-teal-500/20 backdrop-blur-md border border-teal-400/30 text-teal-300 text-xs font-semibold uppercase tracking-wider mb-6">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Premium
                Sales Portal
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-400 flex items-center justify-center text-slate-950 font-black text-xl shadow-lg shadow-amber-400/20">
                  H
                </div>
                <div>
                  <h2 className="text-2xl font-extrabold text-white tracking-tight leading-tight">
                    Marketer<span className="text-amber-400">Portal</span>
                  </h2>
                  <p className="text-xs text-teal-200/70 font-medium">
                    Real Estate Intelligence
                  </p>
                </div>
              </div>
            </div>

            <div className="relative z-10 bg-slate-900/60 backdrop-blur-xl p-6 rounded-2xl border border-white/10 shadow-2xl">
              <div className="flex items-center gap-2 text-amber-400 mb-2">
                <ShieldCheck className="w-5 h-5" />
                <span className="text-xs font-bold uppercase tracking-wider">
                  Trusted Ecosystem
                </span>
              </div>
              <p className="text-slate-200 text-sm font-medium leading-relaxed">
                "Empowering real estate marketers with real-time analytics,
                inventory management, and seamless deal closing."
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 p-4 sm:p-8 lg:p-12 flex flex-col justify-center bg-slate-900">
            <div className="mb-5 sm:mb-8">
              <h1 className="text-xl sm:text-3xl font-extrabold text-white tracking-tight">
                {isUpdatePassword
                  ? "Set New Password"
                  : isForgotPassword
                    ? "Reset Password"
                    : isSignUp
                      ? "Create Marketer Account"
                      : "Welcome Back"}
              </h1>
              <p className="text-slate-400 text-xs sm:text-sm mt-1.5">
                {isUpdatePassword
                  ? "Enter your new password. Changes require Admin re-approval."
                  : isForgotPassword
                    ? "Enter your email address to receive a password reset link."
                    : isSignUp
                      ? "Register now to join our exclusive marketer network"
                      : "Enter your credentials to access your sales workspace"}
              </p>
            </div>

            {!isForgotPassword && !isUpdatePassword && (
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 rounded-xl sm:rounded-2xl mb-5 sm:mb-8 border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(false);
                    setIsForgotPassword(false);
                    setAuthError("");
                    setAuthSuccess("");
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 sm:py-3 rounded-lg sm:rounded-xl font-bold text-xs sm:text-sm transition-all duration-200 touch-manipulation ${
                    !isSignUp
                      ? "bg-[#00474b] text-white shadow-lg shadow-teal-900/30"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <User className="w-4 h-4" />
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(true);
                    setIsForgotPassword(false);
                    setAuthError("");
                    setAuthSuccess("");
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 sm:py-3 rounded-lg sm:rounded-xl font-bold text-xs sm:text-sm transition-all duration-200 touch-manipulation ${
                    isSignUp
                      ? "bg-[#00474b] text-white shadow-lg shadow-teal-900/30"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  <UserPlus className="w-4 h-4" />
                  Register
                </button>
              </div>
            )}

            {authError && (
              <div className="bg-red-500/10 border-l-4 border-red-500 text-red-300 p-3.5 rounded-xl text-xs mb-5 font-medium">
                {authError}
              </div>
            )}

            {authSuccess && (
              <div className="bg-emerald-500/10 border-l-4 border-emerald-500 text-emerald-300 p-3.5 rounded-xl text-xs mb-5 font-medium">
                {authSuccess}
              </div>
            )}

            {isUpdatePassword ? (
              <form onSubmit={handleSetNewPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    New Password *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1 touch-manipulation"
                    >
                      {showPassword ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Confirm New Password *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1 touch-manipulation"
                    >
                      {showConfirmPassword ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full mt-2 py-3.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm tracking-wide transition-all shadow-lg shadow-amber-400/10 flex items-center justify-center gap-2 disabled:opacity-50 touch-manipulation"
                >
                  <KeyRound className="w-4 h-4" />
                  <span>
                    {authLoading
                      ? "Updating..."
                      : "Update & Submit for Admin Approval"}
                  </span>
                </button>
              </form>
            ) : isForgotPassword ? (
              <form onSubmit={handleResetPassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="marketer@company.com"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full py-3.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm tracking-wide transition-all shadow-lg shadow-amber-400/10 flex items-center justify-center gap-2 disabled:opacity-50 touch-manipulation"
                >
                  <span>
                    {authLoading ? "Sending link..." : "Send Reset Link"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsForgotPassword(false);
                    setAuthError("");
                    setAuthSuccess("");
                  }}
                  className="w-full text-center text-xs font-bold text-slate-400 hover:text-teal-400 pt-2 transition touch-manipulation"
                >
                  ← Back to Sign In
                </button>
              </form>
            ) : !isSignUp ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Email Address
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="marketer@company.com"
                      className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsForgotPassword(true);
                        setAuthError("");
                        setAuthSuccess("");
                      }}
                      className="text-xs text-teal-400 font-semibold hover:text-teal-300 transition-colors touch-manipulation"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-10 py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1 touch-manipulation"
                    >
                      {showPassword ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full mt-2 py-3.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm tracking-wide transition-all shadow-lg shadow-amber-400/10 flex items-center justify-center gap-2 group disabled:opacity-50 touch-manipulation"
                >
                  <span>
                    {authLoading ? "Signing in..." : "Sign In to Workspace"}
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignUp} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Full Name *
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="text"
                      required
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      placeholder="John Doe"
                      className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Marketer Type *
                  </label>
                  <div className="relative">
                    <Briefcase className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <select
                      value={signupType}
                      onChange={(e) => setSignupType(e.target.value as any)}
                      className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all cursor-pointer"
                      required
                    >
                      <option
                        value="Internal Sale"
                        className="bg-slate-900 text-white"
                      >
                        Internal Sale
                      </option>
                      <option
                        value="Freelance"
                        className="bg-slate-900 text-white"
                      >
                        Freelance
                      </option>
                      <option value="Agent" className="bg-slate-900 text-white">
                        Agent
                      </option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Email Address *
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type="email"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="name@company.com"
                      className="w-full pl-10 pr-4 py-2.5 sm:py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Phone Number *
                  </label>
                  <div className="flex gap-2 items-stretch">
                    <SearchableCountrySelect
                      value={signupCountryCode}
                      onChange={(code) => setSignupCountryCode(code)}
                      isDark={true}
                    />
                    <div className="relative flex-1 min-w-0">
                      <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                      <input
                        type="tel"
                        required
                        value={signupPhone}
                        onChange={(e) => setSignupPhone(e.target.value)}
                        placeholder="9xxxxxxx"
                        className="w-full pl-10 pr-3 py-2.5 sm:py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Password *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-10 py-2.5 sm:py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1 touch-manipulation"
                    >
                      {showPassword ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">
                    Confirm Password *
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                    <input
                      type={showConfirmPassword ? "text" : "password"}
                      required
                      value={signupConfirmPassword}
                      onChange={(e) => setSignupConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-10 pr-10 py-2.5 sm:py-3 rounded-xl bg-slate-950/60 border border-slate-800 text-white placeholder-slate-500 text-base sm:text-sm focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors p-1 touch-manipulation"
                    >
                      {showConfirmPassword ? (
                        <Eye className="w-4 h-4" />
                      ) : (
                        <EyeOff className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full mt-2 py-3.5 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs sm:text-sm tracking-wide transition-all shadow-lg shadow-amber-400/10 flex items-center justify-center gap-2 group disabled:opacity-50 touch-manipulation"
                >
                  <span>
                    {authLoading
                      ? "Submitting Request..."
                      : "Submit Registration"}
                  </span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // SCREEN 2: MAIN DASHBOARD
  return (
    <div
      className="p-2 sm:p-5 pb-10 bg-[#eef2f5] min-h-[100dvh] text-left font-sans overflow-x-hidden"
      dir="ltr"
    >
      {/* 🟢 TOP HEADER BAR */}
      <div className="bg-[#00474b] text-white p-3 sm:px-5 sm:py-3 rounded-xl sm:rounded-lg shadow-sm mb-3.5 sm:mb-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 sm:gap-4 w-full sm:w-auto">
          <div className="flex items-center justify-between w-full sm:w-auto">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 bg-amber-400 rounded-sm flex items-center justify-center font-black text-[#00474b] text-xs">
                H
              </div>
              <span className="font-bold text-sm sm:text-base tracking-wide text-white">
                Marketer{" "}
                <span className="text-amber-400 font-normal">Portal</span>
              </span>
            </div>

            <button
              onClick={handleLogout}
              className="sm:hidden bg-teal-900/80 active:bg-teal-950 text-teal-100 border border-teal-600/60 px-3 py-1.5 rounded-lg text-xs font-semibold transition touch-manipulation"
            >
              Logout
            </button>
          </div>

          <div className="h-4 w-[1px] bg-teal-600/60 hidden sm:block" />

          <div className="text-xs flex items-center gap-1.5 flex-wrap">
            <span className="text-teal-100">Welcome Back, </span>

            {currentMarketer.marketer_type && (
              <span className="bg-amber-400/20 text-amber-300 border border-amber-400/40 text-[10px] font-bold px-1.5 py-0.5 rounded shadow-sm">
                {currentMarketer.marketer_type}
              </span>
            )}

            <span className="font-semibold text-white">
              {currentMarketer.name}
            </span>
            <span className="text-teal-200/80 text-[11px] truncate max-w-[200px] sm:max-w-none">
              ({currentMarketer.email})
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-3 w-full sm:w-auto text-xs pt-2 sm:pt-0 border-t border-teal-800/60 sm:border-t-0">
          {projects.length > 0 && (
            <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-start">
              <span className="text-teal-100 font-medium whitespace-nowrap">
                Project:
              </span>
              <select
                value={selectedProjectId}
                onChange={(e) => {
                  setSelectedProjectId(e.target.value);
                  setSelectedUnits([]);
                }}
                className="px-2.5 py-1.5 sm:py-1 bg-[#00383b] border border-teal-600/80 font-bold text-amber-300 rounded-lg sm:rounded text-base sm:text-xs outline-none focus:ring-1 focus:ring-amber-400 flex-1 sm:flex-initial"
              >
                {projects.map((p) => (
                  <option
                    key={p.id}
                    value={p.id}
                    className="bg-slate-900 text-white"
                  >
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            onClick={handleLogout}
            className="hidden sm:block bg-transparent hover:bg-teal-900/80 text-teal-100 border border-teal-600/60 px-2.5 py-1 rounded text-xs font-medium transition"
          >
            Logout
          </button>
        </div>
      </div>

      {loadingProjects ? (
        <div className="bg-white p-8 sm:p-12 rounded-xl shadow-sm text-center text-gray-500">
          <div className="w-8 h-8 border-4 border-[#00474b] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
          <p className="text-xs font-semibold">
            Loading projects from Database...
          </p>
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white p-8 sm:p-12 rounded-xl shadow-sm text-center text-gray-500">
          <p className="text-base font-bold text-gray-700">
            No Projects Available
          </p>
          <p className="text-xs text-gray-500 mt-1">
            There are no projects added by Admin yet. Please check back later.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
          {/* 📊 LEFT: AVAILABLE STOCKS TABLE */}
          <div className="lg:col-span-7 xl:col-span-8 bg-white p-3 sm:p-4 rounded-xl sm:rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-amber-500 text-base sm:text-lg">🟡</span>
                <h2 className="text-xs sm:text-sm font-black text-[#00474b] uppercase tracking-wider">
                  AVAILABLE STOCKS
                </h2>
              </div>
              <span className="sm:hidden text-[10px] text-gray-400 font-medium">
                ↔ Swipe table
              </span>
            </div>

            {loadingDetails ? (
              <div className="p-8 sm:p-12 text-center text-gray-400">
                <div className="w-6 h-6 border-2 border-[#00474b] border-t-transparent rounded-full animate-spin mx-auto mb-2"></div>
                <p className="text-xs">Loading matrix data...</p>
              </div>
            ) : (
              <div className="overflow-x-auto overflow-y-auto max-h-[58vh] lg:max-h-none rounded-lg border border-gray-300 overscroll-contain [-webkit-overflow-scrolling:touch]">
                <table className="w-full border-collapse text-center text-xs font-sans min-w-[460px]">
                  <thead className="sticky top-0 z-20">
                    <tr className="bg-[#00474b] text-white">
                      <th
                        rowSpan={2}
                        className="sticky left-0 z-30 bg-[#00474b] border border-teal-800 p-1.5 sm:p-2 font-bold min-w-[78px] sm:min-w-[85px] shadow-[1px_0_0_0_#115e59]"
                      >
                        Floor
                      </th>
                      <th
                        colSpan={unitTypes.length || 1}
                        className="border border-teal-800 p-1.5 font-semibold text-xs"
                      >
                        Type of Houses & Price Plans
                      </th>
                      <th
                        rowSpan={2}
                        className="border border-teal-800 p-1.5 sm:p-2 font-bold min-w-[55px] sm:min-w-[70px]"
                      >
                        Remark
                      </th>
                    </tr>

                    <tr className="bg-[#00474b] text-white">
                      {unitTypes.map((ut) => (
                        <th
                          key={ut.id}
                          className="border border-teal-800 p-1.5 sm:p-2 font-semibold min-w-[85px]"
                        >
                          <div className="leading-tight">{ut.title}</div>
                          <div className="font-medium text-[10px] text-teal-200">
                            {ut.area} m²
                          </div>
                          {ut.totalPrice && (
                            <div className="text-[10px] text-amber-300 font-bold mt-0.5">
                              ${ut.totalPrice.toLocaleString()}
                            </div>
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>

                  <tbody>
                    {floors.map((floorObj) => (
                      <tr key={floorObj.id} className="hover:bg-gray-50">
                        <td className="sticky left-0 z-10 border border-gray-300 bg-white text-gray-800 font-bold p-2 text-left px-2.5 text-[11px] sm:text-xs shadow-[1px_0_3px_rgba(0,0,0,0.06)]">
                          {floorObj.floor_name}
                        </td>

                        {unitTypes.map((ut) => {
                          const fName = (floorObj.floor_name || "").trim();
                          const utId = ut.id;
                          const utTitle = (ut.title || "").trim();

                          const rawStatus =
                            matrix[`${fName}___${utId}`] ||
                            matrix[`${fName}___${utTitle}`] ||
                            matrix[`${floorObj.floor_name}___${ut.id}`] ||
                            matrix[`${floorObj.floor_name}___${ut.title}`] ||
                            "unavailable";

                          const baseStatus = getBaseStatus(rawStatus);
                          const isFF = isFullFinishStatus(rawStatus);
                          const isSelected = selectedUnits.some(
                            (u) => u.key === `${fName}___${utId}`,
                          );

                          let bgClass =
                            "bg-[#d92525] text-white cursor-not-allowed";
                          let cellContent: React.ReactNode = null;

                          if (baseStatus === "available") {
                            bgClass = isFF
                              ? "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 cursor-pointer text-white font-extrabold"
                              : "bg-[#00b050] hover:bg-emerald-600 active:bg-emerald-700 cursor-pointer text-white";

                            if (isSelected) {
                              cellContent = (
                                <div className="flex flex-col items-center leading-tight">
                                  <span className="text-[9px] bg-black text-amber-300 px-1.5 py-0.5 rounded font-black shadow inline-block">
                                    ✓ Selected
                                  </span>
                                  {isFF && (
                                    <span className="text-[8px] mt-0.5">
                                      FULL FINISH
                                    </span>
                                  )}
                                </div>
                              );
                            } else if (isFF) {
                              cellContent = (
                                <span className="text-[10px] uppercase">
                                  FULL FINISH
                                </span>
                              );
                            }
                          } else if (baseStatus === "pending") {
                            bgClass =
                              "bg-gray-400 hover:bg-gray-500 text-white font-bold cursor-not-allowed";
                            cellContent = (
                              <div className="flex flex-col items-center leading-tight">
                                <span className="text-[10px] uppercase">
                                  PENDING
                                </span>
                                {isFF && (
                                  <span className="text-[8px] bg-blue-600 text-white px-1 py-0.5 rounded mt-0.5 font-extrabold">
                                    FULL FINISH
                                  </span>
                                )}
                              </div>
                            );
                          } else if (baseStatus === "reserved") {
                            bgClass =
                              "bg-[#f2b827] hover:bg-amber-500 cursor-pointer text-black font-semibold";
                            cellContent = (
                              <div className="flex flex-col items-center leading-tight">
                                <span className="text-[10px] uppercase">
                                  RESERVED
                                </span>
                                {isFF && (
                                  <span className="text-[8px] bg-blue-600 text-white px-1 py-0.5 rounded mt-0.5 font-extrabold">
                                    FULL FINISH
                                  </span>
                                )}
                              </div>
                            );
                          } else if (
                            baseStatus === "shop" ||
                            baseStatus === "business"
                          ) {
                            bgClass =
                              "bg-[#d92525] text-white font-bold cursor-not-allowed";
                            cellContent = (
                              <span className="text-[10px] uppercase">
                                {rawStatus}
                              </span>
                            );
                          } else if (
                            baseStatus === "unavailable" ||
                            !rawStatus
                          ) {
                            bgClass =
                              "bg-[#d92525] text-white cursor-not-allowed";
                            cellContent = isFF ? (
                              <div className="flex flex-col items-center leading-tight">
                                <span className="text-[10px] font-bold uppercase">
                                  SOLD
                                </span>
                                <span className="text-[8px] bg-blue-600 text-white px-1 py-0.5 rounded mt-0.5 font-extrabold">
                                  FULL FINISH
                                </span>
                              </div>
                            ) : null;
                          } else {
                            bgClass =
                              "bg-[#d92525] text-white font-extrabold text-[10px] uppercase cursor-not-allowed";
                            cellContent = rawStatus.toUpperCase();
                          }

                          return (
                            <td
                              key={ut.id}
                              onClick={() =>
                                handleCellClick(
                                  floorObj.floor_name,
                                  ut,
                                  rawStatus,
                                )
                              }
                              className={`border border-gray-300 p-2.5 sm:p-2.5 min-h-[42px] transition-all text-center touch-manipulation select-none ${bgClass} ${
                                isSelected
                                  ? "ring-2 ring-inset ring-blue-600"
                                  : ""
                              }`}
                              title={`Floor ${floorObj.floor_name} - ${ut.title} (${rawStatus.toUpperCase()})`}
                            >
                              {cellContent}
                            </td>
                          );
                        })}

                        <td className="border border-gray-300 bg-white text-gray-500 p-1 text-[11px]">
                          -
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 📝 RIGHT: ACTION FORM & LEADS SECTION */}
          <div
            ref={formSectionRef}
            className="lg:col-span-5 xl:col-span-4 space-y-4 sm:space-y-5 scroll-mt-3"
          >
            {/* 1. Add Lead & Take Action Card */}
            <div
              className={`p-3.5 sm:p-4 rounded-xl sm:rounded-lg shadow-sm border ${
                editingLeadId
                  ? "bg-amber-50/70 border-amber-300"
                  : "bg-white border-gray-200"
              }`}
            >
              <div className="flex items-center justify-between mb-3 border-l-4 border-amber-400 pl-2.5">
                <h2 className="font-bold text-gray-800 text-xs sm:text-sm">
                  {editingLeadId
                    ? "✏️ Edit Lead Record"
                    : "Add Lead & Take Action"}
                </h2>

                {editingLeadId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs sm:text-[10px] bg-gray-200 active:bg-gray-300 text-gray-700 font-bold px-2.5 py-1 rounded-lg touch-manipulation"
                  >
                    Cancel
                  </button>
                )}
              </div>

              <form
                onSubmit={handleSaveLeadWithAction}
                className="space-y-3.5 sm:space-y-3 text-xs"
              >
                <div>
                  <label className="block font-semibold text-gray-700 mb-1">
                    Action / Status *
                  </label>
                  <select
                    value={actionStatus}
                    onChange={(e: any) => {
                      setActionStatus(normalizeStatus(e.target.value));
                      if (e.target.value === "New") {
                        setSelectedUnits([]);
                      }
                    }}
                    className="w-full p-2.5 sm:p-2 bg-white border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs font-semibold text-gray-800 focus:ring-1 focus:ring-[#00474b] outline-none cursor-pointer"
                  >
                    <option value="New">New (Save Lead without Unit)</option>
                    <option value="Request for Qualification">
                      Request for Qualification (Reserve Unit)
                    </option>
                    <option value="Negotiation">
                      Negotiation (Payment Terms)
                    </option>
                    <option value="Closed">Closed (Completed Deal)</option>
                  </select>

                  {/* مربعات اختيار الزيارات مع تاريخ أوتوماتيكي */}
                  <div className="flex flex-col gap-2 mt-2.5">
                    {/* زيارة الموقع */}
                    <div className="flex items-center justify-between bg-gray-50 border border-gray-200 p-2 sm:p-1.5 rounded-lg">
                      <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer hover:text-[#00474b] transition touch-manipulation">
                        <input
                          type="checkbox"
                          checked={siteVisit}
                          onChange={(e) => {
                            const isChecked = e.target.checked;
                            setSiteVisit(isChecked);
                            if (isChecked) {
                              setSiteVisitDate(getCurrentDateTime());
                            } else {
                              setSiteVisitDate(null);
                            }
                          }}
                          className="w-4 h-4 sm:w-3.5 sm:h-3.5 rounded border-gray-300 text-[#00474b] focus:ring-[#00474b] cursor-pointer"
                        />
                        📍 Site Visit
                      </label>
                      {siteVisit && siteVisitDate && (
                        <span className="text-[10px] text-gray-500 font-medium">
                          {siteVisitDate}
                        </span>
                      )}
                    </div>

                    {/* زيارة المكتب */}
                    <div className="flex items-center justify-between bg-gray-50 border border-gray-200 p-2 sm:p-1.5 rounded-lg">
                      <label className="flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer hover:text-[#00474b] transition touch-manipulation">
                        <input
                          type="checkbox"
                          checked={officeVisit}
                          onChange={(e) => {
                            const isChecked = e.target.checked;
                            setOfficeVisit(isChecked);
                            if (isChecked) {
                              setOfficeVisitDate(getCurrentDateTime());
                            } else {
                              setOfficeVisitDate(null);
                            }
                          }}
                          className="w-4 h-4 sm:w-3.5 sm:h-3.5 rounded border-gray-300 text-[#00474b] focus:ring-[#00474b] cursor-pointer"
                        />
                        🏢 Office Visit
                      </label>
                      {officeVisit && officeVisitDate && (
                        <span className="text-[10px] text-gray-500 font-medium">
                          {officeVisitDate}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {actionStatus !== "New" && (
                  <div>
                    <label className="block font-medium text-gray-700 mb-1">
                      Selected Units ({selectedUnits.length}) *
                    </label>
                    {selectedUnits.length === 0 ? (
                      <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px] font-medium text-center">
                        ↑ Tap any GREEN cell in the table to select
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-36 overflow-y-auto overscroll-contain">
                        {selectedUnits.map((u, idx) => (
                          <div
                            key={idx}
                            className="bg-emerald-50 border border-emerald-300 rounded-lg p-2 sm:p-1.5 text-[11px] flex justify-between items-center gap-2"
                          >
                            <span className="font-bold text-emerald-900 break-words">
                              {u.label}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedUnits((prev) =>
                                  prev.filter((item) => item.key !== u.key),
                                )
                              }
                              className="text-red-500 font-bold hover:text-red-700 text-xs p-1.5 touch-manipulation"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. John Doe"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full p-2.5 sm:p-2 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs outline-none focus:ring-1 focus:ring-[#00474b]"
                    required
                  />
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="font-medium text-gray-700">
                      Phone Number *
                    </label>
                    {isPhoneDisabled && (
                      <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                        🔒 Fixed in Negotiation
                      </span>
                    )}
                  </div>
                  <div className="flex gap-1.5 items-stretch">
                    <SearchableCountrySelect
                      value={countryCode}
                      onChange={(code) => setCountryCode(code)}
                      disabled={isPhoneDisabled}
                      isDark={false}
                    />
                    <input
                      type="tel"
                      placeholder="9xxxxxxx / 5xxxxxxx"
                      value={clientPhone}
                      disabled={isPhoneDisabled}
                      onChange={(e) => setClientPhone(e.target.value)}
                      className={`flex-1 min-w-0 p-2.5 sm:p-2 border rounded-lg sm:rounded text-base sm:text-xs outline-none ${
                        isPhoneDisabled
                          ? "bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed font-medium"
                          : "border-gray-300 focus:ring-1 focus:ring-[#00474b]"
                      }`}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-gray-700 mb-1">
                    Lead Source *
                  </label>
                  <select
                    value={clientSource}
                    onChange={(e) => {
                      setClientSource(e.target.value);
                      if (e.target.value !== "Other") {
                        setCustomSource("");
                      }
                    }}
                    className="w-full p-2.5 sm:p-2 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs bg-white outline-none focus:ring-1 focus:ring-[#00474b]"
                    required
                  >
                    <option value="Facebook boost">Facebook boost</option>
                    <option value="telegram">telegram</option>
                    <option value="YouTube">YouTube</option>
                    <option value="Instagram">Instagram</option>
                    <option value="survey">survey</option>
                    <option value="called call">called call</option>
                    <option value="purchased leads">purchased leads</option>
                    <option value="walk in">walk in</option>
                    <option value="company lead">company lead</option>
                    <option value="linkedin">linkedin</option>
                    <option value="company boost">company boost</option>
                    <option value="Other">Other...</option>
                  </select>

                  {clientSource === "Other" && (
                    <input
                      type="text"
                      placeholder="Please specify lead source..."
                      value={customSource}
                      onChange={(e) => setCustomSource(e.target.value)}
                      className="w-full mt-2 p-2.5 sm:p-2 border border-amber-300 bg-amber-50 rounded-lg sm:rounded text-base sm:text-xs outline-none focus:ring-1 focus:ring-[#00474b]"
                      required
                    />
                  )}
                </div>

                {/* 🖼️ CPO Image Upload Field */}
                {actionStatus === "Request for Qualification" && (
                  <div className="bg-amber-50/80 p-3 border border-amber-200 rounded-lg space-y-2">
                    <label className="block font-bold text-amber-900 text-xs flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-amber-700" />
                      Upload CPO Image (CPO)
                    </label>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      onChange={(e) => {
                        if (e.target.files && e.target.files[0]) {
                          setCpoFile(e.target.files[0]);
                        }
                      }}
                      className="w-full text-xs text-gray-700 file:mr-2 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:font-bold file:bg-[#00474b] file:text-white hover:file:bg-[#00383b] cursor-pointer bg-white border border-gray-300 rounded-lg p-1"
                    />
                    {cpoFile && (
                      <p className="text-[11px] text-emerald-700 font-bold flex items-center gap-1 break-all">
                        ✓ Selected file: {cpoFile.name}
                      </p>
                    )}
                    {!cpoFile && cpoUrl && (
                      <div className="text-[11px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1 bg-white p-2 rounded border border-gray-200">
                        <span className="text-gray-600 font-medium">
                          Existing CPO Attachment:
                        </span>
                        <a
                          href={cpoUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#00474b] font-bold underline hover:text-teal-700"
                        >
                          View Attachment 📎
                        </a>
                      </div>
                    )}
                  </div>
                )}

                {/* 💳 Negotiation Details */}
                {actionStatus === "Negotiation" && (
                  <div className="bg-teal-50/60 p-3 border border-teal-200 rounded-lg space-y-2.5">
                    <h3 className="font-bold text-[#00474b] text-[11px] border-b border-teal-200 pb-1">
                      📝 Negotiation Details
                    </h3>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-1">
                        Payment Method *
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 bg-white p-1 border border-gray-300 rounded-lg">
                        <label
                          className={`flex items-center justify-center gap-1 p-2 sm:p-1.5 text-[11px] font-bold rounded-md cursor-pointer transition touch-manipulation ${
                            paymentType === "full"
                              ? "bg-[#00474b] text-white"
                              : "text-gray-600 hover:bg-gray-100"
                          }`}
                        >
                          <input
                            type="radio"
                            name="paymentType"
                            value="full"
                            checked={paymentType === "full"}
                            onChange={() => setPaymentType("full")}
                            className="hidden"
                          />
                          Full Payment
                        </label>
                        <label
                          className={`flex items-center justify-center gap-1 p-2 sm:p-1.5 text-[11px] font-bold rounded-md cursor-pointer transition touch-manipulation ${
                            paymentType === "progressive"
                              ? "bg-[#00474b] text-white"
                              : "text-gray-600 hover:bg-gray-100"
                          }`}
                        >
                          <input
                            type="radio"
                            name="paymentType"
                            value="progressive"
                            checked={paymentType === "progressive"}
                            onChange={() => setPaymentType("progressive")}
                            className="hidden"
                          />
                          Progressive
                        </label>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                        Total Payment (ETB)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 5,000,000"
                        value={totalPayment}
                        onChange={(e) =>
                          setTotalPayment(formatCurrencyInput(e.target.value))
                        }
                        className="w-full p-2 sm:p-1.5 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs outline-none focus:border-teal-600"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                        Down Payment (ETB)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 1,000,000"
                        value={downPayment}
                        onChange={(e) =>
                          setDownPayment(formatCurrencyInput(e.target.value))
                        }
                        className="w-full p-2 sm:p-1.5 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs outline-none focus:border-teal-600"
                      />
                    </div>

                    {paymentType === "progressive" && (
                      <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-lg space-y-2.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-purple-900 text-[11px]">
                            📅 Progressive Installment Schedule
                          </span>
                          <span className="text-[10px] bg-purple-200 text-purple-900 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                            {Math.floor(
                              (Math.max(1, Number(agreementYears) || 2) * 12) /
                                Math.max(1, Number(paymentIntervalMonths) || 1),
                            )}{" "}
                            Installments
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                              Agreement Date *
                            </label>
                            <input
                              type="date"
                              required
                              value={agreementStartDate}
                              onChange={(e) =>
                                setAgreementStartDate(e.target.value)
                              }
                              className="w-full p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                              Duration (Years)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={agreementYears}
                              onChange={(e) =>
                                setAgreementYears(e.target.value)
                              }
                              className="w-full p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white font-bold text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                              Pay Every (Months) *
                            </label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min={1}
                                max={24}
                                required
                                placeholder="Months"
                                value={paymentIntervalMonths}
                                onChange={(e) =>
                                  setPaymentIntervalMonths(e.target.value)
                                }
                                className="w-16 p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white font-bold text-center text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                              />
                              <select
                                value={
                                  ["1", "2", "3", "4", "6"].includes(
                                    paymentIntervalMonths,
                                  )
                                    ? paymentIntervalMonths
                                    : ""
                                }
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setPaymentIntervalMonths(e.target.value);
                                  }
                                }}
                                className="flex-1 p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white font-semibold text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                              >
                                <option value="1">Every 1 Month</option>
                                <option value="2">Every 2 Months</option>
                                <option value="3">Every 3 Months</option>
                                <option value="4">Every 4 Months</option>
                                <option value="6">Every 6 Months</option>
                                <option value="">Custom</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                        Memo / Notes
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Write extra details..."
                        value={memo}
                        onChange={(e) => setMemo(e.target.value)}
                        className="w-full p-2 sm:p-1.5 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs outline-none resize-none focus:border-teal-600"
                      />
                    </div>
                  </div>
                )}

                {/* 🔒 Closed Details */}
                {actionStatus === "Closed" && (
                  <div className="bg-emerald-50/70 p-3 border border-emerald-300 rounded-lg space-y-2.5">
                    <h3 className="font-bold text-emerald-900 text-[11px] border-b border-emerald-200 pb-1 flex items-center gap-1.5">
                      <ReceiptIcon className="w-3.5 h-3.5 text-emerald-700" />
                      Closed Details
                    </h3>

                    {/* طريقة الدفع */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-1">
                        Payment Method *
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 bg-white p-1 border border-gray-300 rounded-lg">
                        <label
                          className={`flex items-center justify-center gap-1 p-2 sm:p-1.5 text-[11px] font-bold rounded-md cursor-pointer transition touch-manipulation ${
                            paymentType === "full"
                              ? "bg-[#00474b] text-white"
                              : "text-gray-600 hover:bg-gray-100"
                          }`}
                        >
                          <input
                            type="radio"
                            name="closedPaymentType"
                            value="full"
                            checked={paymentType === "full"}
                            onChange={() => setPaymentType("full")}
                            className="hidden"
                          />
                          Full Payment
                        </label>
                        <label
                          className={`flex items-center justify-center gap-1 p-2 sm:p-1.5 text-[11px] font-bold rounded-md cursor-pointer transition touch-manipulation ${
                            paymentType === "progressive"
                              ? "bg-[#00474b] text-white"
                              : "text-gray-600 hover:bg-gray-100"
                          }`}
                        >
                          <input
                            type="radio"
                            name="closedPaymentType"
                            value="progressive"
                            checked={paymentType === "progressive"}
                            onChange={() => setPaymentType("progressive")}
                            className="hidden"
                          />
                          Progressive
                        </label>
                      </div>
                    </div>

                    {/* المبلغ الإجمالي */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                        Total Payment (ETB)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 10,300,000"
                        value={totalPayment}
                        onChange={(e) =>
                          setTotalPayment(formatCurrencyInput(e.target.value))
                        }
                        className="w-full p-2 sm:p-1.5 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs outline-none focus:border-teal-600"
                      />
                    </div>

                    {/* الدفعة الأولى */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                        Down Payment (ETB)
                      </label>
                      <input
                        type="text"
                        inputMode="decimal"
                        placeholder="e.g. 3,000,000"
                        value={downPayment}
                        onChange={(e) =>
                          setDownPayment(formatCurrencyInput(e.target.value))
                        }
                        className="w-full p-2 sm:p-1.5 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs outline-none focus:border-teal-600"
                      />
                    </div>

                    {/* خطة التقسيط بالرزنامة */}
                    {paymentType === "progressive" && (
                      <div className="p-2.5 bg-purple-50 border border-purple-200 rounded-lg space-y-2.5">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-purple-900 text-[11px]">
                            📅 Progressive Installment Schedule
                          </span>
                          <span className="text-[10px] bg-purple-200 text-purple-900 px-2 py-0.5 rounded-full font-bold whitespace-nowrap">
                            {Math.floor(
                              (Math.max(1, Number(agreementYears) || 2) * 12) /
                                Math.max(1, Number(paymentIntervalMonths) || 1),
                            )}{" "}
                            Installments
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                              Agreement Date *
                            </label>
                            <input
                              type="date"
                              required
                              value={agreementStartDate}
                              onChange={(e) =>
                                setAgreementStartDate(e.target.value)
                              }
                              className="w-full p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                              Duration (Years)
                            </label>
                            <input
                              type="number"
                              min={1}
                              max={10}
                              value={agreementYears}
                              onChange={(e) =>
                                setAgreementYears(e.target.value)
                              }
                              className="w-full p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white font-bold text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                              Pay Every (Months) *
                            </label>
                            <div className="flex gap-1.5">
                              <input
                                type="number"
                                min={1}
                                max={24}
                                required
                                placeholder="Months"
                                value={paymentIntervalMonths}
                                onChange={(e) =>
                                  setPaymentIntervalMonths(e.target.value)
                                }
                                className="w-16 p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white font-bold text-center text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                              />
                              <select
                                value={
                                  ["1", "2", "3", "4", "6"].includes(
                                    paymentIntervalMonths,
                                  )
                                    ? paymentIntervalMonths
                                    : ""
                                }
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setPaymentIntervalMonths(e.target.value);
                                  }
                                }}
                                className="flex-1 p-2 sm:p-1.5 border border-purple-300 rounded-lg bg-white font-semibold text-base sm:text-xs outline-none focus:ring-1 focus:ring-purple-500"
                              >
                                <option value="1">Every 1 Month</option>
                                <option value="2">Every 2 Months</option>
                                <option value="3">Every 3 Months</option>
                                <option value="4">Every 4 Months</option>
                                <option value="6">Every 6 Months</option>
                                <option value="">Custom</option>
                              </select>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* رفع الإيصالات المتعددة Upload Receipts */}
                    <div className="bg-white p-2.5 border border-emerald-200 rounded-lg space-y-2">
                      <label className="block font-bold text-emerald-900 text-[10px] flex items-center gap-1">
                        <Upload className="w-3.5 h-3.5 text-emerald-700" />
                        Upload Receipts (You can select multiple files)
                      </label>
                      <input
                        type="file"
                        multiple
                        accept="image/*,.pdf"
                        onChange={(e) => {
                          if (e.target.files && e.target.files.length > 0) {
                            const selectedFiles = Array.from(e.target.files);
                            setReceiptFiles((prev) => [
                              ...prev,
                              ...selectedFiles,
                            ]);
                            e.target.value = "";
                          }
                        }}
                        className="w-full text-xs text-gray-700 file:mr-2 file:py-1.5 file:px-2.5 file:rounded-md file:border-0 file:text-[11px] file:font-bold file:bg-[#00474b] file:text-white hover:file:bg-[#00383b] cursor-pointer bg-gray-50 border border-gray-300 rounded-lg p-1"
                      />

                      {receiptFiles.length > 0 && (
                        <div className="space-y-1 max-h-32 overflow-y-auto pt-1">
                          <p className="text-[10px] text-emerald-800 font-bold">
                            Selected Receipts ({receiptFiles.length}):
                          </p>
                          {receiptFiles.map((file, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between bg-emerald-50/80 border border-emerald-200 px-2 py-1 rounded text-[10px]"
                            >
                              <span className="text-emerald-900 font-medium truncate max-w-[200px]">
                                {idx + 1}. {file.name}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setReceiptFiles((prev) =>
                                    prev.filter((_, i) => i !== idx),
                                  )
                                }
                                className="text-red-500 hover:text-red-700 font-bold px-1.5 py-0.5 touch-manipulation"
                                title="Remove file"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* الملاحظات */}
                    <div>
                      <label className="block text-[10px] font-bold text-gray-700 mb-0.5">
                        Memo / Notes
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Write extra details for closed status..."
                        value={memo}
                        onChange={(e) => setMemo(e.target.value)}
                        className="w-full p-2 sm:p-1.5 border border-gray-300 rounded-lg sm:rounded text-base sm:text-xs outline-none resize-none focus:border-teal-600"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSavingLead || uploadingCpo || uploadingReceipt}
                  className="w-full font-bold py-3.5 sm:py-2.5 rounded-xl sm:rounded text-xs text-white hover:text-white transition bg-[#00474b] hover:bg-[#00383b] active:scale-[0.99] shadow-sm mt-2 disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation"
                  style={{ color: "#ffffff" }}
                >
                  {uploadingCpo
                    ? "⏳ Uploading CPO..."
                    : uploadingReceipt
                      ? `⏳ Uploading ${receiptFiles.length} Receipt(s)...`
                      : isSavingLead
                        ? editingLeadId
                          ? "⏳ Updating Lead..."
                          : "⏳ Saving Lead..."
                        : editingLeadId
                          ? `Update Lead Record`
                          : `Save Lead as "${actionStatus}"`}
                </button>
              </form>
            </div>

            {/* 2. Your Recorded Leads Card with Tabs */}
            <div className="bg-white p-3.5 sm:p-4 rounded-xl sm:rounded-lg shadow-sm border border-gray-200">
              <h2 className="font-bold text-gray-800 mb-2.5 text-xs sm:text-sm">
                Your Recorded Leads ({leads.length})
              </h2>

              <div className="flex border-b border-gray-200 mb-3 overflow-x-auto gap-3 sm:gap-2 text-xs sm:text-[11px] pb-1 [-webkit-overflow-scrolling:touch]">
                {(
                  [
                    "All",
                    "New",
                    "Request for Qualification",
                    "Qualified",
                    "Negotiation",
                    "Closed",
                  ] as const
                ).map((tab) => {
                  const count =
                    tab === "All"
                      ? leads.length
                      : leads.filter((l) => normalizeStatus(l.status) === tab)
                          .length;

                  return (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setLeadTab(tab)}
                      className={`pb-2 sm:pb-1.5 px-1 font-semibold whitespace-nowrap border-b-2 transition-all flex-shrink-0 touch-manipulation ${
                        leadTab === tab
                          ? "border-[#00474b] text-[#00474b]"
                          : "border-transparent text-gray-500 hover:text-gray-800"
                      }`}
                    >
                      {tab} ({count})
                    </button>
                  );
                })}
              </div>

              {filteredLeads.length === 0 ? (
                <p className="text-gray-400 text-xs py-4 text-center">
                  No leads found in "{leadTab}".
                </p>
              ) : (
                <div className="space-y-2.5 max-h-80 sm:max-h-72 overflow-y-auto pr-1 overscroll-contain [-webkit-overflow-scrolling:touch]">
                  {filteredLeads.map((lead) => {
                    const matchedProj =
                      projects.find((p) => p.id === lead.project_id) ||
                      selectedProject;
                    const normalizedLeadStatus = normalizeStatus(lead.status);
                    const rawDigits = (lead.phone || "").replace(/[^0-9]/g, "");

                    return (
                      <div
                        key={lead.id}
                        className={`p-3 border rounded-xl sm:rounded-md flex flex-col gap-1.5 text-xs transition ${
                          editingLeadId === lead.id
                            ? "bg-amber-50 border-amber-400"
                            : "bg-white border-gray-200"
                        }`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-gray-900 truncate">
                              {lead.name}
                            </p>

                            <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                              <span className="text-gray-600 text-[11px]">
                                {lead.phone}
                              </span>
                              {rawDigits && (
                                <div className="flex items-center gap-1.5">
                                  <a
                                    href={`tel:+${rawDigits}`}
                                    className="text-xs p-1 bg-gray-100 rounded text-gray-600 hover:text-black touch-manipulation"
                                    title="Call Phone"
                                  >
                                    📞
                                  </a>
                                  <a
                                    href={`https://wa.me/${rawDigits}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-xs p-1 bg-emerald-50 rounded text-emerald-600 hover:text-emerald-800 touch-manipulation"
                                    title="WhatsApp"
                                  >
                                    💬
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>

                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded whitespace-nowrap flex-shrink-0 ${
                              normalizedLeadStatus === "New"
                                ? "bg-blue-50 text-blue-800 border border-blue-200"
                                : normalizedLeadStatus ===
                                    "Request for Qualification"
                                  ? "bg-gray-100 text-gray-800 border border-gray-300"
                                  : normalizedLeadStatus === "Qualified"
                                    ? "bg-amber-100 text-amber-900 border border-amber-300"
                                    : normalizedLeadStatus === "Negotiation"
                                      ? "bg-purple-100 text-purple-900 border border-purple-200"
                                      : "bg-emerald-100 text-emerald-900 border border-emerald-300"
                            }`}
                          >
                            {normalizedLeadStatus}
                          </span>
                        </div>

                        {matchedProj && (
                          <p className="text-[10px] text-gray-500">
                            Project:{" "}
                            <span className="font-medium text-gray-700">
                              {matchedProj.name}
                            </span>
                          </p>
                        )}

                        {lead.source && (
                          <p className="text-[10px] text-gray-500">
                            Source:{" "}
                            <span className="font-medium text-gray-700">
                              {lead.source}
                            </span>
                          </p>
                        )}

                        {lead.apartment_id && (
                          <p className="text-[10px] text-amber-800 font-semibold break-words">
                            Units: {lead.apartment_id}
                          </p>
                        )}

                        {/* إظهار علامات الزيارات والتواريخ في البطاقة */}
                        {(lead.site_visit || lead.office_visit) && (
                          <div className="flex gap-1.5 mt-0.5 flex-wrap">
                            {lead.site_visit && (
                              <span className="text-[9px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-bold">
                                📍 Site Visit{" "}
                                {lead.site_visit_date
                                  ? `(${lead.site_visit_date})`
                                  : ""}
                              </span>
                            )}
                            {lead.office_visit && (
                              <span className="text-[9px] bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded font-bold">
                                🏢 Office Visit{" "}
                                {lead.office_visit_date
                                  ? `(${lead.office_visit_date})`
                                  : ""}
                              </span>
                            )}
                          </div>
                        )}

                        {lead.cpo && (
                          <div className="mt-1">
                            <a
                              href={lead.cpo}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800 bg-teal-50 hover:bg-teal-100 px-2 py-1 rounded border border-teal-200 transition"
                            >
                              📎 View CPO Image
                            </a>
                          </div>
                        )}

                        {/* 🧾 عرض سجل الإيصالات مع التواريخ وحالة الموافقة/الرفض */}
                        {lead.receipts && lead.receipts.length > 0 && (
                          <div className="mt-2 pt-2 border-t border-gray-100 space-y-1">
                            <p className="text-[10px] font-bold text-gray-700 flex items-center gap-1">
                              <ReceiptIcon className="w-3 h-3 text-emerald-700" />
                              Receipts History ({lead.receipts.length}):
                            </p>
                            <div className="space-y-1 max-h-24 overflow-y-auto">
                              {lead.receipts.map((rc) => (
                                <div
                                  key={rc.id}
                                  className="bg-gray-50 p-1.5 rounded border border-gray-200 flex items-center justify-between gap-2 text-[10px] flex-wrap"
                                >
                                  <div className="flex items-center gap-1.5">
                                    <a
                                      href={rc.receipt_url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="font-bold text-teal-800 underline hover:text-teal-900"
                                    >
                                      View Receipt 📎
                                    </a>
                                    <span className="text-gray-400">
                                      (
                                      {new Date(
                                        rc.upload_date,
                                      ).toLocaleDateString()}
                                      )
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1">
                                    {rc.status === "approved" ? (
                                      <span className="inline-flex items-center gap-0.5 text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded font-bold">
                                        <CheckCircle2 className="w-2.5 h-2.5" />{" "}
                                        Approved
                                      </span>
                                    ) : rc.status === "rejected" ? (
                                      <span className="inline-flex items-center gap-0.5 text-red-700 bg-red-100 px-1.5 py-0.5 rounded font-bold">
                                        <XCircle className="w-2.5 h-2.5" />{" "}
                                        Rejected
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-0.5 text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded font-bold">
                                        <Clock className="w-2.5 h-2.5" />{" "}
                                        Pending Admin
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="mt-1.5 pt-2 border-t border-gray-100 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleDeleteLead(lead.id)}
                            className="bg-red-50 active:bg-red-100 text-red-600 border border-red-200 text-[11px] sm:text-[10px] font-semibold px-3 py-1.5 sm:py-1 rounded-lg sm:rounded transition touch-manipulation"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditLead(lead)}
                            className="bg-amber-100 active:bg-amber-200 text-amber-800 border border-amber-300 text-[11px] sm:text-[10px] font-semibold px-3 py-1.5 sm:py-1 rounded-lg sm:rounded transition touch-manipulation"
                          >
                            Edit Lead / Status
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default MarketerDashboard;
