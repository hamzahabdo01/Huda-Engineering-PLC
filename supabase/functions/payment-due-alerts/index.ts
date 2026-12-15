import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

function getOrdinalPaymentName(index: number): string {
  const suffixes = ["th", "st", "nd", "rd"];
  const v = index % 100;
  return `${index}${suffixes[(v - 20) % 10] || suffixes[v] || suffixes[0]} Payment`;
}

function addMonthsToDateString(dateStr: string, monthsToAdd: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const targetMonthIndex = month - 1 + monthsToAdd;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const maxDay = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, maxDay);
  return `${targetYear}-${String(normalizedMonth + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

function getDatePlusDaysUTC(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().split("T")[0];
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const resendApiKey = Deno.env.get("ADMIN_ALERT_KAY");
    const adminAlertEmail = Deno.env.get("ADMIN_ALERT_EMAIL");
    const fromEmail =
      Deno.env.get("RESEND_FROM_EMAIL") || "onboarding@resend.dev";
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    if (!resendApiKey || !adminAlertEmail) {
      return new Response(
        JSON.stringify({
          error: "Missing RESEND_API_KEY or ADMIN_ALERT_EMAIL",
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey);
    const targetDueDate = getDatePlusDaysUTC(7); // Due in 7 days

    const [
      { data: leads, error: leadsErr },
      { data: payments, error: payErr },
      { data: projects },
    ] = await Promise.all([
      supabase.from("leads").select("*").not("installment_plan", "is", null),
      supabase.from("payments").select("*"),
      supabase.from("projects").select("id, name, title"),
    ]);

    if (leadsErr) throw leadsErr;
    if (payErr) throw payErr;

    const projectMap = new Map<string, string>();
    (projects || []).forEach((p: any) => {
      projectMap.set(p.id, p.name || p.title || "Untitled Project");
    });

    const paymentsByLead = new Map<string, any[]>();
    (payments || []).forEach((pay: any) => {
      const list = paymentsByLead.get(pay.lead_id) || [];
      list.push(pay);
      paymentsByLead.set(pay.lead_id, list);
    });

    const dueInSevenDays: {
      clientName: string;
      phone: string;
      marketerName: string;
      projectName: string;
      unit: string;
      installmentName: string;
      dueDate: string;
      estimatedAmount: number;
    }[] = [];

    for (const lead of leads || []) {
      const planStr: string = lead.installment_plan || "";
      const startMatch = planStr.match(/Start:\s*(\d{4}-\d{2}-\d{2})/i);
      const intervalMatch = planStr.match(/Every\s+(\d+)\s+Month/i);
      const yearsMatch = planStr.match(/\((\d+)\s+Years?/i);
      const countMatch = planStr.match(/(\d+)\s+Installments?/i);

      if (!startMatch || !intervalMatch) continue;

      const startDate = startMatch[1];
      const intervalMonths = Math.max(1, Number(intervalMatch[1]) || 1);
      const years = yearsMatch ? Math.max(1, Number(yearsMatch[1]) || 2) : 2;
      const count = countMatch
        ? Math.max(1, Number(countMatch[1]) || 1)
        : Math.max(1, Math.floor((years * 12) / intervalMonths));

      const leadPayments = paymentsByLead.get(lead.id) || [];
      const paidNames = new Set(
        leadPayments.map((p) => (p.payment_name || "").toLowerCase().trim()),
      );

      const totalVal = Number(lead.total_payment) || 0;
      const downVal = Number(lead.down_payment) || 0;
      const savedSum = leadPayments.reduce(
        (acc, p) => acc + (Number(p.amount) || 0),
        0,
      );
      const estimatedPerInstallment = Math.max(
        0,
        Math.round((totalVal - downVal - savedSum) / count),
      );

      for (let i = 1; i <= count; i++) {
        const dueDate = addMonthsToDateString(
          startDate,
          (i - 1) * intervalMonths,
        );
        const installmentName = getOrdinalPaymentName(i);
        const isPaid = paidNames.has(installmentName.toLowerCase());

        if (!isPaid && dueDate === targetDueDate) {
          dueInSevenDays.push({
            clientName: lead.name || lead.client_name || "Unknown Client",
            phone: lead.phone || "-",
            marketerName: lead.marketer_name || "-",
            projectName:
              (lead.project_id && projectMap.get(lead.project_id)) || "-",
            unit: lead.apartment_id || "-",
            installmentName,
            dueDate,
            estimatedAmount: estimatedPerInstallment,
          });
        }
      }
    }

    if (dueInSevenDays.length === 0) {
      return new Response(
        JSON.stringify({
          message: "No unpaid installments due in 7 days",
          targetDueDate,
          count: 0,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const rowsHtml = dueInSevenDays
      .map(
        (item) => `
          <tr>
            <td style="padding:8px;border:1px solid #ddd;">${item.clientName} (${item.phone})</td>
            <td style="padding:8px;border:1px solid #ddd;">${item.projectName} - ${item.unit}</td>
            <td style="padding:8px;border:1px solid #ddd;">${item.installmentName}</td>
            <td style="padding:8px;border:1px solid #ddd;">${item.dueDate}</td>
            <td style="padding:8px;border:1px solid #ddd;">~${item.estimatedAmount.toLocaleString()} ETB</td>
            <td style="padding:8px;border:1px solid #ddd;">${item.marketerName}</td>
          </tr>`,
      )
      .join("");

    const emailHtml = `
      <div style="font-family:Arial,sans-serif;color:#111;">
        <h2>⏰ Installment Due in 7 Days (${targetDueDate})</h2>
        <p>The following progressive installments are unpaid and due in 7 days:</p>
        <table style="border-collapse:collapse;width:100%;font-size:13px;">
          <thead>
            <tr style="background:#0f172a;color:#fff;text-align:left;">
              <th style="padding:8px;border:1px solid #ddd;">Client</th>
              <th style="padding:8px;border:1px solid #ddd;">Project & Unit</th>
              <th style="padding:8px;border:1px solid #ddd;">Installment</th>
              <th style="padding:8px;border:1px solid #ddd;">Due Date</th>
              <th style="padding:8px;border:1px solid #ddd;">Est. Amount</th>
              <th style="padding:8px;border:1px solid #ddd;">Marketer</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;

    const resendRes = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [adminAlertEmail],
        subject: `7-Day Payment Due Alert (${dueInSevenDays.length} Installment${dueInSevenDays.length > 1 ? "s" : ""}) - Due ${targetDueDate}`,
        html: emailHtml,
      }),
    });

    const resendJson = await resendRes.json();
    if (!resendRes.ok) {
      throw new Error(`Resend API error: ${JSON.stringify(resendJson)}`);
    }

    return new Response(
      JSON.stringify({
        success: true,
        targetDueDate,
        alertsSent: dueInSevenDays.length,
        resendId: resendJson.id,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err: any) {
    console.error("payment-due-alerts error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Unexpected error" }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
