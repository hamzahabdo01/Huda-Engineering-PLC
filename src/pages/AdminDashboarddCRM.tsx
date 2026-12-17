import React, { useState, useEffect, useMemo, useCallback } from "react";
import { supabase } from "../integrations/supabase/client";

// --- Types & Interfaces ---
export type UnitStatus =
  | "available"
  | "reserved"
  | "unavailable"
  | "office"
  | "business"
  | "shop"
  | string;

export interface PaymentPlan {
  total_price?: number;
  down_payment?: number;
  installment_years?: number;
  monthly_installment?: number;
}

export interface UnitType {
  id: string;
  project_id: string;
  title: string;
  area: number;
}

export interface Floor {
  id: string;
  project_id: string;
  floor_name: string;
}

export interface Project {
  id: string;
  name?: string;
  title?: string;
  subtitle?: string;
}

export interface PaymentRecord {
  id: string;
  payment_name: string;
  date: string;
  amount: number;
  receipt_url?: string | null;
}

export interface MarketerClient {
  id: string;
  marketer_name?: string;
  marketerName?: string;
  marketer_type?: string;
  marketerType?: string;
  client_name?: string;
  name?: string;
  phone: string;
  project_id?: string;
  project_name?: string;
  unit_title?: string;
  apartment_id?: string;
  apartmentId?: string;
  status?: string;
  source?: string;
  lead_source?: string;
  created_at?: string;
  total_payment?: number | string | null;
  down_payment?: number | string | null;
  payment_type?: string | null;
  payments?: PaymentRecord[];
  installment_plan?: string | null;
  memo?: string | null;
  cpo_image?: string | null;
  cpoImage?: string | null;
  cpo_image_url?: string | null;
  cpoImageUrl?: string | null;
  cpo_file_url?: string | null;
  cpo_url?: string | null;
  cpo_file?: string | null;
  receipt_url?: string | null;
  receipt_image?: string | null;
  receipt_file?: string | null;
  receipt_status?: string | null;
  payment_history?: PaymentRecord[] | null;
  unit_key?: string;
  site_visit?: boolean;
  office_visit?: boolean;
  site_visit_date?: string;
  office_visit_date?: string;
  receipts?: {
    id: string;
    lead_id: string;
    receipt_url: string;
    upload_date: string;
    status: string;
  }[];
}

export interface MarketerAccount {
  id: string;
  name: string;
  email: string;
  phone?: string;
  marketer_type?: string;
  role?: string;
  status: "pending" | "approved" | "rejected" | string;
  created_at?: string;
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

function getOrdinalPaymentName(index: number): string {
  const suffixes = ["th", "st", "nd", "rd"];
  const v = index % 100;
  return `${index}${suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]} Payment`;
}

const getInitialNewClientForm = (defaultProjectId = "") => ({
  marketer_name: "",
  client_name: "",
  phone: "",
  project_id: defaultProjectId,
  apartment_id: "",
  status: "Closed",
  payment_type: "Full Payment" as "Full Payment" | "Progressive Payment",
  total_payment: "",
  down_payment: "",
  agreement_start_date: new Date().toISOString().split("T")[0],
  payment_interval_months: "3",
  agreement_years: "2",
  installment_mode: "equal" as "equal" | "custom",
  custom_percentages: ["25", "15", "10", "10", "10", "10", "10", "5", "5"], // أول خانة هي Down Payment
  memo: "",
});

export function AdminDashboardd() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  const formatCommaNumber = (value: string): string => {
    const digitsOnly = value.replace(/[^\d]/g, "");
    if (!digitsOnly) return "";
    return Number(digitsOnly).toLocaleString("en-US");
  };

  const [selectedScheduleSlot, setSelectedScheduleSlot] = useState<{
    paymentName: string;
    dueDate: string;
    amount: number;
    paidRecordId?: string;
  } | null>(null);

  const [floors, setFloors] = useState<Floor[]>([]);
  const [unitTypes, setUnitTypes] = useState<UnitType[]>([]);
  const [matrix, setMatrix] = useState<Record<string, UnitStatus>>({});
  const [marketerClients, setMarketerClients] = useState<MarketerClient[]>([]);
  const [marketerAccounts, setMarketerAccounts] = useState<MarketerAccount[]>(
    [],
  );
  const [marketersFetchError, setMarketersFetchError] = useState<string | null>(
    null,
  );

  const [pricingSubTab, setPricingSubTab] = useState<"full" | "progressive">(
    "full",
  );

  const [customScheduleAmounts, setCustomScheduleAmounts] = useState<
    Record<string, string>
  >({});
  const [editingAmountKey, setEditingAmountKey] = useState<string | null>(null);
  
  const getTargetPaymentNameForForm = () => {
    if (selectedScheduleSlot && !selectedScheduleSlot.paidRecordId) {
      return selectedScheduleSlot.paymentName;
    }
    const regularPaymentsCount = clientPayments.filter(
      (p) => !(p.payment_name || "").toLowerCase().includes("down"),
    ).length;
    return getOrdinalPaymentName(regularPaymentsCount + 1);
  };

  const handleUpdateExistingPaymentAmount = async (
    paymentId: string,
    newAmount: number,
    paymentName?: string,
  ) => {
    if (!selectedClientForPayment || isNaN(newAmount) || newAmount < 0) return;

    const { error } = await supabase
      .from("payments")
      .update({ amount: newAmount })
      .eq("id", paymentId);

    if (error) {
      alert("Error updating payment amount: " + error.message);
      return;
    }

    const isDown = (paymentName || "").toLowerCase().includes("down");

    if (isDown) {
      await supabase
        .from("leads")
        .update({ down_payment: newAmount })
        .eq("id", selectedClientForPayment.id);

      setSelectedClientForPayment((prev) =>
        prev ? { ...prev, down_payment: newAmount } : prev,
      );
    }

    setClientPayments((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, amount: newAmount } : p)),
    );

    setMarketerClients((prev) =>
      prev.map((c) => {
        if (c.id !== selectedClientForPayment.id) return c;
        return {
          ...c,
          ...(isDown ? { down_payment: newAmount } : {}),
          payments: (c.payments || []).map((p) =>
            p.id === paymentId ? { ...p, amount: newAmount } : p,
          ),
        };
      }),
    );
  };

  const [editingPricingClient, setEditingPricingClient] =
    useState<MarketerClient | null>(null);
  const [editPricingForm, setEditPricingForm] = useState({
    marketer_name: "",
    client_name: "",
    phone: "",
    apartment_id: "",
    status: "Closed",
    payment_type: "Full Payment" as "Full Payment" | "Progressive Payment",
    total_payment: "",
    down_payment: "",
    installment_plan: "",
    memo: "",
  });
  const [isUpdatingPricingClient, setIsUpdatingPricingClient] = useState(false);

  const openEditPricingModal = (client: MarketerClient) => {
    setEditingPricingClient(client);
    const planLower = (client.installment_plan || "").toLowerCase();
    const isProg =
      (client.payment_type || "").toLowerCase().includes("progressive") ||
      planLower.includes("start:");

    setEditPricingForm({
      marketer_name: client.marketer_name || client.marketerName || "",
      client_name: client.name || client.client_name || "",
      phone: client.phone || "",
      apartment_id: client.apartment_id || client.apartmentId || "",
      status: client.status || "Closed",
      payment_type: isProg ? "Progressive Payment" : "Full Payment",
      total_payment: client.total_payment
        ? formatCommaNumber(String(client.total_payment))
        : "",
      down_payment: client.down_payment
        ? formatCommaNumber(String(client.down_payment))
        : "",
      installment_plan: client.installment_plan || (isProg ? "" : "Full Cash"),
      memo: client.memo || "",
    });
  };

  const handleUpdatePricingClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPricingClient) return;

    setIsUpdatingPricingClient(true);
    try {
      const totalNum = editPricingForm.total_payment
        ? Number(editPricingForm.total_payment.replace(/,/g, ""))
        : null;
      const downNum = editPricingForm.down_payment
        ? Number(editPricingForm.down_payment.replace(/,/g, ""))
        : null;

      const finalPlan =
        editPricingForm.payment_type === "Full Payment"
          ? "Full Cash"
          : editPricingForm.installment_plan.trim() || null;

      const updates = {
        marketer_name: editPricingForm.marketer_name,
        name: editPricingForm.client_name.trim(),
        phone: editPricingForm.phone.trim() || "-",
        apartment_id: editPricingForm.apartment_id.trim() || "-",
        status: editPricingForm.status,
        payment_type: editPricingForm.payment_type,
        total_payment: totalNum,
        down_payment: downNum,
        installment_plan: finalPlan,
        memo: editPricingForm.memo.trim() || null,
      };

      const { error } = await supabase
        .from("leads")
        .update(updates)
        .eq("id", editingPricingClient.id);

      if (error) {
        alert("Error updating client: " + error.message);
        return;
      }

      setMarketerClients((prev) =>
        prev.map((c) =>
          c.id === editingPricingClient.id ? { ...c, ...updates } : c,
        ),
      );

      if (selectedClientForPayment?.id === editingPricingClient.id) {
        setSelectedClientForPayment((prev) =>
          prev ? { ...prev, ...updates } : prev,
        );
      }

      setEditingPricingClient(null);
      alert("✅ Client details updated successfully!");
    } finally {
      setIsUpdatingPricingClient(false);
    }
  };

  const [isAddPricingClientOpen, setIsAddPricingClientOpen] = useState(false);
  const [isSavingNewClient, setIsSavingNewClient] = useState(false);
  const [newClientForm, setNewClientForm] = useState(() =>
    getInitialNewClientForm(""),
  );
  const [newClientReceiptFile, setNewClientReceiptFile] = useState<File | null>(
    null,
  );

  const [modalProjectFloors, setModalProjectFloors] = useState<Floor[]>([]);
  const [modalProjectUnitTypes, setModalProjectUnitTypes] = useState<
    UnitType[]
  >([]);
  const [selectedFloorName, setSelectedFloorName] = useState<string>("");
  const [selectedUnitTypeId, setSelectedUnitTypeId] = useState<string>("");

  // Filter states for Pricing
  const [pricingSearch, setPricingSearch] = useState<string>("");
  const [pricingMarketerFilter, setPricingMarketerFilter] =
    useState<string>("all");
  const [pricingStatusFilter, setPricingStatusFilter] = useState<string>("all");

  const [selectedClientForPayment, setSelectedClientForPayment] =
    useState<MarketerClient | null>(null);
  const [clientPayments, setClientPayments] = useState<PaymentRecord[]>([]);

  const [newPaymentDate, setNewPaymentDate] = useState<string>("");
  const [newPaymentAmount, setNewPaymentAmount] = useState<string>("");
  const [newPaymentFiles, setNewPaymentFiles] = useState<FileList | null>(null);
  const [selectedExistingReceiptUrl, setSelectedExistingReceiptUrl] =
    useState<string>("");
  const [isSavingPayment, setIsSavingPayment] = useState<boolean>(false);

  const [selectedMarketerFilter, setSelectedMarketerFilter] =
    useState<string>("all");
  const [clientSearch, setClientSearch] = useState<string>("");
  const [clientStatusFilter, setClientStatusFilter] = useState<string>("all");
  const [clientSortField, setClientSortField] = useState<
    "created_at" | "name" | "marketer_name" | "total_payment"
  >("created_at");
  const [clientSortOrder, setClientSortOrder] = useState<"asc" | "desc">(
    "desc",
  );

  const [marketerSearch, setMarketerSearch] = useState<string>("");
  const [marketerStatusFilter, setMarketerStatusFilter] =
    useState<string>("all");
  const [marketerSortField, setMarketerSortField] = useState<
    "name" | "email" | "created_at" | "status"
  >("created_at");
  const [marketerSortOrder, setMarketerSortOrder] = useState<"asc" | "desc">(
    "desc",
  );

  const [loading, setLoading] = useState<boolean>(true);

  const [newFloorName, setNewFloorName] = useState("");
  const [typicalFloorCount, setTypicalFloorCount] = useState<number | "">("");

  const [newUnitTitle, setNewUnitTitle] = useState("");
  const [newUnitArea, setNewUnitArea] = useState<number | "">("");

  const [activeCellKey, setActiveCellKey] = useState<string | null>(null);
  const [customCellText, setCustomCellText] = useState<string>("");
  const [activeTab, setActiveTab] = useState<
    "matrix" | "pricing" | "clients" | "marketers"
  >("clients");

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from("projects").select("*");
    if (error) {
      console.error("Error fetching projects:", error);
    } else if (data && data.length > 0) {
      setProjects(data);
      setSelectedProjectId((prev) => prev || data[0].id);
    }
    setLoading(false);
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
      setUnitTypes(data);
    }
  }, []);

  const fetchMatrixData = useCallback(async (projectId: string) => {
    const { data, error } = await supabase
      .from("srm_matrix_cells")
      .select("*")
      .eq("project_id", projectId);

    if (!error && data) {
      const matrixMap: Record<string, UnitStatus> = {};
      data.forEach((item) => {
        const key = `${item.floor_name}__${item.unit_type_id}`;
        matrixMap[key] = item.status as UnitStatus;
      });
      setMatrix(matrixMap);
    }
  }, []);

  const fetchMarketerClients = useCallback(async () => {
    const { data, error } = await supabase
      .from("leads")
      .select("*, projects(name, title)")
      .order("created_at", { ascending: false });

    let leadsList: any[] = [];

    if (!error && data) {
      leadsList = data.map((item: any) => ({
        ...item,
        project_name:
          item.project_name ||
          item.projects?.name ||
          item.projects?.title ||
          null,
      }));
    } else if (error) {
      const { data: rawData } = await supabase
        .from("leads")
        .select("*")
        .order("created_at", { ascending: false });
      if (rawData) leadsList = rawData;
    }

    const leadIds = leadsList.map((l) => l.id);
    const receiptsMap: Record<string, any[]> = {};
    const paymentsMap: Record<string, PaymentRecord[]> = {};

    if (leadIds.length > 0) {
      const [{ data: receiptsData }, { data: paymentsData }] =
        await Promise.all([
          supabase
            .from("receipts")
            .select("*")
            .in("lead_id", leadIds)
            .order("upload_date", { ascending: false }),
          supabase
            .from("payments")
            .select("*")
            .in("lead_id", leadIds)
            .order("created_at", { ascending: true }),
        ]);

      if (receiptsData) {
        receiptsData.forEach((rc: any) => {
          if (!receiptsMap[rc.lead_id]) {
            receiptsMap[rc.lead_id] = [];
          }
          receiptsMap[rc.lead_id].push(rc);
        });
      }

      if (paymentsData) {
        paymentsData.forEach((pay: any) => {
          if (!paymentsMap[pay.lead_id]) {
            paymentsMap[pay.lead_id] = [];
          }
          paymentsMap[pay.lead_id].push(pay);
        });
      }
    }

    const clientsWithReceipts = leadsList.map((client) => ({
      ...client,
      receipts: receiptsMap[client.id] || [],
      payments: paymentsMap[client.id] || [],
    }));

    setMarketerClients(clientsWithReceipts);
  }, []);

  const fetchMarketerAccounts = useCallback(async () => {
    setMarketersFetchError(null);
    const { data, error } = await supabase
      .from("marketers")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error fetching marketer accounts:", error);
      setMarketersFetchError(error.message);
    } else if (data) {
      setMarketerAccounts(data);
    }
  }, []);

  useEffect(() => {
    fetchProjects();
    fetchMarketerClients();
    fetchMarketerAccounts();

    const leadsChannel = supabase
      .channel("realtime-leads-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leads" },
        () => {
          fetchMarketerClients();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(leadsChannel);
    };
  }, [fetchProjects, fetchMarketerClients, fetchMarketerAccounts]);

  useEffect(() => {
    if (!selectedProjectId) return;

    const fetchProjectDetails = async (projectId: string) => {
      setLoading(true);
      await Promise.all([
        fetchFloors(projectId),
        fetchUnitTypes(projectId),
        fetchMatrixData(projectId),
      ]);
      setLoading(false);
    };

    fetchProjectDetails(selectedProjectId);

    const channel = supabase
      .channel("schema-db-changes")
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
      supabase.removeChannel(channel);
    };
  }, [selectedProjectId, fetchFloors, fetchUnitTypes, fetchMatrixData]);

  useEffect(() => {
    if (!isAddPricingClientOpen) return;
    const targetProjectId = newClientForm.project_id || selectedProjectId;
    if (!targetProjectId) return;

    const loadUnitsForModal = async () => {
      const [{ data: fData }, { data: uData }] = await Promise.all([
        supabase
          .from("srm_floors")
          .select("*")
          .eq("project_id", targetProjectId)
          .order("created_at", { ascending: true }),
        supabase
          .from("srm_unit_types")
          .select("*")
          .eq("project_id", targetProjectId)
          .order("created_at", { ascending: true }),
      ]);

      setModalProjectFloors(fData || []);
      setModalProjectUnitTypes(uData || []);
      setSelectedFloorName("");
      setSelectedUnitTypeId("");
    };

    loadUnitsForModal();
  }, [isAddPricingClientOpen, newClientForm.project_id, selectedProjectId]);

  useEffect(() => {
    if (selectedClientForPayment) {
      const fetchPayments = async () => {
        const { data, error } = await supabase
          .from("payments")
          .select("*")
          .eq("lead_id", selectedClientForPayment.id)
          .order("created_at", { ascending: true });

        if (!error && data) {
          setClientPayments(data);
        } else {
          setClientPayments(selectedClientForPayment.payment_history || []);
        }
      };

      fetchPayments();

      setNewPaymentDate(new Date().toISOString().split("T")[0]);
      setNewPaymentAmount("");
      setNewPaymentFiles(null);
      setSelectedExistingReceiptUrl("");
    }
  }, [selectedClientForPayment]);

  const handleCreatePricingClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientForm.marketer_name || !newClientForm.client_name) {
      alert("Please select a marketer and enter client name.");
      return;
    }

    setIsSavingNewClient(true);
    try {
      let uploadedReceiptUrl: string | null = null;
      const targetProjectId = newClientForm.project_id || selectedProjectId;

      const chosenFloor = modalProjectFloors.find(
        (f) => f.floor_name === selectedFloorName,
      );
      const chosenUnitType = modalProjectUnitTypes.find(
        (ut) => ut.id === selectedUnitTypeId,
      );

      const formattedApartmentLabel =
        chosenFloor && chosenUnitType
          ? `${chosenFloor.floor_name} [${chosenUnitType.title} (${chosenUnitType.area}m²)]`
          : newClientForm.apartment_id.trim() || "-";

      const unitKey =
        chosenFloor && chosenUnitType
          ? `${chosenFloor.floor_name}___${chosenUnitType.id}`
          : undefined;

      const intervalNum = Math.max(
        1,
        Number(newClientForm.payment_interval_months) || 1,
      );
      const yearsNum = Math.max(1, Number(newClientForm.agreement_years) || 2);

      const isCustomMode =
        newClientForm.payment_type === "Progressive Payment" &&
        newClientForm.installment_mode === "custom";

      const validPercentages = newClientForm.custom_percentages
        .map((p) => Number(p) || 0)
        .filter((p) => p > 0);

      const totalPctSum = validPercentages.reduce((acc, v) => acc + v, 0);

      if (isCustomMode && Math.abs(totalPctSum - 100) > 0.01) {
        alert(
          `⚠️ Total percentages must equal 100% (Current total: ${totalPctSum}%).`,
        );
        setIsSavingNewClient(false);
        return;
      }

      const installmentCount = isCustomMode
        ? Math.max(0, validPercentages.length - 1) // الخانة الأولى هي Down Payment وباقي الخانات هي الأقساط
        : Math.floor((yearsNum * 12) / intervalNum);

      const intervalLabel =
        intervalNum === 1 ? "Every 1 Month" : `Every ${intervalNum} Months`;

      const percentagesSuffix = isCustomMode
        ? ` | Percentages: ${validPercentages.join(",")}`
        : "";

      const formattedInstallmentPlan =
        newClientForm.payment_type === "Full Payment"
          ? "Full Cash"
          : `Start: ${newClientForm.agreement_start_date} | ${intervalLabel} (${yearsNum} Years Agreement, ${installmentCount} Installments)${percentagesSuffix}`;

      // 1. Upload receipt file if selected
      if (newClientReceiptFile) {
        const fileExt = newClientReceiptFile.name.split(".").pop() || "jpg";
        const filePath = `receipts/${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;

        const { data: uploadData, error: uploadError } = await supabase.storage
          .from(RECEIPT_STORAGE_BUCKET)
          .upload(filePath, newClientReceiptFile);

        if (!uploadError && uploadData) {
          const { data: pubData } = supabase.storage
            .from(RECEIPT_STORAGE_BUCKET)
            .getPublicUrl(filePath);
          uploadedReceiptUrl = pubData.publicUrl;
        }
      }

      const selectedProj = projects.find((p) => p.id === targetProjectId);

      const totalNum = newClientForm.total_payment
        ? Number(newClientForm.total_payment.replace(/,/g, ""))
        : null;

      const computedDownFromPct =
        isCustomMode && totalNum && validPercentages.length > 0
          ? Math.round((totalNum * validPercentages[0]) / 100)
          : null;

      const downNum = newClientForm.down_payment
        ? Number(newClientForm.down_payment.replace(/,/g, ""))
        : computedDownFromPct;

      // 2. Insert lead into `leads` (omitting `marketer_type` as it does not exist in `leads`)
      const { data: insertedLead, error: leadError } = await supabase
        .from("leads")
        .insert([
          {
            marketer_name: newClientForm.marketer_name,
            name: newClientForm.client_name.trim(),
            phone: newClientForm.phone.trim() || "-",
            project_id: selectedProj?.id || null,
            apartment_id: formattedApartmentLabel,
            unit_key: unitKey,
            status: newClientForm.status,
            source: "Admin Entry",
            payment_type: newClientForm.payment_type,
            total_payment: totalNum,
            down_payment: downNum,
            installment_plan: formattedInstallmentPlan,
            memo: newClientForm.memo.trim() || null,
            receipt_url: uploadedReceiptUrl,
            receipt_status: uploadedReceiptUrl ? "approved" : null,
          },
        ])
        .select()
        .single();

      if (leadError) {
        alert("Error saving client: " + leadError.message);
        return;
      }

      // 3. Link receipt in `receipts` table if present
      if (insertedLead && uploadedReceiptUrl) {
        await supabase.from("receipts").insert([
          {
            lead_id: insertedLead.id,
            receipt_url: uploadedReceiptUrl,
            upload_date: new Date().toISOString(),
            status: "approved",
          },
        ]);
      }

      // 4. Record initial down payment in `payments` if present
      if (insertedLead && downNum && downNum > 0) {
        await supabase.from("payments").insert([
          {
            lead_id: insertedLead.id,
            payment_name: "Down Payment",
            date: new Date().toISOString().split("T")[0],
            amount: downNum,
            receipt_url: uploadedReceiptUrl,
          },
        ]);
      }

      // 5. Upsert `srm_matrix_cells` when a unit from the project matrix is selected
      if (chosenFloor && chosenUnitType && targetProjectId) {
        const baseMatrixStatus =
          newClientForm.status.toLowerCase() === "closed"
            ? "unavailable"
            : "reserved";

        const { data: existingCell } = await supabase
          .from("srm_matrix_cells")
          .select("status")
          .eq("project_id", targetProjectId)
          .eq("floor_name", chosenFloor.floor_name)
          .eq("unit_type_id", chosenUnitType.id)
          .maybeSingle();

        const wasFullFinish = isFullFinishStatus(existingCell?.status);
        const finalMatrixStatus = buildMatrixStatus(
          baseMatrixStatus,
          wasFullFinish,
        );

        await supabase.from("srm_matrix_cells").upsert(
          {
            project_id: targetProjectId,
            floor_name: chosenFloor.floor_name,
            unit_type_id: chosenUnitType.id,
            status: finalMatrixStatus,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "project_id,floor_name,unit_type_id" },
        );

        if (targetProjectId === selectedProjectId) {
          await fetchMatrixData(selectedProjectId);
        }
      }

      await fetchMarketerClients();
      setIsAddPricingClientOpen(false);
      setNewClientForm(getInitialNewClientForm(selectedProjectId));
      setSelectedFloorName("");
      setSelectedUnitTypeId("");
      setNewClientReceiptFile(null);
      alert("✅ Client and payment details added successfully!");
    } finally {
      setIsSavingNewClient(false);
    }
  };

  // --- Delete Handlers for Floors & Unit Types ---
  const handleDeleteFloor = async (floorId: string, floorName: string) => {
    const confirmDelete = window.confirm(
      `⚠️ Are you sure you want to delete the floor "${floorName}"? This will remove all associated cell data.`,
    );
    if (!confirmDelete) return;

    const { error } = await supabase
      .from("srm_floors")
      .delete()
      .eq("id", floorId);
    if (error) {
      alert("Error deleting floor: " + error.message);
    } else {
      setFloors((prev) => prev.filter((f) => f.id !== floorId));
      fetchMatrixData(selectedProjectId);
    }
  };

  const handleDeleteUnitType = async (unitId: string, unitTitle: string) => {
    const confirmDelete = window.confirm(
      `⚠️ Are you sure you want to delete the unit type "${unitTitle}"? This will remove all associated cell data.`,
    );
    if (!confirmDelete) return;

    const { error } = await supabase
      .from("srm_unit_types")
      .delete()
      .eq("id", unitId);
    if (error) {
      alert("Error deleting unit type: " + error.message);
    } else {
      setUnitTypes((prev) => prev.filter((ut) => ut.id !== unitId));
      fetchMatrixData(selectedProjectId);
    }
  };

  const handleUpdateClientStatus = async (
    clientId: string,
    newStatus: string,
  ) => {
    const client = marketerClients.find((c) => c.id === clientId);

    const { error } = await supabase
      .from("leads")
      .update({ status: newStatus })
      .eq("id", clientId);

    if (error) {
      alert(`Error updating status: ${error.message}`);
    } else {
      if (
        (newStatus === "Qualified" || newStatus === "Rejected") &&
        client?.unit_key &&
        client?.project_id
      ) {
        const targetMatrixStatus =
          newStatus === "Qualified" ? "reserved" : "available";
        const keys = client.unit_key.split(" | ");

        for (const k of keys) {
          const parts = k.split("___");
          if (parts.length === 2) {
            const floorName = parts[0];
            const unitTypeId = parts[1];

            const { data: existingCell } = await supabase
              .from("srm_matrix_cells")
              .select("status")
              .eq("project_id", client.project_id)
              .eq("floor_name", floorName)
              .eq("unit_type_id", unitTypeId)
              .maybeSingle();

            const wasFullFinish = isFullFinishStatus(existingCell?.status);
            const finalMatrixStatus = buildMatrixStatus(
              targetMatrixStatus,
              wasFullFinish,
            );

            await supabase.from("srm_matrix_cells").upsert(
              {
                project_id: client.project_id,
                floor_name: floorName,
                unit_type_id: unitTypeId,
                status: finalMatrixStatus,
                updated_at: new Date().toISOString(),
              },
              { onConflict: "project_id,floor_name,unit_type_id" },
            );
          }
        }

        if (client.project_id === selectedProjectId) {
          fetchMatrixData(selectedProjectId);
        }
      }

      setMarketerClients((prev) =>
        prev.map((c) => (c.id === clientId ? { ...c, status: newStatus } : c)),
      );
      alert(`✅ Client status updated to ${newStatus}`);
    }
  };

  const handleDeleteClient = async (clientId: string, clientName: string) => {
    const confirmDelete = window.confirm(
      `⚠️ Are you sure you want to delete the client "${clientName}"?`,
    );
    if (!confirmDelete) return;

    const { error } = await supabase.from("leads").delete().eq("id", clientId);

    if (error) {
      console.error("Error deleting client:", error);
      alert("Error deleting client: " + error.message);
      return;
    }

    setMarketerClients((prev) => prev.filter((c) => c.id !== clientId));
    if (selectedClientForPayment?.id === clientId) {
      setSelectedClientForPayment(null);
    }
  };

  const handleDeletePricingRecord = async (
    clientId: string,
    clientName: string,
  ) => {
    const confirmDelete = window.confirm(
      `⚠️ Are you sure you want to delete the payment/pricing record for "${clientName}"?`,
    );
    if (!confirmDelete) return;

    // 1. حذف الدفعات والإيصالات المرتبطة بالعميل أولاً لتجنب قيود Foreign Key
    await supabase.from("payments").delete().eq("lead_id", clientId);
    await supabase.from("receipts").delete().eq("lead_id", clientId);

    // 2. حذف العميل مع .select() للتأكد من أن الصف انحذف فعلياً
    const { data, error } = await supabase
      .from("leads")
      .delete()
      .eq("id", clientId)
      .select();

    if (error) {
      console.error("Error deleting pricing record:", error);
      alert("Error deleting record: " + error.message);
      return;
    }

    if (!data || data.length === 0) {
      alert(
        "⚠️ Could not delete from database! Please check DELETE RLS policy on the 'leads' table in Supabase.",
      );
      return;
    }

    setMarketerClients((prev) => prev.filter((c) => c.id !== clientId));
    if (selectedClientForPayment?.id === clientId) {
      setSelectedClientForPayment(null);
    }
  };

  const formatStorageUrl = (filePath: string): string => {
    const cleanFile = filePath.trim();
    if (
      cleanFile.startsWith("http://") ||
      cleanFile.startsWith("https://") ||
      cleanFile.startsWith("data:")
    ) {
      return cleanFile;
    }
    const { data } = supabase.storage.from("cpo-files").getPublicUrl(cleanFile);
    return data?.publicUrl || cleanFile;
  };

  const getAllReceiptFiles = (
    client: MarketerClient & Record<string, any>,
  ): { label: string; url: string }[] => {
    const receipts: { label: string; url: string }[] = [];

    if (Array.isArray(client.receipts) && client.receipts.length > 0) {
      client.receipts.forEach((rc: any, idx: number) => {
        if (
          rc?.receipt_url &&
          typeof rc.receipt_url === "string" &&
          rc.receipt_url.trim() !== ""
        ) {
          const url = formatStorageUrl(rc.receipt_url);
          if (!receipts.some((r) => r.url === url)) {
            const dateStr = rc.upload_date
              ? ` (${new Date(rc.upload_date).toLocaleDateString("en-US")})`
              : "";
            receipts.push({
              label: `Receipt #${idx + 1}${dateStr}`,
              url: url,
            });
          }
        }
      });
    }

    const directFile =
      client.receipt_file ||
      client.receipt_url ||
      client.receipt_image ||
      client.receipt ||
      client.receipt_path ||
      client.receipt_doc ||
      client.payment_receipt ||
      client.receipt_file_url ||
      client.receipt_image_url ||
      client.receiptUrl;

    if (
      directFile &&
      typeof directFile === "string" &&
      directFile.trim() !== ""
    ) {
      const url = formatStorageUrl(directFile);
      if (!receipts.some((r) => r.url === url)) {
        receipts.push({
          label: `Receipt File #${receipts.length + 1}`,
          url: url,
        });
      }
    }

    if (Array.isArray(client.payment_history)) {
      client.payment_history.forEach((pay, idx) => {
        if (
          pay?.receipt_url &&
          typeof pay.receipt_url === "string" &&
          pay.receipt_url.trim() !== ""
        ) {
          const url = formatStorageUrl(pay.receipt_url);
          if (!receipts.some((r) => r.url === url)) {
            receipts.push({
              label: pay.payment_name || `Receipt #${idx + 1}`,
              url: url,
            });
          }
        }
      });
    }

    return receipts;
  };

  const getCpoUrl = (
    client: MarketerClient & Record<string, any>,
  ): string | null => {
    const file =
      client.cpo_image ||
      client.cpoImage ||
      client.cpo_image_url ||
      client.cpoImageUrl ||
      client.cpo_file_url ||
      client.cpo_url ||
      client.cpo_file ||
      client.cpo_path ||
      client.cpo ||
      client.cpo_document;

    if (!file || typeof file !== "string" || file.trim() === "") {
      return null;
    }

    return formatStorageUrl(file);
  };

  const handleUpdateMarketerStatus = async (
    marketerId: string,
    newStatus: "approved" | "rejected",
  ) => {
    const { error } = await supabase
      .from("marketers")
      .update({ status: newStatus })
      .eq("id", marketerId);

    if (error) {
      alert(`Error updating marketer status: ${error.message}`);
    } else {
      setMarketerAccounts((prev) =>
        prev.map((m) =>
          m.id === marketerId ? { ...m, status: newStatus } : m,
        ),
      );
      alert(`✅ Marketer status updated to ${newStatus}`);
    }
  };

  const handleUpdateReceiptStatus = async (
    clientId: string,
    newReceiptStatus: "approved" | "rejected" | "pending",
  ) => {
    const { error } = await supabase
      .from("leads")
      .update({ receipt_status: newReceiptStatus })
      .eq("id", clientId);

    await supabase
      .from("receipts")
      .update({ status: newReceiptStatus })
      .eq("lead_id", clientId);

    if (error) {
      alert(`Error updating receipt status: ${error.message}`);
    } else {
      setMarketerClients((prev) =>
        prev.map((c) =>
          c.id === clientId
            ? {
                ...c,
                receipt_status: newReceiptStatus,
                receipts: c.receipts?.map((r) => ({
                  ...r,
                  status: newReceiptStatus,
                })),
              }
            : c,
        ),
      );
      alert(`✅ Receipt status updated to ${newReceiptStatus}`);
    }
  };

  const handleAddPaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClientForPayment || !newPaymentDate || !newPaymentAmount) {
      alert("Please fill in both Date and Amount.");
      return;
    }

    const parsedAmount = Number(
      String(newPaymentAmount).replace(/[^\d.]/g, ""),
    );
    if (isNaN(parsedAmount) || parsedAmount < 0) {
      alert("Please enter a valid amount.");
      return;
    }

    setIsSavingPayment(true);
    try {
      let uploadedUrls: string[] = [];
      if (newPaymentFiles && newPaymentFiles.length > 0) {
        uploadedUrls = await uploadMultipleReceipts(
          newPaymentFiles,
          selectedClientForPayment.id,
        );
      }
      if (selectedExistingReceiptUrl) {
        uploadedUrls.push(selectedExistingReceiptUrl);
      }

      // الحالة أ: الصف المحدد مدفوع مسبقاً -> تحديث السجل وإضافة الإيصالات الجديدة إليه
      if (selectedScheduleSlot?.paidRecordId) {
        const existingPay = clientPayments.find(
          (p) => p.id === selectedScheduleSlot.paidRecordId,
        );
        const prevUrls = parseReceiptUrls(existingPay?.receipt_url);
        const mergedReceipts = serializeReceiptUrls([
          ...prevUrls,
          ...uploadedUrls,
        ]);

        const { data: updatedPay, error: updateErr } = await supabase
          .from("payments")
          .update({
            date: newPaymentDate,
            amount: parsedAmount,
            receipt_url: mergedReceipts,
          })
          .eq("id", selectedScheduleSlot.paidRecordId)
          .select()
          .single();

        if (updateErr) {
          alert("Error updating payment: " + updateErr.message);
          return;
        }

        // تحديث down_payment في جدول leads إذا كانت الدفعة هي Down Payment
        const isDown = (selectedScheduleSlot.paymentName || "")
          .toLowerCase()
          .includes("down");
        if (isDown) {
          await supabase
            .from("leads")
            .update({ down_payment: parsedAmount })
            .eq("id", selectedClientForPayment.id);

          setSelectedClientForPayment((prev) =>
            prev ? { ...prev, down_payment: parsedAmount } : prev,
          );
        }

        if (updatedPay) {
          setClientPayments((prev) =>
            prev.map((p) => (p.id === updatedPay.id ? updatedPay : p)),
          );
          setMarketerClients((prev) =>
            prev.map((c) =>
              c.id === selectedClientForPayment.id
                ? {
                    ...c,
                    ...(isDown ? { down_payment: parsedAmount } : {}),
                    payments: (c.payments || []).map((p) =>
                      p.id === updatedPay.id ? updatedPay : p,
                    ),
                  }
                : c,
            ),
          );
        }
      } else {
        // الحالة ب: صف غير مدفوع (Due) أو إدخال جديد -> إنشاء سجل جديد بالاسم المستهدف
        const paymentName = getTargetPaymentNameForForm();
        const serializedReceipts = serializeReceiptUrls(uploadedUrls);

        const { data: newPayment, error: dbError } = await supabase
          .from("payments")
          .insert([
            {
              lead_id: selectedClientForPayment.id,
              payment_name: paymentName,
              date: newPaymentDate,
              amount: parsedAmount,
              receipt_url: serializedReceipts,
            },
          ])
          .select()
          .single();

        if (dbError) {
          alert("Error saving payment: " + dbError.message);
          return;
        }

        const isDown = paymentName.toLowerCase().includes("down");
        if (isDown) {
          await supabase
            .from("leads")
            .update({ down_payment: parsedAmount })
            .eq("id", selectedClientForPayment.id);

          setSelectedClientForPayment((prev) =>
            prev ? { ...prev, down_payment: parsedAmount } : prev,
          );
        }

        if (newPayment) {
          setClientPayments((prev) => [...prev, newPayment]);
          setMarketerClients((prev) =>
            prev.map((c) =>
              c.id === selectedClientForPayment.id
                ? {
                    ...c,
                    ...(isDown ? { down_payment: parsedAmount } : {}),
                    payments: [...(c.payments || []), newPayment],
                  }
                : c,
            ),
          );
        }
      }

      // إعادة تعيين الحقول وتحديد الصف بعد الحفظ
      setNewPaymentAmount("");
      setNewPaymentFiles(null);
      setSelectedExistingReceiptUrl("");
      setSelectedScheduleSlot(null);
    } finally {
      setIsSavingPayment(false);
    }
  };

  const handleDeletePayment = async (
    paymentId: string,
    paymentName: string,
  ) => {
    if (!selectedClientForPayment) return;

    const confirmDelete = window.confirm(
      `⚠️ Are you sure you want to delete "${paymentName}"?`,
    );
    if (!confirmDelete) return;

    const { error } = await supabase
      .from("payments")
      .delete()
      .eq("id", paymentId);

    if (error) {
      console.error("Error deleting payment:", error);
      alert("Error deleting payment: " + error.message);
      return;
    }

    setClientPayments((prev) => prev.filter((p) => p.id !== paymentId));
    setMarketerClients((prev) =>
      prev.map((c) =>
        c.id === selectedClientForPayment.id
          ? {
              ...c,
              payments: (c.payments || []).filter((p) => p.id !== paymentId),
            }
          : c,
      ),
    );
  };

  const RECEIPT_STORAGE_BUCKET = "cpo-files";

  const extractStorageBucketAndPath = (
    urlOrPath: string,
  ): { bucket: string; path: string } | null => {
    const clean = urlOrPath.trim();
    if (!clean) return null;

    // استخراج اسم الـ bucket والمسار الفعلي من رابط Supabase العام
    const match = clean.match(
      /\/storage\/v1\/object\/public\/([^/]+)\/(.+?)(?:\?.*)?$/,
    );
    if (match) {
      return { bucket: match[1], path: decodeURIComponent(match[2]) };
    }

    // إذا كان مساراً نسبياً فقط، نعتبره داخل cpo-files
    if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
      const normalizedPath = clean.replace(/^\/+/, "");
      const finalPath = normalizedPath.startsWith("receipts/")
        ? normalizedPath
        : `receipts/${normalizedPath}`;
      return { bucket: RECEIPT_STORAGE_BUCKET, path: finalPath };
    }

    return null;
  };

  const handleRemoveReceiptFromPayment = async (
    paymentId: string,
    receiptUrlToRemove: string,
  ) => {
    if (!selectedClientForPayment) return;

    const confirmRemove = window.confirm(
      "⚠️ Are you sure you want to remove this receipt from the payment?",
    );
    if (!confirmRemove) return;

    const targetPayment = clientPayments.find((p) => p.id === paymentId);
    if (!targetPayment) return;

    const currentUrls = parseReceiptUrls(targetPayment.receipt_url);
    const updatedUrls = currentUrls.filter((u) => u !== receiptUrlToRemove);
    const serializedUpdated = serializeReceiptUrls(updatedUrls);

    // تحديث سجل الدفعة في جدول payments
    const { error: updateError } = await supabase
      .from("payments")
      .update({ receipt_url: serializedUpdated })
      .eq("id", paymentId);

    if (updateError) {
      alert("Error removing receipt: " + updateError.message);
      return;
    }

    // حذف السجل من جدول receipts إذا كان مرتبطاً بنفس العميل والرابط
    await supabase
      .from("receipts")
      .delete()
      .eq("lead_id", selectedClientForPayment.id)
      .eq("receipt_url", receiptUrlToRemove);

    // محاولة حذف الملف من Storage إذا لم يعد مستخدماً في أي دفعة أخرى
    const isUsedElsewhere = clientPayments.some(
      (p) =>
        p.id !== paymentId &&
        parseReceiptUrls(p.receipt_url).includes(receiptUrlToRemove),
    );
    if (!isUsedElsewhere) {
      const parsedStorage = extractStorageBucketAndPath(receiptUrlToRemove);
      if (parsedStorage) {
        await supabase.storage
          .from(parsedStorage.bucket)
          .remove([parsedStorage.path]);
      }
    }

    // تحديث الحالة في الواجهة فوراً
    setClientPayments((prev) =>
      prev.map((p) =>
        p.id === paymentId ? { ...p, receipt_url: serializedUpdated } : p,
      ),
    );

    setMarketerClients((prev) =>
      prev.map((c) => {
        if (c.id !== selectedClientForPayment.id) return c;
        const filteredReceipts = (c.receipts || []).filter(
          (rc) => rc.receipt_url !== receiptUrlToRemove,
        );
        return {
          ...c,
          receipt_url:
            c.receipt_url === receiptUrlToRemove ? null : c.receipt_url,
          receipts: filteredReceipts,
          payments: (c.payments || []).map((p) =>
            p.id === paymentId ? { ...p, receipt_url: serializedUpdated } : p,
          ),
        };
      }),
    );

    setSelectedClientForPayment((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        receipt_url:
          prev.receipt_url === receiptUrlToRemove ? null : prev.receipt_url,
        receipts: (prev.receipts || []).filter(
          (rc) => rc.receipt_url !== receiptUrlToRemove,
        ),
      };
    });

    if (selectedExistingReceiptUrl === receiptUrlToRemove) {
      setSelectedExistingReceiptUrl("");
    }
  };

  

  // تحليل جميع روابط الإيصالات المخزنة في حقل receipt_url (سواء رابط واحد أو عدة روابط)
  const parseReceiptUrls = (raw?: string | null): string[] => {
    if (!raw || typeof raw !== "string") return [];
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
      } catch {
        return [trimmed];
      }
    }
    return trimmed
      .split("||")
      .map((u) => u.trim())
      .filter(Boolean);
  };

  const serializeReceiptUrls = (urls: string[]): string | null => {
    const unique = Array.from(new Set(urls.filter(Boolean)));
    if (unique.length === 0) return null;
    if (unique.length === 1) return unique[0];
    return JSON.stringify(unique);
  };

  // رفع ملفات متعددة إلى Supabase Storage وإرجاع روابطها
  const uploadMultipleReceipts = async (
    files: FileList | File[],
    leadId?: string,
  ): Promise<string[]> => {
    const uploadedUrls: string[] = [];
    for (const file of Array.from(files)) {
      const fileExt = file.name.split(".").pop() || "jpg";
      const filePath = `receipts/${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;

      const { data, error } = await supabase.storage
        .from(RECEIPT_STORAGE_BUCKET)
        .upload(filePath, file);

      if (error || !data) {
        alert(
          `Error uploading ${file.name}: ${error?.message || "Upload failed"}`,
        );
        continue;
      }

      const { data: pubData } = supabase.storage
        .from(RECEIPT_STORAGE_BUCKET)
        .getPublicUrl(filePath);

      if (pubData?.publicUrl) {
        uploadedUrls.push(pubData.publicUrl);

        if (leadId) {
          const { data: insertedRc } = await supabase
            .from("receipts")
            .insert([
              {
                lead_id: leadId,
                receipt_url: pubData.publicUrl,
                upload_date: new Date().toISOString(),
                status: "approved",
              },
            ])
            .select()
            .single();

          if (insertedRc) {
            setMarketerClients((prev) =>
              prev.map((c) =>
                c.id === leadId
                  ? { ...c, receipts: [insertedRc, ...(c.receipts || [])] }
                  : c,
              ),
            );
            setSelectedClientForPayment((prev) =>
              prev && prev.id === leadId
                ? { ...prev, receipts: [insertedRc, ...(prev.receipts || [])] }
                : prev,
            );
          }
        }
      }
    }
    return uploadedUrls;
  };

  // توليد الجدول: Down Payment أولاً ثم 1st Payment, 2nd Payment...
  const generateProgressiveSchedule = (client: MarketerClient) => {
    const plan = client.installment_plan || "";
    const startMatch = plan.match(/Start:\s*(\d{4}-\d{2}-\d{2})/);
    const monthsMatch = plan.match(/Every\s+(\d+)\s+Month/i);
    const yearsMatch = plan.match(/\((\d+)\s+Years/i);
    const countMatch = plan.match(/(\d+)\s+Installments/i);
    const pctMatch = plan.match(/Percentages:\s*([\d.,]+)/i);

    if (!startMatch || !monthsMatch) return [];

    const startDateStr = startMatch[1];
    const intervalMonths = Math.max(1, Number(monthsMatch[1]));
    const years = yearsMatch ? Number(yearsMatch[1]) : 2;
    const customPcts = pctMatch
      ? pctMatch[1]
          .split(",")
          .map((n) => Number(n.trim()))
          .filter((n) => !isNaN(n) && n > 0)
      : [];

    const totalInstallments =
      customPcts.length > 1
        ? customPcts.length - 1
        : countMatch
          ? Number(countMatch[1])
          : Math.floor((years * 12) / intervalMonths);

    const [y, m, d] = startDateStr.split("-").map(Number);
    const totalVal = Number(client.total_payment) || 0;
    const downVal =
      Number(client.down_payment) ||
      (customPcts.length > 0
        ? Math.round((totalVal * customPcts[0]) / 100)
        : 0);

    const remainingAfterDown = Math.max(0, totalVal - downVal);
    const equalInstallmentAmount =
      totalInstallments > 0
        ? Math.round(remainingAfterDown / totalInstallments)
        : 0;

    const schedule: {
      index: number;
      paymentName: string;
      dueDate: string;
      expectedAmount: number;
      percentage?: number;
      isDownPayment?: boolean;
    }[] = [];

    // 1. إضافة صف Down Payment في البداية
    const hasDownRecord = clientPayments.some((p) =>
      (p.payment_name || "").toLowerCase().includes("down"),
    );
    if (downVal > 0 || hasDownRecord) {
      schedule.push({
        index: 0,
        paymentName: "Down Payment",
        dueDate: startDateStr,
        expectedAmount: downVal,
        percentage: customPcts[0],
        isDownPayment: true,
      });
    }

    // 2. إضافة الأقساط المتتالية (1st Payment, 2nd Payment, ...)
    for (let i = 1; i <= totalInstallments; i++) {
      const due = new Date(y, m - 1 + i * intervalMonths, d);
      const yyyy = due.getFullYear();
      const mm = String(due.getMonth() + 1).padStart(2, "0");
      const dd = String(due.getDate()).padStart(2, "0");

      const pctForThisInstallment = customPcts[i];
      const expectedAmt =
        pctForThisInstallment !== undefined && totalVal > 0
          ? Math.round((totalVal * pctForThisInstallment) / 100)
          : equalInstallmentAmount;

      schedule.push({
        index: i,
        paymentName: getOrdinalPaymentName(i),
        dueDate: `${yyyy}-${mm}-${dd}`,
        expectedAmount: expectedAmt,
        percentage: pctForThisInstallment,
      });
    }

    return schedule;
  };

  // إضافة إيصال أو عدة إيصالات إضافية لدفعة موجودة دون مسح الإيصالات السابقة
  const handleAttachReceiptsToPayment = async (
    paymentId: string,
    files: FileList | File[],
  ) => {
    if (!selectedClientForPayment || !files || files.length === 0) return;

    const newUrls = await uploadMultipleReceipts(
      files,
      selectedClientForPayment.id,
    );
    if (newUrls.length === 0) return;

    const existingPay = clientPayments.find((p) => p.id === paymentId);
    const currentUrls = parseReceiptUrls(existingPay?.receipt_url);
    const combinedSerialized = serializeReceiptUrls([
      ...currentUrls,
      ...newUrls,
    ]);

    const { error: updateErr } = await supabase
      .from("payments")
      .update({ receipt_url: combinedSerialized })
      .eq("id", paymentId);

    if (updateErr) {
      alert("Error updating payment receipts: " + updateErr.message);
      return;
    }

    setClientPayments((prev) =>
      prev.map((p) =>
        p.id === paymentId ? { ...p, receipt_url: combinedSerialized } : p,
      ),
    );
    setMarketerClients((prev) =>
      prev.map((c) =>
        c.id === selectedClientForPayment.id
          ? {
              ...c,
              payments: (c.payments || []).map((p) =>
                p.id === paymentId
                  ? { ...p, receipt_url: combinedSerialized }
                  : p,
              ),
            }
          : c,
      ),
    );
  };

  // حفظ/تحديث مبلغ أي صف في قاعدة البيانات (حتى لو كان Due أو Paid)
  const handleSaveEditedRowAmount = async (
    row: {
      paymentName: string;
      date: string;
      paidRecord: PaymentRecord | null;
      isDownPayment?: boolean;
    },
    newAmount: number,
  ) => {
    if (!selectedClientForPayment || isNaN(newAmount) || newAmount < 0) return;

    const isDown =
      row.isDownPayment || row.paymentName.toLowerCase().includes("down");

    if (row.paidRecord) {
      await handleUpdateExistingPaymentAmount(
        row.paidRecord.id,
        newAmount,
        row.paymentName,
      );
      return;
    }

    if (isDown) {
      const { error } = await supabase
        .from("leads")
        .update({ down_payment: newAmount })
        .eq("id", selectedClientForPayment.id);

      if (error) {
        alert("Error updating down payment: " + error.message);
        return;
      }

      setSelectedClientForPayment((prev) =>
        prev ? { ...prev, down_payment: newAmount } : prev,
      );
      setMarketerClients((prev) =>
        prev.map((c) =>
          c.id === selectedClientForPayment.id
            ? { ...c, down_payment: newAmount }
            : c,
        ),
      );
    }

    await handleMarkScheduledInstallmentPaid(
      row.paymentName,
      row.date,
      newAmount,
    );
  };

  // تسجيل قسط مجدول كمدفوع مع إمكانية رفع عدة إيصالات دفعة واحدة
  const handleMarkScheduledInstallmentPaid = async (
    paymentName: string,
    dueDate: string,
    amount: number,
    files?: FileList | File[] | null,
  ) => {
    if (!selectedClientForPayment) return;
    setIsSavingPayment(true);

    try {
      let serializedReceipts: string | null = null;
      if (files && files.length > 0) {
        const urls = await uploadMultipleReceipts(files);
        serializedReceipts = serializeReceiptUrls(urls);
      }

      const { data: newPayment, error: dbError } = await supabase
        .from("payments")
        .insert([
          {
            lead_id: selectedClientForPayment.id,
            payment_name: paymentName,
            date: dueDate,
            amount: amount,
            receipt_url: serializedReceipts,
          },
        ])
        .select()
        .single();

      if (dbError) {
        alert("Error saving payment: " + dbError.message);
        return;
      }

      if (newPayment) {
        setClientPayments((prev) => [...prev, newPayment]);
        setMarketerClients((prev) =>
          prev.map((c) =>
            c.id === selectedClientForPayment.id
              ? { ...c, payments: [...(c.payments || []), newPayment] }
              : c,
          ),
        );
      }
    } finally {
      setIsSavingPayment(false);
    }
  };

  const getOrdinalFloorName = (num: number): string => {
    const ordinals = [
      "First",
      "Second",
      "Third",
      "Fourth",
      "Fifth",
      "Sixth",
      "Seventh",
      "Eighth",
      "Ninth",
      "Tenth",
      "Eleventh",
      "Twelfth",
      "Thirteenth",
      "Fourteenth",
      "Fifteenth",
      "Sixteenth",
      "Seventeenth",
      "Eighteenth",
      "Nineteenth",
      "Twentieth",
      "Twenty-First",
      "Twenty-Second",
      "Twenty-Third",
      "Twenty-Fourth",
      "Twenty-Fifth",
      "Twenty-Sixth",
      "Twenty-Seventh",
      "Twenty-Eighth",
      "Twenty-Ninth",
      "Thirtieth",
    ];

    if (num <= ordinals.length) return `${ordinals[num - 1]} Floor`;

    const j = num % 10,
      k = num % 100;
    if (j === 1 && k !== 11) return `${num}st Floor`;
    if (j === 2 && k !== 12) return `${num}nd Floor`;
    if (j === 3 && k !== 13) return `${num}rd Floor`;
    return `${num}th Floor`;
  };

  const handleAddFloors = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;

    const floorsToCreate: { project_id: string; floor_name: string }[] = [];

    if (typicalFloorCount && Number(typicalFloorCount) > 0) {
      const count = Number(typicalFloorCount);
      for (let i = 1; i <= count; i++) {
        const name = getOrdinalFloorName(i);
        if (
          !floors.some((f) => f.floor_name.toLowerCase() === name.toLowerCase())
        ) {
          floorsToCreate.push({
            project_id: selectedProjectId,
            floor_name: name,
          });
        }
      }
    } else if (newFloorName.trim()) {
      const name = newFloorName.trim();
      if (
        floors.some((f) => f.floor_name.toLowerCase() === name.toLowerCase())
      ) {
        return alert("Floor already exists in this project!");
      }
      floorsToCreate.push({ project_id: selectedProjectId, floor_name: name });
    } else {
      return alert("Please enter floor name or typical count (e.g., 20)");
    }

    if (floorsToCreate.length === 0) {
      return alert("No new floors were added (they might already exist).");
    }

    const { data, error } = await supabase
      .from("srm_floors")
      .insert(floorsToCreate)
      .select();

    if (error) {
      alert("Error adding floor(s): " + error.message);
    } else if (data) {
      setFloors([...floors, ...data]);
      setNewFloorName("");
      setTypicalFloorCount("");
      alert(`✅ Successfully created ${data.length} floor(s)!`);
    }
  };

  const handleAddUnitType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitTitle.trim() || !newUnitArea || !selectedProjectId) return;

    const { data, error } = await supabase
      .from("srm_unit_types")
      .insert([
        {
          project_id: selectedProjectId,
          title: newUnitTitle.trim(),
          area: Number(newUnitArea),
        },
      ])
      .select();

    if (error) {
      alert("Error adding unit type: " + error.message);
    } else if (data) {
      setUnitTypes([...unitTypes, data[0]]);
      setNewUnitTitle("");
      setNewUnitArea("");
      alert("✅ Unit Type added successfully!");
    }
  };

  const saveStatusToSupabase = async (
    floorName: string,
    unitTypeId: string,
    newStatus: UnitStatus,
  ) => {
    const key = `${floorName}__${unitTypeId}`;
    setMatrix((prev) => ({ ...prev, [key]: newStatus }));

    const { error } = await supabase.from("srm_matrix_cells").upsert(
      {
        project_id: selectedProjectId,
        floor_name: floorName,
        unit_type_id: unitTypeId,
        status: newStatus,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "project_id,floor_name,unit_type_id" },
    );

    if (error) {
      console.error("Failed to update matrix status:", error);
      alert("Could not update status on server: " + error.message);
      fetchMatrixData(selectedProjectId);
    }
  };

  const handleCellClick = (floorName: string, unitTypeId: string) => {
    const key = `${floorName}__${unitTypeId}`;
    const currentStatus = matrix[key] || "unavailable";
    const baseStatus = getBaseStatus(currentStatus);
    const isFF = isFullFinishStatus(currentStatus);

    let nextBase: UnitStatus = "available";
    if (baseStatus === "available") nextBase = "reserved";
    else if (baseStatus === "reserved") nextBase = "unavailable";
    else if (baseStatus === "unavailable") nextBase = "available";
    else nextBase = "available";

    const nextStatus = buildMatrixStatus(nextBase, isFF);

    setActiveCellKey(key);
    if (
      !["available", "reserved", "unavailable", "pending"].includes(baseStatus)
    ) {
      setCustomCellText(currentStatus);
    } else {
      setCustomCellText("");
    }

    saveStatusToSupabase(floorName, unitTypeId, nextStatus);
  };

  const handleExplicitStatusChange = (status: UnitStatus) => {
    if (!activeCellKey) return;
    const [floorName, unitTypeId] = activeCellKey.split("__");
    if (floorName && unitTypeId) {
      saveStatusToSupabase(floorName, unitTypeId, status);
    }
  };

  const handleApplyCustomText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCellKey || !customCellText.trim()) return;
    handleExplicitStatusChange(customCellText.trim());
  };

  const getProjectName = useCallback(
    (client: MarketerClient) => {
      if (client.project_name && client.project_name !== "-") {
        return client.project_name;
      }
      if (client.project_id) {
        const match = projects.find((p) => p.id === client.project_id);
        if (match) return match.name || match.title || "-";
      }
      return "-";
    },
    [projects],
  );

  const marketerOptions = Array.from(
    new Set([
      ...marketerAccounts.map((m) => m.name).filter(Boolean),
      ...marketerClients
        .map((c) => c.marketer_name || c.marketerName || "")
        .filter(Boolean),
    ]),
  );

  const activePricingRecords = useMemo(() => {
    return marketerClients.filter((client) => {
      const clientStatus = (client.status || "").toLowerCase();
      const isDealStage =
        clientStatus === "negotiation" || clientStatus === "closed";
      const hasPricingData =
        Number(client.total_payment) > 0 || Boolean(client.payment_type);

      return isDealStage && hasPricingData;
    });
  }, [marketerClients]);

  const pricingFilteredClients = useMemo(() => {
    return marketerClients.filter((client) => {
      const clientStatus = (client.status || "").toLowerCase();
      if (clientStatus !== "negotiation" && clientStatus !== "closed") {
        return false;
      }

      const paymentTypeStr = (
        client.payment_type ||
        (client.installment_plan ? "progressive payment" : "full payment")
      ).toLowerCase();

      const isFull = paymentTypeStr.includes("full");
      if (pricingSubTab === "full" && !isFull) return false;
      if (pricingSubTab === "progressive" && isFull) return false;

      if (pricingMarketerFilter !== "all") {
        const mName = client.marketer_name || client.marketerName || "";
        if (mName !== pricingMarketerFilter) return false;
      }

      if (pricingStatusFilter !== "all") {
        const status = client.status || "Reserved";
        if (status.toLowerCase() !== pricingStatusFilter.toLowerCase())
          return false;
      }

      if (pricingSearch.trim() !== "") {
        const query = pricingSearch.toLowerCase();
        const mName = (
          client.marketer_name ||
          client.marketerName ||
          ""
        ).toLowerCase();
        const cName = (client.name || client.client_name || "").toLowerCase();
        const phone = (client.phone || "").toLowerCase();
        const projName = getProjectName(client).toLowerCase();
        const unit = (
          client.apartment_id ||
          client.apartmentId ||
          ""
        ).toLowerCase();

        const matches =
          mName.includes(query) ||
          cName.includes(query) ||
          phone.includes(query) ||
          projName.includes(query) ||
          unit.includes(query);

        if (!matches) return false;
      }

      return true;
    });
  }, [
    marketerClients,
    pricingSubTab,
    pricingMarketerFilter,
    pricingStatusFilter,
    pricingSearch,
    getProjectName,
  ]);

  const handleClientSortToggle = (field: typeof clientSortField) => {
    if (clientSortField === field) {
      setClientSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setClientSortField(field);
      setClientSortOrder("asc");
    }
  };

  const filteredAndSortedClients = useMemo(() => {
    return marketerClients
      .filter((c) => {
        if (selectedMarketerFilter !== "all") {
          const mName = c.marketer_name || c.marketerName || "";
          if (mName !== selectedMarketerFilter) return false;
        }

        if (clientStatusFilter !== "all") {
          const status = c.status || "Reserved";
          if (status.toLowerCase() !== clientStatusFilter.toLowerCase())
            return false;
        }

        if (clientSearch.trim() !== "") {
          const query = clientSearch.toLowerCase();
          const mName = (c.marketer_name || c.marketerName || "").toLowerCase();
          const cName = (c.name || c.client_name || "").toLowerCase();
          const phone = (c.phone || "").toLowerCase();
          const projName = getProjectName(c).toLowerCase();
          const source = (c.source || c.lead_source || "").toLowerCase();

          const matches =
            mName.includes(query) ||
            cName.includes(query) ||
            phone.includes(query) ||
            projName.includes(query) ||
            source.includes(query);

          if (!matches) return false;
        }

        return true;
      })
      .sort((a, b) => {
        let valA: any = "";
        let valB: any = "";

        if (clientSortField === "name") {
          valA = (a.name || a.client_name || "").toLowerCase();
          valB = (b.name || b.client_name || "").toLowerCase();
        } else if (clientSortField === "marketer_name") {
          valA = (a.marketer_name || a.marketerName || "").toLowerCase();
          valB = (b.marketer_name || b.marketerName || "").toLowerCase();
        } else if (clientSortField === "total_payment") {
          valA = Number(a.total_payment) || 0;
          valB = Number(b.total_payment) || 0;
        } else {
          valA = a.created_at || "";
          valB = b.created_at || "";
        }

        if (valA < valB) return clientSortOrder === "asc" ? -1 : 1;
        if (valA > valB) return clientSortOrder === "asc" ? 1 : -1;
        return 0;
      });
  }, [
    marketerClients,
    selectedMarketerFilter,
    clientStatusFilter,
    clientSearch,
    clientSortField,
    clientSortOrder,
    getProjectName,
  ]);

  const handleMarketerSortToggle = (field: typeof marketerSortField) => {
    if (marketerSortField === field) {
      setMarketerSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setMarketerSortField(field);
      setMarketerSortOrder("asc");
    }
  };

  const filteredAndSortedMarketers = useMemo(() => {
    return marketerAccounts
      .filter((m) => {
        if (marketerStatusFilter !== "all") {
          const st = m.status || "pending";
          if (st.toLowerCase() !== marketerStatusFilter.toLowerCase())
            return false;
        }

        if (marketerSearch.trim() !== "") {
          const query = marketerSearch.toLowerCase();
          const name = (m.name || "").toLowerCase();
          const email = (m.email || "").toLowerCase();
          const phone = (m.phone || "").toLowerCase();

          const matches =
            name.includes(query) ||
            email.includes(query) ||
            phone.includes(query);

          if (!matches) return false;
        }

        return true;
      })
      .sort((a, b) => {
        let valA: any = "";
        let valB: any = "";

        if (marketerSortField === "name") {
          valA = (a.name || "").toLowerCase();
          valB = (b.name || "").toLowerCase();
        } else if (marketerSortField === "email") {
          valA = (a.email || "").toLowerCase();
          valB = (b.email || "").toLowerCase();
        } else if (marketerSortField === "status") {
          valA = (a.status || "pending").toLowerCase();
          valB = (b.status || "pending").toLowerCase();
        } else {
          valA = a.created_at || "";
          valB = b.created_at || "";
        }

        if (valA < valB) return marketerSortOrder === "asc" ? -1 : 1;
        if (valA > valB) return marketerSortOrder === "asc" ? 1 : -1;
        return 0;
      });
  }, [
    marketerAccounts,
    marketerStatusFilter,
    marketerSearch,
    marketerSortField,
    marketerSortOrder,
  ]);

  const totalCells = floors.length * unitTypes.length;
  let availableCount = 0;
  let reservedCount = 0;
  let unavailableCount = 0;

  floors.forEach((f) => {
    unitTypes.forEach((ut) => {
      const key = `${f.floor_name}__${ut.id}`;
      const baseSt = getBaseStatus(matrix[key] || "unavailable");
      if (baseSt === "available") availableCount++;
      else if (baseSt === "reserved") reservedCount++;
      else unavailableCount++;
    });
  });

  const pendingMarketersCount = marketerAccounts.filter(
    (m) => m.status === "pending" || !m.status,
  ).length;

  if (loading && projects.length === 0) {
    return (
      <div className="p-10 text-center font-bold text-gray-600">
        ⏳ Loading Matrix Data...
      </div>
    );
  }

  return (
    <div className="p-6 bg-gray-100 min-h-screen text-left" dir="ltr">
      {/* Title Bar */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-6 bg-white p-4 rounded-xl shadow-sm border border-gray-200">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">
            ⚙️ Admin Portal - Real Estate Manager
          </h1>
          <p className="text-xs text-gray-500">
            Manage floors, unit types, pricing & payment plans, and manage
            marketer requests
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-gray-700 whitespace-nowrap">
            Active Project:
          </label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="p-2 bg-blue-50 border border-blue-300 font-bold text-blue-900 text-xs rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.title || "Untitled Project"}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 mb-6 border-b border-gray-300 pb-2">
        <button
          onClick={() => setActiveTab("matrix")}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
            activeTab === "matrix"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-white text-gray-700 hover:bg-gray-200"
          }`}
        >
          📊 Matrix & Floors Stock
        </button>
        <button
          onClick={() => setActiveTab("pricing")}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
            activeTab === "pricing"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-white text-gray-700 hover:bg-gray-200"
          }`}
        >
          💳 Pricing & Payment Plans ({activePricingRecords.length})
        </button>
        <button
          onClick={() => setActiveTab("clients")}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition ${
            activeTab === "clients"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-white text-gray-700 hover:bg-gray-200"
          }`}
        >
          👥 Marketers & Clients ({marketerClients.length})
        </button>
        <button
          onClick={() => setActiveTab("marketers")}
          className={`px-4 py-2 text-xs font-bold rounded-lg transition flex items-center gap-2 ${
            activeTab === "marketers"
              ? "bg-blue-600 text-white shadow-sm"
              : "bg-white text-gray-700 hover:bg-gray-200"
          }`}
        >
          🔑 Marketers & Approvals ({marketerAccounts.length})
          {pendingMarketersCount > 0 && (
            <span className="bg-amber-500 text-black text-[10px] px-2 py-0.5 rounded-full font-black animate-pulse">
              {pendingMarketersCount} Pending
            </span>
          )}
        </button>
      </div>

      {/* TAB 1: MATRIX & FLOORS STOCK */}
      {activeTab === "matrix" && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 mb-6">
            <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-blue-500">
              <p className="text-gray-500 text-xs font-semibold">
                Total Matrix Units
              </p>
              <p className="text-2xl font-bold text-gray-800">{totalCells}</p>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-emerald-500">
              <p className="text-emerald-600 text-xs font-semibold">
                🟢 Available
              </p>
              <p className="text-2xl font-bold text-emerald-700">
                {availableCount}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-amber-500">
              <p className="text-amber-600 text-xs font-semibold">
                🟡 Reserved
              </p>
              <p className="text-2xl font-bold text-amber-700">
                {reservedCount}
              </p>
            </div>
            <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-red-500">
              <p className="text-red-600 text-xs font-semibold">
                🔴 Sold / Unavailable
              </p>
              <p className="text-2xl font-bold text-red-700">
                {unavailableCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 space-y-6">
              <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200">
                <h2 className="font-bold text-gray-800 text-sm mb-1">
                  📐 1. Add Floors to [
                  {selectedProject?.name || selectedProject?.title}]
                </h2>
                <form onSubmit={handleAddFloors} className="space-y-3 mt-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] font-bold text-gray-600 mb-1">
                        Single Floor Name
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Ground / First"
                        value={newFloorName}
                        onChange={(e) => {
                          setNewFloorName(e.target.value);
                          if (e.target.value) setTypicalFloorCount("");
                        }}
                        className="w-full p-2 border rounded-lg text-xs border-gray-300 outline-none focus:ring-1 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-blue-700 mb-1">
                        Typical Count
                      </label>
                      <input
                        type="number"
                        placeholder="e.g. 10"
                        value={typicalFloorCount}
                        onChange={(e) => {
                          setTypicalFloorCount(
                            e.target.value ? Number(e.target.value) : "",
                          );
                          if (e.target.value) setNewFloorName("");
                        }}
                        className="w-full p-2 border border-blue-400 bg-blue-50 rounded-lg text-xs outline-none focus:ring-1 focus:ring-blue-500 font-bold"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-gray-800 hover:bg-black !text-white font-bold py-2.5 rounded-lg text-xs transition shadow-sm"
                    style={{ color: "#ffffff" }}
                  >
                    +{" "}
                    {typicalFloorCount
                      ? `Generate ${typicalFloorCount} Typical Floors`
                      : "Add Single Floor"}
                  </button>
                </form>
              </div>

              <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-200">
                <h2 className="font-bold text-gray-800 text-sm mb-3">
                  🏠 2. Add House Type
                </h2>
                <form onSubmit={handleAddUnitType} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-medium text-gray-700 mb-1">
                      House Title *
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. 3 Bed Room"
                      value={newUnitTitle}
                      onChange={(e) => setNewUnitTitle(e.target.value)}
                      className="w-full p-2 border rounded-lg text-xs border-gray-300 outline-none focus:ring-1 focus:ring-blue-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-gray-700 mb-1">
                      Area (m²) *
                    </label>
                    <input
                      type="number"
                      placeholder="e.g. 120"
                      value={newUnitArea}
                      onChange={(e) =>
                        setNewUnitArea(
                          e.target.value ? Number(e.target.value) : "",
                        )
                      }
                      className="w-full p-2 border rounded-lg text-xs border-gray-300 outline-none focus:ring-1 focus:ring-blue-500"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2 rounded-lg text-xs transition"
                  >
                    + Add House Type Column
                  </button>
                </form>
              </div>

              {activeCellKey && (
                <div className="bg-amber-50 p-4 rounded-xl border border-amber-300 shadow-sm space-y-3">
                  <p className="text-xs font-bold text-amber-900">
                    Selected Cell:{" "}
                    <span className="underline">
                      {activeCellKey.replace("__", " / ")}
                    </span>
                  </p>

                  {(() => {
                    const activeStatus = matrix[activeCellKey] || "unavailable";
                    const activeIsFF = isFullFinishStatus(activeStatus);
                    const activeBase = getBaseStatus(activeStatus);

                    return (
                      <>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            onClick={() =>
                              handleExplicitStatusChange("available")
                            }
                            className="bg-[#00b050] text-white py-1.5 rounded text-[10px] font-bold shadow-sm hover:opacity-90 transition"
                          >
                            🟢 Available
                          </button>
                          <button
                            onClick={() =>
                              handleExplicitStatusChange("Full Finish")
                            }
                            className="bg-blue-600 text-white py-1.5 rounded text-[10px] font-bold shadow-sm hover:bg-blue-700 transition"
                          >
                            🔵 Full Finish
                          </button>
                          <button
                            onClick={() =>
                              handleExplicitStatusChange(
                                buildMatrixStatus("reserved", activeIsFF),
                              )
                            }
                            className="bg-[#f2b827] text-black py-1.5 rounded text-[10px] font-bold shadow-sm hover:opacity-90 transition"
                          >
                            🟡 Reserved
                          </button>
                          <button
                            onClick={() =>
                              handleExplicitStatusChange(
                                buildMatrixStatus("unavailable", activeIsFF),
                              )
                            }
                            className="bg-[#ff0000] text-white py-1.5 rounded text-[10px] font-bold shadow-sm hover:opacity-90 transition"
                          >
                            🔴 Sold/Off
                          </button>
                        </div>

                        {[
                          "available",
                          "reserved",
                          "unavailable",
                          "pending",
                        ].includes(activeBase) && (
                          <label className="flex items-center gap-2 bg-blue-50 border border-blue-200 px-2.5 py-1.5 rounded cursor-pointer text-[11px] font-bold text-blue-900">
                            <input
                              type="checkbox"
                              checked={activeIsFF}
                              onChange={(e) =>
                                handleExplicitStatusChange(
                                  buildMatrixStatus(
                                    activeBase,
                                    e.target.checked,
                                  ),
                                )
                              }
                              className="w-3.5 h-3.5 accent-blue-600 cursor-pointer"
                            />
                            🔵 Mark this unit as Full Finish
                          </label>
                        )}
                      </>
                    );
                  })()}

                  <div className="grid grid-cols-3 gap-2 pt-1 border-t border-amber-200">
                    <button
                      onClick={() => handleExplicitStatusChange("Business")}
                      className="bg-[#ff0000] text-white py-1.5 rounded text-[10px] font-bold shadow-sm hover:opacity-90 transition"
                    >
                      🏢 Business
                    </button>
                    <button
                      onClick={() => handleExplicitStatusChange("office")}
                      className="bg-[#ff0000] text-white py-1.5 rounded text-[10px] font-bold shadow-sm hover:opacity-90 transition"
                    >
                      💼 Office
                    </button>
                    <button
                      onClick={() => handleExplicitStatusChange("Shops")}
                      className="bg-[#ff0000] text-white py-1.5 rounded text-[10px] font-bold shadow-sm hover:opacity-90 transition"
                    >
                      🛍️ Shops
                    </button>
                  </div>

                  <form
                    onSubmit={handleApplyCustomText}
                    className="flex gap-2 pt-1"
                  >
                    <input
                      type="text"
                      placeholder="Or enter custom text (e.g. Gym)"
                      value={customCellText}
                      onChange={(e) => setCustomCellText(e.target.value)}
                      className="flex-1 p-1.5 text-xs border border-amber-400 rounded outline-none focus:ring-1 focus:ring-amber-600 bg-white"
                    />
                    <button
                      type="submit"
                      className="bg-amber-800 text-white px-3 py-1 rounded text-xs font-bold hover:bg-amber-900 transition"
                    >
                      Apply Text
                    </button>
                  </form>
                </div>
              )}
            </div>

            <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-md border border-gray-200 overflow-hidden">
              <div className="flex flex-col items-center justify-center mb-6">
                <div className="bg-[#f2b827] text-black text-lg sm:text-xl font-extrabold uppercase px-8 py-2 rounded-md shadow-sm tracking-wide border border-amber-500">
                  AVAILABLE STOCKS (ADMIN MATRIX)
                </div>
                <div className="bg-[#00474b] text-white text-xs sm:text-sm font-semibold uppercase px-6 py-1.5 rounded-md mt-2 shadow-sm">
                  {selectedProject?.subtitle || "PROJECT DETAILS"}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-center text-xs font-sans">
                  <thead>
                    <tr className="bg-[#00474b] text-white">
                      <th
                        rowSpan={2}
                        className="border border-gray-400 p-2 font-bold min-w-[90px]"
                      >
                        Floor
                      </th>
                      <th
                        colSpan={unitTypes.length || 1}
                        className="border border-gray-400 p-1.5 font-bold italic text-sm"
                      >
                        Type of Houses
                      </th>
                      <th
                        rowSpan={2}
                        className="border border-gray-400 p-2 font-bold min-w-[80px]"
                      >
                        Remark
                      </th>
                    </tr>
                    <tr className="bg-[#00474b] text-white">
                      {unitTypes.map((ut) => (
                        <th
                          key={ut.id}
                          className="border border-gray-400 p-2 font-semibold relative group"
                        >
                          <div className="flex justify-between items-start gap-1">
                            <div className="flex-1 text-center">
                              {ut.title} <br />
                              <span className="font-normal text-[11px]">
                                [area={ut.area}]
                              </span>
                            </div>
                            <button
                              onClick={() =>
                                handleDeleteUnitType(ut.id, ut.title)
                              }
                              className="text-red-400 hover:text-red-200 hover:bg-red-800/50 font-bold px-1.5 rounded transition opacity-0 group-hover:opacity-100 absolute right-1 top-1"
                              title="Delete this Unit Type"
                            >
                              ✕
                            </button>
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {floors.map((f) => (
                      <tr key={f.id}>
                        <td className="border border-black bg-[#f2b827] text-black font-bold p-2 text-xs relative group min-w-[90px]">
                          <div className="flex justify-between items-center gap-1">
                            <span className="flex-1 text-center">
                              {f.floor_name}
                            </span>
                            <button
                              onClick={() =>
                                handleDeleteFloor(f.id, f.floor_name)
                              }
                              className="text-red-700 hover:text-white hover:bg-red-600 font-bold px-1.5 py-0.5 rounded transition opacity-0 group-hover:opacity-100"
                              title="Delete this Floor"
                            >
                              ✕
                            </button>
                          </div>
                        </td>
                        {unitTypes.map((ut) => {
                          const key = `${f.floor_name}__${ut.id}`;
                          const status = matrix[key] || "unavailable";
                          const isActive = activeCellKey === key;
                          const baseStatus = getBaseStatus(status);
                          const isFF = isFullFinishStatus(status);

                          let bgClass = "bg-[#ff0000] text-white";
                          let cellContent: React.ReactNode = null;

                          if (baseStatus === "available") {
                            if (isFF) {
                              bgClass = "bg-blue-600 text-white font-extrabold";
                              cellContent = "FULL FINISH";
                            } else {
                              bgClass = "bg-[#00b050] text-black";
                              cellContent = "🟢";
                            }
                          } else if (baseStatus === "reserved") {
                            bgClass = "bg-[#f2b827] text-black";
                            cellContent = (
                              <div className="flex flex-col items-center leading-tight">
                                <span>{isFF ? "RESERVED" : "🟡"}</span>
                                {isFF && (
                                  <span className="text-[9px] bg-blue-600 text-white px-1 py-0.5 rounded mt-0.5">
                                    FULL FINISH
                                  </span>
                                )}
                              </div>
                            );
                          } else if (baseStatus === "unavailable") {
                            bgClass = "bg-[#ff0000] text-white";
                            cellContent = (
                              <div className="flex flex-col items-center leading-tight">
                                <span>{isFF ? "SOLD" : "🔴"}</span>
                                {isFF && (
                                  <span className="text-[9px] bg-blue-600 text-white px-1 py-0.5 rounded mt-0.5">
                                    FULL FINISH
                                  </span>
                                )}
                              </div>
                            );
                          } else if (baseStatus === "pending") {
                            bgClass = "bg-gray-400 text-white font-extrabold";
                            cellContent = (
                              <div className="flex flex-col items-center leading-tight">
                                <span>PENDING</span>
                                {isFF && (
                                  <span className="text-[9px] bg-blue-600 text-white px-1 py-0.5 rounded mt-0.5">
                                    FULL FINISH
                                  </span>
                                )}
                              </div>
                            );
                          } else {
                            bgClass = "bg-[#ff0000] text-white font-extrabold";
                            cellContent = status;
                          }

                          return (
                            <td
                              key={ut.id}
                              onClick={() =>
                                handleCellClick(f.floor_name, ut.id)
                              }
                              className={`border border-black p-2 font-bold transition-all cursor-pointer hover:opacity-80 select-none ${bgClass} ${
                                isActive
                                  ? "ring-4 ring-blue-600 scale-95 z-10"
                                  : ""
                              }`}
                            >
                              <span className="text-[11px] uppercase tracking-wider font-black break-words">
                                {cellContent}
                              </span>
                            </td>
                          );
                        })}
                        <td className="border border-black bg-white text-gray-800 p-1 text-[11px]">
                          -
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* TAB 2: PRICING & PAYMENT PLANS */}
      {activeTab === "pricing" && (
        <div className="bg-white p-6 rounded-xl shadow-md border border-gray-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-800">
                💳 Marketer Payment Plans & Pricing
              </h2>
              <p className="text-xs text-gray-500">
                View client payment details and manage progressive payment
                schedules (Click any row to open payment manager)
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  const defaultProj =
                    newClientForm.project_id || selectedProjectId;
                  setNewClientForm(getInitialNewClientForm(defaultProj));
                  setNewClientReceiptFile(null);
                  setIsAddPricingClientOpen(true);
                }}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition shadow-sm"
              >
                + Add Client & Plan
              </button>
              <button
                onClick={fetchMarketerClients}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg text-xs font-bold text-gray-700 transition"
              >
                🔄 Refresh
              </button>
            </div>
          </div>

          {/* Search and Filter Bar for Pricing */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 p-3 rounded-xl border border-gray-300 mb-6">
            <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-gray-300 focus-within:ring-2 focus-within:ring-blue-500">
              <span className="text-gray-400 text-xs">🔍</span>
              <input
                type="text"
                placeholder="Search client, phone, project..."
                value={pricingSearch}
                onChange={(e) => setPricingSearch(e.target.value)}
                className="bg-transparent text-xs outline-none w-40 sm:w-48 text-gray-800"
              />
              {pricingSearch && (
                <button
                  onClick={() => setPricingSearch("")}
                  className="text-xs text-gray-400 hover:text-gray-600 font-bold"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <select
                value={pricingMarketerFilter}
                onChange={(e) => setPricingMarketerFilter(e.target.value)}
                className="p-1.5 bg-white border border-gray-300 font-bold text-gray-800 text-xs rounded-lg outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="all">
                  -- All Marketers (
                  {
                    marketerClients.filter((c) => {
                      const s = (c.status || "").toLowerCase();
                      return s === "negotiation" || s === "closed";
                    }).length
                  }
                  ) --
                </option>
                {marketerOptions.map((name) => {
                  const count = marketerClients.filter((c) => {
                    const s = (c.status || "").toLowerCase();
                    return (
                      (c.marketer_name || c.marketerName) === name &&
                      (s === "negotiation" || s === "closed")
                    );
                  }).length;

                  return (
                    <option key={name} value={name}>
                      👤 {name} ({count})
                    </option>
                  );
                })}
              </select>
            </div>

            {(pricingSearch ||
              pricingMarketerFilter !== "all" ||
              pricingStatusFilter !== "all") && (
              <button
                onClick={() => {
                  setPricingSearch("");
                  setPricingMarketerFilter("all");
                  setPricingStatusFilter("all");
                }}
                className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-700 font-bold text-xs rounded-lg transition"
              >
                Reset Filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 mb-6 bg-slate-100 p-1 rounded-lg w-fit border border-slate-300">
            <button
              onClick={() => setPricingSubTab("full")}
              className={`px-5 py-2 text-xs font-extrabold rounded-md transition ${
                pricingSubTab === "full"
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-200"
              }`}
            >
              💵 Full Payment
            </button>
            <button
              onClick={() => setPricingSubTab("progressive")}
              className={`px-5 py-2 text-xs font-extrabold rounded-md transition ${
                pricingSubTab === "progressive"
                  ? "bg-purple-600 text-white shadow-sm"
                  : "text-slate-600 hover:bg-slate-200"
              }`}
            >
              📅 Progressive Payment
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border border-gray-200">
              <thead className="bg-gray-800 text-white uppercase font-bold">
                <tr>
                  <th className="p-3 border">Project Name</th>
                  <th className="p-3 border">Client Name</th>
                  <th className="p-3 border">Apartment / Unit</th>
                  <th className="p-3 border">Payment Type</th>
                  <th className="p-3 border">Total Price (ETB)</th>
                  <th className="p-3 border">Down Payment (ETB)</th>
                  <th className="p-3 border">Paid & Unpaid</th>
                  <th className="p-3 border">Installment Plan</th>
                  <th className="p-3 border">Marketer</th>
                  <th className="p-3 border">Date</th>
                </tr>
              </thead>
              <tbody>
                {pricingFilteredClients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="p-6 text-center text-gray-500 font-semibold"
                    >
                      No records found matching current filter/search criteria.
                    </td>
                  </tr>
                ) : (
                  pricingFilteredClients.map((client) => {
                    const paymentTypeStr = (
                      client.payment_type ||
                      (client.installment_plan
                        ? "progressive payment"
                        : "full payment")
                    ).toLowerCase();

                    const isFullPayment = paymentTypeStr.includes("full");
                    const totalVal = Number(client.total_payment) || 0;
                    const savedPayments =
                      client.payments || client.payment_history || [];
                    const paidVal = savedPayments.reduce(
                      (sum, pay) => sum + (Number(pay.amount) || 0),
                      0,
                    );
                    const remainingVal = Math.max(0, totalVal - paidVal);

                    return (
                      <tr
                        key={client.id}
                        onClick={() => setSelectedClientForPayment(client)}
                        className="border-b hover:bg-indigo-50/60 cursor-pointer transition group"
                        title="Click to view installment schedule and add payments"
                      >
                        <td className="p-3 border font-bold text-gray-800">
                          {getProjectName(client)}
                        </td>
                        <td className="p-3 border font-semibold text-blue-900 underline decoration-dashed">
                          {client.name || client.client_name || "—"}
                        </td>
                        <td className="p-3 border font-medium text-amber-900">
                          {client.apartment_id || client.apartmentId || "—"}
                        </td>
                        <td className="p-3 border">
                          <span
                            className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                              isFullPayment
                                ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                                : "bg-purple-100 text-purple-800 border border-purple-300"
                            }`}
                          >
                            {isFullPayment
                              ? "💵 Full Payment"
                              : "📅 Progressive Payment"}
                          </span>
                        </td>
                        <td className="p-3 border font-semibold text-emerald-700">
                          {client.total_payment
                            ? `${Number(client.total_payment).toLocaleString()} ETB`
                            : "—"}
                        </td>
                        <td className="p-3 border font-semibold text-blue-700">
                          {client.down_payment
                            ? `${Number(client.down_payment).toLocaleString()} ETB`
                            : isFullPayment
                              ? "N/A"
                              : "—"}
                        </td>
                        <td className="p-3 border font-semibold">
                          {totalVal > 0 ? (
                            <div className="flex flex-col text-[11px]">
                              <span className="text-emerald-700">
                                Paid: {paidVal.toLocaleString()} ETB
                              </span>
                              <span
                                className={
                                  remainingVal <= 0
                                    ? "text-emerald-600 font-bold"
                                    : "text-rose-600"
                                }
                              >
                                Unpaid: {remainingVal.toLocaleString()} ETB
                                {remainingVal <= 0 ? " (Paid in Full)" : ""}
                              </span>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="p-3 border text-gray-700 font-medium">
                          {client.installment_plan ||
                            (isFullPayment ? "Full Cash" : "—")}
                        </td>
                        <td className="p-3 border font-bold text-gray-700">
                          {client.marketer_name || client.marketerName || "—"}
                        </td>
                        <td
                          className="p-3 pr-9 border text-gray-500 whitespace-nowrap relative"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center gap-2">
                            <span>
                              {client.created_at
                                ? new Date(
                                    client.created_at,
                                  ).toLocaleDateString("en-US")
                                : "—"}
                            </span>
                            <button
                              type="button"
                              onClick={() => openEditPricingModal(client)}
                              className="px-2 py-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded text-[10px] font-bold transition"
                              title="Edit client & plan details"
                            >
                              ✏️ Edit
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              handleDeletePricingRecord(
                                client.id,
                                client.name ||
                                  client.client_name ||
                                  "this client",
                              )
                            }
                            className="text-red-600 hover:text-white hover:bg-red-600 font-bold px-1.5 py-0.5 rounded transition opacity-0 group-hover:opacity-100 absolute right-2 top-1/2 -translate-y-1/2"
                            title="Delete this record"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: Add Client & Payment Plan */}
      {isAddPricingClientOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-gray-300 max-h-[90vh] flex flex-col">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                ➕ Add New Client & Payment Plan
              </h3>
              <button
                onClick={() => setIsAddPricingClientOpen(false)}
                className="text-slate-400 hover:text-white font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleCreatePricingClient}
              className="p-5 overflow-y-auto space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Marketer Name *
                  </label>
                  <select
                    required
                    value={newClientForm.marketer_name}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        marketer_name: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg font-semibold bg-white outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- Select Marketer --</option>
                    {marketerOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Abebe Kebede"
                    value={newClientForm.client_name}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        client_name: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. +2519..."
                    value={newClientForm.phone}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        phone: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Project
                  </label>
                  <select
                    value={newClientForm.project_id}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        project_id: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || p.title || "Untitled Project"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Floor (From Project)
                    </label>
                    <select
                      value={selectedFloorName}
                      onChange={(e) => setSelectedFloorName(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Select Floor --</option>
                      {modalProjectFloors.map((f) => (
                        <option key={f.id} value={f.floor_name}>
                          {f.floor_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block font-bold text-gray-700 mb-1">
                      Unit Type & Area (From Project)
                    </label>
                    <select
                      value={selectedUnitTypeId}
                      onChange={(e) => setSelectedUnitTypeId(e.target.value)}
                      className="w-full p-2 border border-gray-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">-- Select Unit Type --</option>
                      {modalProjectUnitTypes.map((ut) => (
                        <option key={ut.id} value={ut.id}>
                          {ut.title} ({ut.area}m²)
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Lead Status
                  </label>
                  <select
                    value={newClientForm.status}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        status: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Closed">Closed</option>
                    <option value="Negotiation">Negotiation</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Payment Type *
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setNewClientForm({
                        ...newClientForm,
                        payment_type: "Full Payment",
                      })
                    }
                    className={`p-2.5 rounded-lg font-bold border transition ${
                      newClientForm.payment_type === "Full Payment"
                        ? "bg-emerald-600 text-white border-emerald-600"
                        : "bg-gray-50 text-gray-700 border-gray-300"
                    }`}
                  >
                    💵 Full Payment
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewClientForm({
                        ...newClientForm,
                        payment_type: "Progressive Payment",
                      })
                    }
                    className={`p-2.5 rounded-lg font-bold border transition ${
                      newClientForm.payment_type === "Progressive Payment"
                        ? "bg-purple-600 text-white border-purple-600"
                        : "bg-gray-50 text-gray-700 border-gray-300"
                    }`}
                  >
                    📅 Progressive Payment
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Total Price (ETB) *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="e.g. 10,300,000"
                    value={newClientForm.total_payment}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        total_payment: formatCommaNumber(e.target.value),
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold text-emerald-700 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Down Payment / Initial Paid (ETB)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="e.g. 3,000,000"
                    value={newClientForm.down_payment}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        down_payment: formatCommaNumber(e.target.value),
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold text-blue-700 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {newClientForm.payment_type === "Progressive Payment" && (
                <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-purple-900 text-xs">
                      📅 Progressive Installment Schedule
                    </span>
                    <span className="text-[10px] bg-purple-200 text-purple-900 px-2 py-0.5 rounded-full font-bold">
                      {Math.floor(
                        (Math.max(
                          1,
                          Number(newClientForm.agreement_years) || 2,
                        ) *
                          12) /
                          Math.max(
                            1,
                            Number(newClientForm.payment_interval_months) || 1,
                          ),
                      )}{" "}
                      Installments
                    </span>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setNewClientForm({
                          ...newClientForm,
                          installment_mode: "equal",
                        })
                      }
                      className={`px-3 py-1 rounded text-[11px] font-bold border transition ${
                        newClientForm.installment_mode === "equal"
                          ? "bg-purple-700 text-white border-purple-700"
                          : "bg-white text-purple-800 border-purple-300"
                      }`}
                    >
                      ⚖️ Equal Installments
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setNewClientForm({
                          ...newClientForm,
                          installment_mode: "custom",
                        })
                      }
                      className={`px-3 py-1 rounded text-[11px] font-bold border transition ${
                        newClientForm.installment_mode === "custom"
                          ? "bg-purple-700 text-white border-purple-700"
                          : "bg-white text-purple-800 border-purple-300"
                      }`}
                    >
                      📊 Custom % Per Payment (e.g. 25%, 15%, 10%...)
                    </button>
                  </div>

                  {newClientForm.installment_mode === "custom" &&
                    (() => {
                      const totalPct = newClientForm.custom_percentages.reduce(
                        (sum, p) => sum + (Number(p) || 0),
                        0,
                      );
                      const totalPriceNum =
                        Number(newClientForm.total_payment.replace(/,/g, "")) ||
                        0;

                      return (
                        <div className="bg-white p-3 rounded-lg border border-purple-300 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-purple-900 text-[11px]">
                              Define Percentage for Each Payment:
                            </span>
                            <span
                              className={`text-[11px] font-extrabold px-2 py-0.5 rounded ${
                                totalPct === 100
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              Total: {totalPct}%{" "}
                              {totalPct === 100 ? "✓" : "(Must be 100%)"}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                            {newClientForm.custom_percentages.map(
                              (pct, idx) => {
                                const pctNum = Number(pct) || 0;
                                const calcAmount =
                                  totalPriceNum > 0
                                    ? Math.round((totalPriceNum * pctNum) / 100)
                                    : 0;

                                return (
                                  <div
                                    key={idx}
                                    className="flex flex-col bg-slate-50 p-2 rounded border border-slate-200"
                                  >
                                    <div className="flex items-center justify-between mb-1">
                                      <span className="text-[10px] font-extrabold text-slate-700">
                                        {idx === 0
                                          ? "Down Payment"
                                          : getOrdinalPaymentName(idx)}
                                      </span>
                                      {newClientForm.custom_percentages.length >
                                        2 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const updated =
                                              newClientForm.custom_percentages.filter(
                                                (_, i) => i !== idx,
                                              );
                                            setNewClientForm({
                                              ...newClientForm,
                                              custom_percentages: updated,
                                            });
                                          }}
                                          className="text-rose-500 hover:text-rose-700 font-bold text-[10px]"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>

                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        step="0.01"
                                        min={0}
                                        max={100}
                                        value={pct}
                                        onChange={(e) => {
                                          const updated = [
                                            ...newClientForm.custom_percentages,
                                          ];
                                          updated[idx] = e.target.value;
                                          const newDownVal =
                                            idx === 0 && totalPriceNum > 0
                                              ? formatCommaNumber(
                                                  String(
                                                    Math.round(
                                                      (totalPriceNum *
                                                        (Number(
                                                          e.target.value,
                                                        ) || 0)) /
                                                        100,
                                                    ),
                                                  ),
                                                )
                                              : newClientForm.down_payment;

                                          setNewClientForm({
                                            ...newClientForm,
                                            custom_percentages: updated,
                                            down_payment: newDownVal,
                                          });
                                        }}
                                        className="w-full p-1 border border-purple-300 rounded text-xs font-bold text-center"
                                      />
                                      <span className="text-xs font-bold text-slate-600">
                                        %
                                      </span>
                                    </div>

                                    {totalPriceNum > 0 && (
                                      <span className="text-[9px] text-emerald-700 font-semibold mt-1 truncate">
                                        {calcAmount.toLocaleString()} ETB
                                      </span>
                                    )}
                                  </div>
                                );
                              },
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setNewClientForm({
                                ...newClientForm,
                                custom_percentages: [
                                  ...newClientForm.custom_percentages,
                                  "10",
                                ],
                              })
                            }
                            className="px-2.5 py-1 bg-purple-100 hover:bg-purple-200 text-purple-900 font-bold text-[11px] rounded transition"
                          >
                            + Add Another Installment
                          </button>
                        </div>
                      );
                    })()}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        Agreement Date *
                      </label>
                      <input
                        type="date"
                        required
                        value={newClientForm.agreement_start_date}
                        onChange={(e) =>
                          setNewClientForm({
                            ...newClientForm,
                            agreement_start_date: e.target.value,
                          })
                        }
                        className="w-full p-2 border border-purple-300 rounded-lg bg-white outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        Duration (Years)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={newClientForm.agreement_years}
                        onChange={(e) =>
                          setNewClientForm({
                            ...newClientForm,
                            agreement_years: e.target.value,
                          })
                        }
                        className="w-full p-2 border border-purple-300 rounded-lg bg-white font-bold outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>

                    <div>
                      <label className="block font-bold text-gray-700 mb-1">
                        Pay Every (Months) *
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="number"
                          min={1}
                          max={24}
                          required
                          placeholder="Months"
                          value={newClientForm.payment_interval_months}
                          onChange={(e) =>
                            setNewClientForm({
                              ...newClientForm,
                              payment_interval_months: e.target.value,
                            })
                          }
                          className="w-16 p-2 border border-purple-300 rounded-lg bg-white font-bold text-center outline-none focus:ring-2 focus:ring-purple-500"
                        />
                        <select
                          value={
                            ["1", "2", "3", "4", "6"].includes(
                              newClientForm.payment_interval_months,
                            )
                              ? newClientForm.payment_interval_months
                              : ""
                          }
                          onChange={(e) => {
                            if (e.target.value) {
                              setNewClientForm({
                                ...newClientForm,
                                payment_interval_months: e.target.value,
                              });
                            }
                          }}
                          className="flex-1 p-2 border border-purple-300 rounded-lg bg-white font-semibold outline-none focus:ring-2 focus:ring-purple-500"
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
                <label className="block font-bold text-gray-700 mb-1">
                  Receipt File (Image or PDF)
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) =>
                    setNewClientReceiptFile(e.target.files?.[0] || null)
                  }
                  className="w-full p-2 border border-gray-300 rounded-lg bg-gray-50 file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:bg-indigo-600 file:text-white file:font-bold cursor-pointer"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Memo / Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Optional notes..."
                  value={newClientForm.memo}
                  onChange={(e) =>
                    setNewClientForm({ ...newClientForm, memo: e.target.value })
                  }
                  className="w-full p-2 border border-gray-300 rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setIsAddPricingClientOpen(false)}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingNewClient}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg shadow-sm"
                >
                  {isSavingNewClient ? "⏳ Saving..." : "Save Client & Plan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingPricingClient && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-gray-300 max-h-[90vh] flex flex-col">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between">
              <h3 className="text-base font-bold">
                ✏️ Edit Client & Payment Plan
              </h3>
              <button
                type="button"
                onClick={() => setEditingPricingClient(null)}
                className="text-slate-400 hover:text-white font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form
              onSubmit={handleUpdatePricingClient}
              className="p-5 overflow-y-auto space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Marketer Name *
                  </label>
                  <select
                    required
                    value={editPricingForm.marketer_name}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        marketer_name: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg font-semibold bg-white"
                  >
                    <option value="">-- Select Marketer --</option>
                    {marketerOptions.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Client Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={editPricingForm.client_name}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        client_name: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Phone Number
                  </label>
                  <input
                    type="text"
                    value={editPricingForm.phone}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        phone: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Apartment / Unit
                  </label>
                  <input
                    type="text"
                    value={editPricingForm.apartment_id}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        apartment_id: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Total Price (ETB)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editPricingForm.total_payment}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        total_payment: formatCommaNumber(e.target.value),
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold text-emerald-700"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Down Payment (ETB)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={editPricingForm.down_payment}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        down_payment: formatCommaNumber(e.target.value),
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg font-bold text-blue-700"
                  />
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Payment Type
                  </label>
                  <select
                    value={editPricingForm.payment_type}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        payment_type: e.target.value as
                          | "Full Payment"
                          | "Progressive Payment",
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="Full Payment">Full Payment</option>
                    <option value="Progressive Payment">
                      Progressive Payment
                    </option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Lead Status
                  </label>
                  <select
                    value={editPricingForm.status}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        status: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-gray-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="Closed">Closed</option>
                    <option value="Negotiation">Negotiation</option>
                  </select>
                </div>
              </div>

              {editPricingForm.payment_type === "Progressive Payment" && (
                <div>
                  <label className="block font-bold text-gray-700 mb-1">
                    Installment Plan String
                  </label>
                  <input
                    type="text"
                    value={editPricingForm.installment_plan}
                    onChange={(e) =>
                      setEditPricingForm({
                        ...editPricingForm,
                        installment_plan: e.target.value,
                      })
                    }
                    className="w-full p-2 border border-purple-300 rounded-lg font-mono text-[11px]"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-gray-700 mb-1">
                  Memo / Notes
                </label>
                <textarea
                  rows={2}
                  value={editPricingForm.memo}
                  onChange={(e) =>
                    setEditPricingForm({
                      ...editPricingForm,
                      memo: e.target.value,
                    })
                  }
                  className="w-full p-2 border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setEditingPricingClient(null)}
                  className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 font-bold rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingPricingClient}
                  className="px-5 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-sm"
                >
                  {isUpdatingPricingClient ? "⏳ Updating..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Progressive Payment Schedule & Admin Entry */}
      {selectedClientForPayment &&
        (() => {
          const totalPaymentVal =
            Number(selectedClientForPayment.total_payment) || 0;
          const downPaymentVal =
            Number(selectedClientForPayment.down_payment) || 0;
          const totalSavedPayments = clientPayments.reduce(
            (sum, pay) => sum + (Number(pay.amount) || 0),
            0,
          );
          const currentEnteredAmount = Number(newPaymentAmount) || 0;

          const leftPayment =
            totalPaymentVal - totalSavedPayments - currentEnteredAmount;

          return (
            <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl overflow-hidden border border-gray-300 max-h-[90vh] flex flex-col">
                <div className="bg-slate-900 text-white p-5 flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-bold flex items-center gap-2">
                      📋 Payment Manager -{" "}
                      {selectedClientForPayment.name ||
                        selectedClientForPayment.client_name ||
                        "Client"}
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Unit:{" "}
                      <span className="text-amber-300 font-semibold">
                        {selectedClientForPayment.apartment_id ||
                          selectedClientForPayment.apartmentId ||
                          "N/A"}
                      </span>{" "}
                      | Project:{" "}
                      <span className="text-blue-300 font-semibold">
                        {getProjectName(selectedClientForPayment)}
                      </span>
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedClientForPayment(null)}
                    className="text-slate-400 hover:text-white text-xl font-bold bg-slate-800 hover:bg-slate-700 w-8 h-8 rounded-full transition flex items-center justify-center"
                  >
                    ✕
                  </button>
                </div>

                <div className="p-6 overflow-y-auto space-y-6 flex-1">
                  <div className="bg-gradient-to-r from-purple-900 via-indigo-900 to-slate-900 text-white p-4 rounded-xl shadow-md border border-purple-500/30 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-purple-300 block">
                        📌 Selected Installment Plan
                      </span>
                      <p className="text-base font-extrabold text-amber-300 mt-0.5">
                        {selectedClientForPayment.installment_plan ||
                          "Standard Progressive Payment Plan"}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-semibold bg-white/10 px-4 py-2 rounded-lg border border-white/10 flex-wrap">
                      <div>
                        <span className="text-slate-300 text-[10px] block">
                          Total Price
                        </span>
                        <span className="text-emerald-400 font-bold">
                          {totalPaymentVal
                            ? `${totalPaymentVal.toLocaleString()} ETB`
                            : "N/A"}
                        </span>
                      </div>
                      <div className="w-px h-6 bg-white/20"></div>
                      <div>
                        <span className="text-slate-300 text-[10px] block">
                          Down Payment
                        </span>
                        <span className="text-blue-300 font-bold">
                          {downPaymentVal
                            ? `${downPaymentVal.toLocaleString()} ETB`
                            : "N/A"}
                        </span>
                      </div>
                      <div className="w-px h-6 bg-white/20"></div>
                      <div>
                        <span className="text-slate-300 text-[10px] block">
                          Left Payment (Remaining)
                        </span>
                        <span
                          className={`font-bold ${
                            leftPayment <= 0
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {totalPaymentVal
                            ? `${leftPayment.toLocaleString()} ETB`
                            : "N/A"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
                      <h4 className="font-bold text-slate-800 text-sm mb-3 flex items-center justify-between">
                        <span>📊 Payment History Schedule</span>
                        <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-black">
                          {clientPayments.length} Payments Saved
                        </span>
                      </h4>

                      {(() => {
                        const scheduledInstallments =
                          generateProgressiveSchedule(selectedClientForPayment);
                        const hasSchedule = scheduledInstallments.length > 0;

                        const rowsToRender = hasSchedule
                          ? scheduledInstallments.map((slot) => {
                              const matchedPay = clientPayments.find((p) => {
                                const pName = (p.payment_name || "")
                                  .toLowerCase()
                                  .trim();
                                if (slot.isDownPayment) {
                                  return (
                                    pName === "down payment" ||
                                    pName.includes("down")
                                  );
                                }
                                return pName === slot.paymentName.toLowerCase();
                              });

                              return {
                                key: slot.paymentName,
                                paymentName: slot.paymentName,
                                date: matchedPay
                                  ? matchedPay.date
                                  : slot.dueDate,
                                amount: matchedPay
                                  ? Number(matchedPay.amount)
                                  : slot.expectedAmount,
                                percentage: slot.percentage,
                                paidRecord: matchedPay || null,
                                isDownPayment: Boolean(slot.isDownPayment),
                              };
                            })
                          : clientPayments.map((pay, idx) => ({
                              key: pay.id || String(idx),
                              paymentName:
                                pay.payment_name ||
                                getOrdinalPaymentName(idx + 1),
                              date: pay.date,
                              amount: Number(pay.amount),
                              percentage: undefined,
                              paidRecord: pay,
                              isDownPayment: (pay.payment_name || "")
                                .toLowerCase()
                                .includes("down"),
                            }));

                        return (
                          <div className="overflow-x-auto">
                            <table className="w-full text-xs text-left border border-slate-200 bg-white">
                              <thead className="bg-slate-800 text-white uppercase font-bold text-[11px]">
                                <tr>
                                  <th className="p-2.5 border">Status</th>
                                  <th className="p-2.5 border">Payment #</th>
                                  <th className="p-2.5 border">Date</th>
                                  <th className="p-2.5 border">Amount (ETB)</th>
                                  <th className="p-2.5 border text-center">
                                    Receipt Files
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {rowsToRender.map((row) => {
                                  const isPaid = Boolean(row.paidRecord);
                                  const isRowSelected =
                                    selectedScheduleSlot?.paymentName ===
                                    row.paymentName;
                                  const receiptUrls = parseReceiptUrls(
                                    row.paidRecord?.receipt_url,
                                  );

                                  const rawInput =
                                    customScheduleAmounts[row.key] !== undefined
                                      ? customScheduleAmounts[row.key]
                                      : String(row.amount);
                                  const numericAmount =
                                    Number(
                                      String(rawInput).replace(/[^\d.]/g, ""),
                                    ) || row.amount;

                                  return (
                                    <tr
                                      key={row.key}
                                      onClick={() => {
                                        setSelectedScheduleSlot({
                                          paymentName: row.paymentName,
                                          dueDate: row.date,
                                          amount: numericAmount,
                                          paidRecordId: row.paidRecord?.id,
                                        });
                                        setNewPaymentDate(row.date);
                                        setNewPaymentAmount(
                                          String(numericAmount),
                                        );
                                      }}
                                      className={`border-b group transition cursor-pointer ${
                                        isRowSelected
                                          ? "ring-2 ring-inset ring-indigo-500 bg-indigo-50/70"
                                          : isPaid
                                            ? "bg-emerald-50/40 hover:bg-emerald-50"
                                            : "hover:bg-slate-100"
                                      }`}
                                      title="Click row to select it for uploading receipts or editing"
                                    >
                                      {/* الحالة */}
                                      <td className="p-2.5 border text-center whitespace-nowrap">
                                        {isPaid ? (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold text-[10px]">
                                            ✅ Paid
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[10px]">
                                            ⏳ Due
                                          </span>
                                        )}
                                      </td>

                                      {/* اسم الدفعة */}
                                      <td
                                        className={`p-2.5 border font-extrabold whitespace-nowrap ${
                                          row.isDownPayment
                                            ? "text-blue-800"
                                            : "text-purple-900"
                                        }`}
                                      >
                                        {row.isDownPayment
                                          ? "💰 Down Payment"
                                          : row.paymentName}
                                        {row.percentage ? (
                                          <span className="ml-1.5 text-[10px] bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded font-black">
                                            {row.percentage}%
                                          </span>
                                        ) : null}
                                      </td>

                                      {/* التاريخ */}
                                      <td className="p-2.5 border font-medium text-slate-700 whitespace-nowrap">
                                        {row.date}
                                      </td>

                                      {/* المبلغ القابل للتعديل والحفظ في الداتابيز */}
                                      <td
                                        className="p-2.5 border whitespace-nowrap"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {editingAmountKey === row.key ? (
                                          <input
                                            type="number"
                                            autoFocus
                                            value={rawInput}
                                            onChange={(e) =>
                                              setCustomScheduleAmounts(
                                                (prev) => ({
                                                  ...prev,
                                                  [row.key]: e.target.value,
                                                }),
                                              )
                                            }
                                            onBlur={() => {
                                              setEditingAmountKey(null);
                                              if (
                                                numericAmount !== row.amount
                                              ) {
                                                handleSaveEditedRowAmount(
                                                  row,
                                                  numericAmount,
                                                );
                                              }
                                            }}
                                            onKeyDown={(e) => {
                                              if (e.key === "Enter") {
                                                setEditingAmountKey(null);
                                                if (
                                                  numericAmount !== row.amount
                                                ) {
                                                  handleSaveEditedRowAmount(
                                                    row,
                                                    numericAmount,
                                                  );
                                                }
                                              }
                                            }}
                                            className="w-28 px-2 py-1 border border-purple-500 rounded bg-white text-slate-900 font-bold text-xs outline-none"
                                          />
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setEditingAmountKey(row.key)
                                            }
                                            title="Click to edit and save amount to database"
                                            className={`text-left font-bold underline decoration-dashed hover:text-purple-700 cursor-pointer ${
                                              isPaid
                                                ? "text-emerald-700"
                                                : "text-slate-700"
                                            }`}
                                          >
                                            {numericAmount.toLocaleString()} ETB
                                          </button>
                                        )}
                                      </td>

                                      {/* عمود الإيصالات المتعددة */}
                                      <td
                                        className="p-2.5 px-7 border text-center relative"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        {isPaid && row.paidRecord ? (
                                          <div className="flex flex-col items-center gap-1.5">
                                            {/* عرض جميع الإيصالات المرفوعة لهذه الدفعة */}
                                            {receiptUrls.length > 0 && (
                                              <div className="flex flex-wrap items-center justify-center gap-1.5">
                                                {receiptUrls.map((url, idx) => (
                                                  <div
                                                    key={`${url}-${idx}`}
                                                    className="inline-flex items-center bg-indigo-600 text-white rounded-md overflow-hidden shadow-sm"
                                                  >
                                                    <a
                                                      href={url}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      className="px-2 py-0.5 hover:bg-indigo-700 font-bold text-[10px] inline-flex items-center gap-1 transition"
                                                    >
                                                      📄 Receipt #{idx + 1}
                                                    </a>
                                                    {row.paidRecord && (
                                                      <button
                                                        type="button"
                                                        onClick={() =>
                                                          handleRemoveReceiptFromPayment(
                                                            row.paidRecord!.id,
                                                            url,
                                                          )
                                                        }
                                                        className="px-1.5 py-0.5 bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] transition"
                                                        title={`Delete Receipt #${idx + 1}`}
                                                      >
                                                        ✕
                                                      </button>
                                                    )}
                                                  </div>
                                                ))}
                                              </div>
                                            )}

                                            {/* زر دائم لإضافة إيصالات إضافية لنفس الدفعة */}
                                            <label className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded font-bold text-[10px] inline-flex items-center gap-1 cursor-pointer transition">
                                              ➕{" "}
                                              {receiptUrls.length > 0
                                                ? "Add More Receipts"
                                                : "Add Receipt(s)"}
                                              <input
                                                type="file"
                                                multiple
                                                accept="image/*,.pdf"
                                                className="hidden"
                                                onChange={(e) => {
                                                  if (
                                                    e.target.files &&
                                                    e.target.files.length > 0 &&
                                                    row.paidRecord
                                                  ) {
                                                    handleAttachReceiptsToPayment(
                                                      row.paidRecord.id,
                                                      e.target.files,
                                                    );
                                                  }
                                                }}
                                              />
                                            </label>

                                            <button
                                              type="button"
                                              onClick={() =>
                                                row.paidRecord &&
                                                handleDeletePayment(
                                                  row.paidRecord.id,
                                                  row.paymentName,
                                                )
                                              }
                                              className="px-2 py-0.5 bg-red-100 hover:bg-red-600 text-red-700 hover:text-white rounded text-[10px] font-bold transition"
                                              title="Delete this payment"
                                            >
                                              🗑️ Delete Payment
                                            </button>
                                          </div>
                                        ) : (
                                          <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
                                            <button
                                              type="button"
                                              disabled={isSavingPayment}
                                              onClick={() =>
                                                handleMarkScheduledInstallmentPaid(
                                                  row.paymentName,
                                                  row.date,
                                                  numericAmount,
                                                )
                                              }
                                              className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px] transition"
                                            >
                                              ✓ Mark Paid
                                            </button>

                                            <label className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded font-bold text-[10px] cursor-pointer transition">
                                              📎 Pay + Receipt(s)
                                              <input
                                                type="file"
                                                multiple
                                                accept="image/*,.pdf"
                                                className="hidden"
                                                onChange={(e) => {
                                                  if (
                                                    e.target.files &&
                                                    e.target.files.length > 0
                                                  ) {
                                                    handleMarkScheduledInstallmentPaid(
                                                      row.paymentName,
                                                      row.date,
                                                      numericAmount,
                                                      e.target.files,
                                                    );
                                                  }
                                                }}
                                              />
                                            </label>
                                          </div>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        );
                      })()}
                    </div>

                    <div className="bg-slate-900 text-white p-5 rounded-xl border border-slate-700 shadow-md flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <h4 className="font-bold text-amber-400 text-sm">
                            ➕ Add Payment Entry
                          </h4>
                          {selectedScheduleSlot && (
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedScheduleSlot(null);
                                setNewPaymentAmount("");
                              }}
                              className="text-[10px] bg-slate-700 hover:bg-slate-600 text-slate-200 px-2 py-0.5 rounded font-bold transition"
                            >
                              Clear Selection
                            </button>
                          )}
                        </div>

                        <p className="text-[11px] text-slate-400 mb-4">
                          {selectedScheduleSlot?.paidRecordId ? (
                            <>
                              Updating & attaching to:{" "}
                              <span className="text-amber-300 font-extrabold underline">
                                {selectedScheduleSlot.paymentName}
                              </span>
                            </>
                          ) : (
                            <>
                              Next entry will save as:{" "}
                              <span className="text-emerald-300 font-extrabold underline">
                                {getTargetPaymentNameForForm()}
                              </span>
                            </>
                          )}
                        </p>

                        <form
                          onSubmit={handleAddPaymentSubmit}
                          className="space-y-4"
                        >
                          <div>
                            <label className="block text-[11px] font-bold text-slate-300 mb-1">
                              1. Date (Calendar) *
                            </label>
                            <input
                              type="date"
                              value={newPaymentDate}
                              onChange={(e) =>
                                setNewPaymentDate(e.target.value)
                              }
                              className="w-full p-2 bg-slate-800 border border-slate-600 rounded-lg text-xs text-white outline-none focus:ring-2 focus:ring-amber-500"
                              required
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-300 mb-1">
                              2. Amount (ETB) *
                            </label>
                            <input
                              type="number"
                              placeholder="e.g. 500000"
                              value={newPaymentAmount}
                              onChange={(e) =>
                                setNewPaymentAmount(e.target.value)
                              }
                              className="w-full p-2 bg-slate-800 border border-slate-600 rounded-lg text-xs text-white outline-none focus:ring-2 focus:ring-amber-500 font-bold text-emerald-400"
                              required
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-300 mb-1">
                              3. Receipt File(s) (Upload New or Select Existing)
                            </label>

                            <div className="mb-3">
                              <input
                                type="file"
                                multiple
                                accept="image/*,.pdf"
                                onChange={(e) => {
                                  setNewPaymentFiles(e.target.files);
                                  if (
                                    e.target.files &&
                                    e.target.files.length > 0
                                  ) {
                                    setSelectedExistingReceiptUrl("");
                                  }
                                }}
                                className="block w-full text-xs text-slate-300 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-indigo-600 file:text-white hover:file:bg-indigo-500 cursor-pointer bg-slate-800 border border-slate-700 rounded-lg"
                              />
                              {newPaymentFiles &&
                                newPaymentFiles.length > 0 && (
                                  <div className="flex items-center justify-between mt-1.5 text-[10px] text-emerald-400">
                                    <span className="truncate">
                                      ✓ Selected {newPaymentFiles.length}{" "}
                                      file(s):{" "}
                                      {Array.from(newPaymentFiles)
                                        .map((f) => f.name)
                                        .join(", ")}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => setNewPaymentFiles(null)}
                                      className="text-rose-400 hover:text-rose-300 font-bold ml-2"
                                    >
                                      Clear
                                    </button>
                                  </div>
                                )}
                            </div>

                            {selectedScheduleSlot &&
                              (() => {
                                const activePayment =
                                  selectedScheduleSlot.paidRecordId
                                    ? clientPayments.find(
                                        (p) =>
                                          p.id ===
                                          selectedScheduleSlot.paidRecordId,
                                      )
                                    : null;
                                const slotReceipts = parseReceiptUrls(
                                  activePayment?.receipt_url,
                                );

                                return (
                                  <div className="mb-3 p-3 bg-indigo-950/60 border border-indigo-500/40 rounded-lg space-y-2">
                                    <div className="flex items-center justify-between">
                                      <span className="text-[11px] font-bold text-indigo-300">
                                        🧾 Receipts on{" "}
                                        {selectedScheduleSlot.paymentName} (
                                        {slotReceipts.length})
                                      </span>
                                    </div>

                                    {slotReceipts.length === 0 ? (
                                      <p className="text-[11px] text-slate-400 italic">
                                        No receipts attached to this payment
                                        yet.
                                      </p>
                                    ) : (
                                      <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                                        {slotReceipts.map((url, idx) => (
                                          <div
                                            key={idx}
                                            className="flex items-center justify-between gap-2 bg-slate-900/90 border border-slate-700 px-2.5 py-1.5 rounded text-xs"
                                          >
                                            <a
                                              href={url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              className="text-indigo-300 hover:text-indigo-200 font-semibold truncate underline"
                                            >
                                              📄 Receipt #{idx + 1}
                                            </a>

                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleRemoveReceiptFromPayment(
                                                  activePayment!.id,
                                                  url,
                                                )
                                              }
                                              className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white rounded text-[10px] font-bold shrink-0 transition"
                                              title="Delete this receipt"
                                            >
                                              🗑️ Delete
                                            </button>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}

                            {(() => {
                              const existingReceipts = getAllReceiptFiles(
                                selectedClientForPayment,
                              );

                              if (existingReceipts.length > 0) {
                                return (
                                  <div className="p-3 bg-slate-800 border border-slate-700 rounded-lg space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                      <p className="text-[11px] text-emerald-400 font-bold">
                                        📄 Receipts Available in Database:
                                      </p>
                                      <span className="text-[10px] text-slate-400">
                                        Click to select
                                      </span>
                                    </div>

                                    <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto pr-1">
                                      {existingReceipts.map((rf, idx) => {
                                        const isSelected =
                                          (!newPaymentFiles ||
                                            newPaymentFiles.length === 0) &&
                                          selectedExistingReceiptUrl === rf.url;
                                        const usedInPayment =
                                          clientPayments.find((p) =>
                                            parseReceiptUrls(
                                              p.receipt_url,
                                            ).includes(rf.url),
                                          );

                                        return (
                                          <div
                                            key={idx}
                                            onClick={() => {
                                              if (isSelected) {
                                                setSelectedExistingReceiptUrl(
                                                  "",
                                                );
                                              } else {
                                                setSelectedExistingReceiptUrl(
                                                  rf.url,
                                                );
                                                setNewPaymentFiles(null);
                                              }
                                            }}
                                            className={`flex items-center justify-between gap-2 p-2 rounded border text-xs cursor-pointer transition ${
                                              isSelected
                                                ? "bg-emerald-950/60 border-emerald-400 ring-1 ring-emerald-400"
                                                : "bg-slate-900 border-slate-700 hover:border-slate-500"
                                            }`}
                                          >
                                            <div className="flex items-center gap-2 min-w-0">
                                              <input
                                                type="radio"
                                                name="selectedExistingReceipt"
                                                checked={isSelected}
                                                onChange={() => {
                                                  setSelectedExistingReceiptUrl(
                                                    rf.url,
                                                  );
                                                  setNewPaymentFiles(null);
                                                }}
                                                onClick={(e) =>
                                                  e.stopPropagation()
                                                }
                                                className="accent-emerald-500 cursor-pointer shrink-0"
                                              />
                                              <div className="min-w-0">
                                                <span
                                                  className={`block font-medium truncate ${
                                                    isSelected
                                                      ? "text-emerald-300 font-bold"
                                                      : "text-slate-300"
                                                  }`}
                                                >
                                                  {rf.label}
                                                </span>
                                                {usedInPayment && (
                                                  <span className="text-[9px] text-amber-300 font-semibold">
                                                    Used in{" "}
                                                    {usedInPayment.payment_name}
                                                  </span>
                                                )}
                                              </div>
                                            </div>

                                            <a
                                              href={rf.url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              onClick={(e) =>
                                                e.stopPropagation()
                                              }
                                              className="px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] rounded transition whitespace-nowrap shrink-0"
                                            >
                                              View Receipt
                                            </a>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              }

                              return (
                                <div className="p-3 bg-slate-800 border border-slate-700 rounded-lg text-slate-400 text-xs italic">
                                  ⚠️ No existing receipt files found in the
                                  database for this client.
                                </div>
                              );
                            })()}
                          </div>

                          <button
                            type="submit"
                            disabled={isSavingPayment}
                            className={`w-full mt-2 font-extrabold py-2.5 rounded-lg text-xs transition shadow-md flex items-center justify-center gap-2 text-white ${
                              selectedScheduleSlot?.paidRecordId
                                ? "bg-amber-600 hover:bg-amber-500"
                                : "bg-emerald-600 hover:bg-emerald-500"
                            }`}
                          >
                            {isSavingPayment
                              ? "⏳ Saving..."
                              : selectedScheduleSlot?.paidRecordId
                                ? `Update & Attach to ${selectedScheduleSlot.paymentName}`
                                : `Save as ${getTargetPaymentNameForForm()}`}
                          </button>
                        </form>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-100 p-4 border-t border-slate-200 flex justify-end">
                  <button
                    onClick={() => setSelectedClientForPayment(null)}
                    className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-lg transition"
                  >
                    Close Manager
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* TAB 3: MARKETERS & CLIENTS */}
      {activeTab === "clients" && (
        <div className="bg-white p-6 rounded-xl shadow-md border border-gray-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-gray-800">
                👥 Marketer Registered Clients
              </h2>
              <p className="text-xs text-gray-500">
                Search, filter by marketer or lead status, approve qualification
                requests and view receipt/CPO files
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 bg-gray-50 p-3 rounded-xl border border-gray-300">
              <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-gray-300 focus-within:ring-2 focus-within:ring-blue-500">
                <span className="text-gray-400 text-xs">🔍</span>
                <input
                  type="text"
                  placeholder="Search client, phone, project..."
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  className="bg-transparent text-xs outline-none w-40 sm:w-48 text-gray-800"
                />
                {clientSearch && (
                  <button
                    onClick={() => setClientSearch("")}
                    className="text-xs text-gray-400 hover:text-gray-600 font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={selectedMarketerFilter}
                  onChange={(e) => setSelectedMarketerFilter(e.target.value)}
                  className="p-1.5 bg-white border border-gray-300 font-bold text-gray-800 text-xs rounded-lg outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="all">
                    -- All Marketers ({marketerClients.length}) --
                  </option>
                  {marketerOptions.map((name) => {
                    const count = marketerClients.filter(
                      (c) => (c.marketer_name || c.marketerName) === name,
                    ).length;
                    return (
                      <option key={name} value={name}>
                        👤 {name} ({count})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={clientStatusFilter}
                  onChange={(e) => setClientStatusFilter(e.target.value)}
                  className="p-1.5 bg-white border border-gray-300 font-semibold text-gray-800 text-xs rounded-lg outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
                >
                  <option value="all">All Statuses</option>
                  <option value="Request for Qualification">
                    Request for Qualification
                  </option>
                  <option value="Qualified">Qualified</option>
                  <option value="New">New</option>
                  <option value="Negotiation">Negotiation</option>
                  <option value="Reserved">Reserved</option>
                  <option value="Closed">Closed</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              <button
                onClick={fetchMarketerClients}
                className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 border border-gray-300 rounded-lg text-xs font-bold text-gray-700 transition flex items-center gap-1"
              >
                🔄 Refresh
              </button>

              {(clientSearch ||
                selectedMarketerFilter !== "all" ||
                clientStatusFilter !== "all") && (
                <button
                  onClick={() => {
                    setClientSearch("");
                    setSelectedMarketerFilter("all");
                    setClientStatusFilter("all");
                  }}
                  className="px-2 py-1 bg-red-100 hover:bg-red-200 text-red-700 font-bold text-xs rounded-lg transition"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border border-gray-200">
              <thead className="bg-gray-100 text-gray-700 uppercase font-bold select-none">
                <tr>
                  <th
                    onClick={() => handleClientSortToggle("marketer_name")}
                    className="p-3 border cursor-pointer hover:bg-gray-200 transition"
                  >
                    Marketer Name{" "}
                    {clientSortField === "marketer_name"
                      ? clientSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                  <th className="p-3 border">Marketer Type</th>
                  <th
                    onClick={() => handleClientSortToggle("name")}
                    className="p-3 border cursor-pointer hover:bg-gray-200 transition"
                  >
                    Client Name{" "}
                    {clientSortField === "name"
                      ? clientSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                  <th className="p-3 border">Phone</th>
                  <th className="p-3 border">Project Name</th>
                  <th className="p-3 border min-w-[150px]">Unit / Details</th>
                  <th className="p-3 border">Source</th>
                  <th className="p-3 border">Status & Actions</th>
                  <th className="p-3 border text-center">Receipt File</th>
                  <th className="p-3 border text-center">CPO Document</th>
                  <th
                    onClick={() => handleClientSortToggle("total_payment")}
                    className="p-3 border cursor-pointer hover:bg-gray-200 transition"
                  >
                    Negotiation Details{" "}
                    {clientSortField === "total_payment"
                      ? clientSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                  <th
                    onClick={() => handleClientSortToggle("created_at")}
                    className="p-3 border cursor-pointer hover:bg-gray-200 transition"
                  >
                    Date & Time{" "}
                    {clientSortField === "created_at"
                      ? clientSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSortedClients.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="p-6 text-center text-gray-500 font-semibold"
                    >
                      No clients found matching current filter/search criteria.
                    </td>
                  </tr>
                ) : (
                  filteredAndSortedClients.map((client) => {
                    const receiptFiles = getAllReceiptFiles(client);
                    const cpoUrl = getCpoUrl(client);
                    const rawStatus = client.status || "Reserved";
                    const currentStatus = rawStatus.toLowerCase();
                    const isClosed = currentStatus === "closed";
                    const isRequestForQual =
                      currentStatus === "request for qualification";

                    return (
                      <tr
                        key={client.id}
                        className="border-b hover:bg-gray-50 group"
                      >
                        <td className="p-3 border font-bold text-blue-800">
                          {client.marketer_name ||
                            client.marketerName ||
                            "Unknown"}
                        </td>
                        <td className="p-3 border">
                          <span className="bg-blue-50 text-blue-700 font-bold px-2 py-0.5 rounded text-[10px] border border-blue-200">
                            {client.marketer_type ||
                              client.marketerType ||
                              "Standard"}
                          </span>
                        </td>
                        <td className="p-3 border font-semibold">
                          {client.name || client.client_name}
                        </td>
                        <td className="p-3 border">{client.phone}</td>
                        <td className="p-3 border font-semibold text-gray-800">
                          {getProjectName(client)}
                        </td>

                        <td className="p-3 border font-medium text-amber-900">
                          <div>
                            {client.apartment_id || client.apartmentId || "-"}
                          </div>
                          {(client.site_visit || client.office_visit) && (
                            <div className="flex flex-col gap-1.5 mt-2">
                              {client.site_visit && (
                                <span className="w-fit text-[9px] bg-blue-50 text-blue-700 border border-blue-200 px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                                  📍 Site Visit{" "}
                                  {client.site_visit_date
                                    ? `(${client.site_visit_date})`
                                    : ""}
                                </span>
                              )}
                              {client.office_visit && (
                                <span className="w-fit text-[9px] bg-purple-50 text-purple-700 border border-purple-200 px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                                  🏢 Office Visit{" "}
                                  {client.office_visit_date
                                    ? `(${client.office_visit_date})`
                                    : ""}
                                </span>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="p-3 border">
                          <span className="bg-purple-100 text-purple-800 font-bold px-2 py-0.5 rounded text-[10px]">
                            {client.source || client.lead_source || "Direct"}
                          </span>
                        </td>

                        <td className="p-3 border">
                          <div className="flex flex-col items-start gap-1.5">
                            <span
                              className={`font-bold px-2.5 py-1 rounded-full text-[10px] uppercase ${
                                isClosed
                                  ? "bg-slate-800 text-white font-extrabold"
                                  : client.status === "Qualified"
                                    ? "bg-emerald-100 text-emerald-800 font-extrabold"
                                    : client.status === "Rejected"
                                      ? "bg-red-100 text-red-800"
                                      : "bg-blue-100 text-blue-800"
                              }`}
                            >
                              {client.status || "Reserved"}
                            </span>

                            {isRequestForQual && (
                              <div className="flex items-center gap-1 mt-1">
                                <button
                                  onClick={() =>
                                    handleUpdateClientStatus(
                                      client.id,
                                      "Qualified",
                                    )
                                  }
                                  title="Approve Client"
                                  className="px-2.5 py-1 rounded font-bold text-[10px] shadow-sm transition bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  onClick={() =>
                                    handleUpdateClientStatus(
                                      client.id,
                                      "Rejected",
                                    )
                                  }
                                  title="Reject Client"
                                  className="px-2.5 py-1 rounded font-bold text-[10px] shadow-sm transition bg-red-600 hover:bg-red-700 text-white cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            )}
                          </div>
                        </td>

                        <td className="p-3 border text-center">
                          {receiptFiles.length > 0 ? (
                            <div className="flex flex-col items-center gap-2">
                              {receiptFiles.map((rf, idx) => (
                                <a
                                  key={idx}
                                  href={rf.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-md font-bold text-[10px] shadow-sm transition whitespace-nowrap"
                                >
                                  📄 {rf.label}
                                </a>
                              ))}

                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold uppercase ${
                                  client.receipt_status === "approved"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : client.receipt_status === "rejected"
                                      ? "bg-red-100 text-red-800"
                                      : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {client.receipt_status || "Pending"}
                              </span>

                              {(!client.receipt_status ||
                                client.receipt_status === "pending") && (
                                <div className="flex items-center gap-1 mt-1">
                                  <button
                                    onClick={() =>
                                      handleUpdateReceiptStatus(
                                        client.id,
                                        "approved",
                                      )
                                    }
                                    title="Approve the receipt"
                                    className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-bold text-[10px] transition"
                                  >
                                    Approve
                                  </button>
                                  <button
                                    onClick={() =>
                                      handleUpdateReceiptStatus(
                                        client.id,
                                        "rejected",
                                      )
                                    }
                                    title="Reject the receipt"
                                    className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded font-bold text-[10px] transition"
                                  >
                                    Reject
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-400 italic text-[11px]">
                              There is no receipt
                            </span>
                          )}
                        </td>

                        <td className="p-3 border text-center">
                          {cpoUrl ? (
                            <a
                              href={cpoUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-md font-bold text-[10px] shadow-sm transition"
                            >
                              📜 View CPO
                            </a>
                          ) : (
                            <span className="text-gray-400 italic text-[11px]">
                              —
                            </span>
                          )}
                        </td>

                        <td className="p-3 border">
                          {client.total_payment ||
                          client.installment_plan ||
                          client.memo ? (
                            <div className="bg-slate-50 p-2 rounded border border-slate-200 space-y-1 min-w-[170px] text-[11px]">
                              {client.total_payment && (
                                <div className="font-semibold text-slate-800">
                                  💵 Total:{" "}
                                  <span className="text-emerald-600">
                                    {Number(
                                      client.total_payment,
                                    ).toLocaleString()}{" "}
                                    ETB
                                  </span>
                                </div>
                              )}
                              {client.installment_plan && (
                                <div className="text-slate-600">
                                  📅 Plan:{" "}
                                  <span className="font-medium text-slate-700">
                                    {client.installment_plan}
                                  </span>
                                </div>
                              )}
                              {client.memo && (
                                <div
                                  className="text-slate-500 italic truncate max-w-[200px]"
                                  title={client.memo}
                                >
                                  📝 {client.memo}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="text-gray-400 italic">—</span>
                          )}
                        </td>

                        <td className="p-3 pr-9 border text-gray-500 whitespace-nowrap relative">
                          {client.created_at
                            ? new Date(client.created_at).toLocaleString(
                                "en-US",
                                {
                                  year: "numeric",
                                  month: "numeric",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  hour12: true,
                                },
                              )
                            : "-"}

                          <button
                            type="button"
                            onClick={() =>
                              handleDeleteClient(
                                client.id,
                                client.name ||
                                  client.client_name ||
                                  "this client",
                              )
                            }
                            className="text-red-600 hover:text-white hover:bg-red-600 font-bold px-1.5 py-0.5 rounded transition opacity-0 group-hover:opacity-100 absolute right-2 top-1/2 -translate-y-1/2"
                            title="Delete this client"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MARKETERS & APPROVALS */}
      {activeTab === "marketers" && (
        <div className="bg-white p-6 rounded-xl shadow-md border border-gray-200">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="text-lg font-bold text-gray-800">
                🔑 Marketer Registration Approvals
              </h2>
              <p className="text-xs text-gray-500">
                Search, filter, and manage marketer account requests
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 bg-gray-50 px-3 py-1.5 rounded-lg border border-gray-300 focus-within:ring-2 focus-within:ring-blue-500">
                <span className="text-gray-400 text-xs">🔍</span>
                <input
                  type="text"
                  placeholder="Search name, email, phone..."
                  value={marketerSearch}
                  onChange={(e) => setMarketerSearch(e.target.value)}
                  className="bg-transparent text-xs outline-none w-40 sm:w-48 text-gray-800"
                />
                {marketerSearch && (
                  <button
                    onClick={() => setMarketerSearch("")}
                    className="text-xs text-gray-400 hover:text-gray-600 font-bold"
                  >
                    ✕
                  </button>
                )}
              </div>

              <select
                value={marketerStatusFilter}
                onChange={(e) => setMarketerStatusFilter(e.target.value)}
                className="p-2 bg-gray-50 border border-gray-300 font-semibold text-gray-800 text-xs rounded-lg outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="all">All Approval Statuses</option>
                <option value="pending">⏳ Pending</option>
                <option value="approved">✅ Approved</option>
                <option value="rejected">❌ Rejected</option>
              </select>

              <button
                onClick={fetchMarketerAccounts}
                className="px-3 py-2 bg-gray-100 hover:bg-gray-200 border rounded-lg text-xs font-bold text-gray-700 transition"
              >
                🔄 Refresh
              </button>
            </div>
          </div>

          {marketersFetchError && (
            <div className="mb-4 p-3 bg-red-50 border border-red-300 text-red-800 text-xs rounded">
              ⚠️ <strong>Error Loading Data from Supabase:</strong>{" "}
              {marketersFetchError}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left border border-gray-200">
              <thead className="bg-gray-800 text-white uppercase font-bold select-none">
                <tr>
                  <th
                    onClick={() => handleMarketerSortToggle("name")}
                    className="p-3 border cursor-pointer hover:bg-gray-700 transition"
                  >
                    Marketer Name{" "}
                    {marketerSortField === "name"
                      ? marketerSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                  <th className="p-3 border">Marketer Type</th>
                  <th
                    onClick={() => handleMarketerSortToggle("email")}
                    className="p-3 border cursor-pointer hover:bg-gray-700 transition"
                  >
                    Email{" "}
                    {marketerSortField === "email"
                      ? marketerSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                  <th className="p-3 border">Phone</th>
                  <th
                    onClick={() => handleMarketerSortToggle("status")}
                    className="p-3 border cursor-pointer hover:bg-gray-700 transition"
                  >
                    Status{" "}
                    {marketerSortField === "status"
                      ? marketerSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                  <th
                    onClick={() => handleMarketerSortToggle("created_at")}
                    className="p-3 border cursor-pointer hover:bg-gray-700 transition"
                  >
                    Created At{" "}
                    {marketerSortField === "created_at"
                      ? marketerSortOrder === "asc"
                        ? "▲"
                        : "▼"
                      : "⇅"}
                  </th>
                  <th className="p-3 border text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAndSortedMarketers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="p-4 text-center text-gray-500 font-semibold"
                    >
                      No marketer accounts found matching criteria.
                    </td>
                  </tr>
                ) : (
                  filteredAndSortedMarketers.map((marketer) => {
                    const status = marketer.status || "pending";
                    return (
                      <tr
                        key={marketer.id}
                        className="border-b hover:bg-gray-50"
                      >
                        <td className="p-3 border font-bold text-gray-800">
                          {marketer.name || "Unnamed"}
                        </td>
                        <td className="p-3 border">
                          <span className="bg-indigo-50 text-indigo-700 font-bold px-2 py-0.5 rounded text-[10px] border border-indigo-200">
                            {marketer.marketer_type ||
                              marketer.role ||
                              "Broker / Agent"}
                          </span>
                        </td>
                        <td className="p-3 border text-gray-600">
                          {marketer.email}
                        </td>
                        <td className="p-3 border">{marketer.phone || "-"}</td>
                        <td className="p-3 border">
                          <span
                            className={`px-2 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                              status === "approved"
                                ? "bg-emerald-100 text-emerald-800"
                                : status === "rejected"
                                  ? "bg-red-100 text-red-800"
                                  : "bg-amber-100 text-amber-800 animate-pulse"
                            }`}
                          >
                            {status === "approved" && "✅ Approved"}
                            {status === "rejected" && "❌ Rejected"}
                            {status === "pending" && "⏳ Pending Approval"}
                          </span>
                        </td>
                        <td className="p-3 border text-gray-500 whitespace-nowrap">
                          {marketer.created_at
                            ? new Date(marketer.created_at).toLocaleDateString(
                                "en-US",
                              )
                            : "-"}
                        </td>
                        <td className="p-3 border text-center">
                          <div className="flex items-center justify-center gap-2">
                            <button
                              onClick={() =>
                                handleUpdateMarketerStatus(
                                  marketer.id,
                                  "approved",
                                )
                              }
                              disabled={status === "approved"}
                              className={`px-3 py-1 rounded text-xs font-bold transition ${
                                status === "approved"
                                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                                  : "bg-emerald-600 hover:bg-emerald-700 text-white"
                              }`}
                            >
                              Approve
                            </button>
                            <button
                              onClick={() =>
                                handleUpdateMarketerStatus(
                                  marketer.id,
                                  "rejected",
                                )
                              }
                              disabled={status === "rejected"}
                              className={`px-3 py-1 rounded text-xs font-bold transition ${
                                status === "rejected"
                                  ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                                  : "bg-red-600 hover:bg-red-700 text-white"
                              }`}
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminDashboardd;