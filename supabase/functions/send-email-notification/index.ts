import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { renderBabyBitesEmail } from "../_shared/emailTemplates.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface EmailPayload {
  to: string;
  subject: string;
  title?: string;
  message?: string;
  babyName?: string;
  template?: "welcome" | "meal_reminder" | "community_reply" | "milestone";
  actionUrl?: string;
  actionText?: string;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    if (!resendApiKey) {
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY not configured in Supabase Secrets" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1. Strict Security Authentication Check
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing Authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Allow service role key directly or verify authenticated user JWT
    const isServiceRole = authHeader.includes(serviceRoleKey);
    if (!isServiceRole) {
      const userClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error: authErr } = await userClient.auth.getUser();
      if (authErr || !user) {
        return new Response(
          JSON.stringify({ error: "Unauthorized access: valid session required" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "BabyBites <access@app.babybites.space>";
    const body: EmailPayload = await req.json();

    const {
      to,
      subject,
      title = "Hello from BabyBites!",
      message = "Here is an update on your baby's feeding journey.",
      babyName = "your baby",
      actionUrl = "https://app.babybites.space",
      actionText = "Open BabyBites",
    } = body;

    // Validate email address
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!to || !emailRegex.test(to.trim())) {
      return new Response(
        JSON.stringify({ error: "Valid recipient email ('to') is required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (!subject || subject.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "Email subject is required." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Botanical HTML email template
    const html = renderBabyBitesEmail({
      preheader: title,
      eyebrow: "BabyBites Update",
      headline: title,
      introHtml: message,
      callout: {
        title: `🌱 Personalized for ${babyName}`,
        bodyHtml: "Every bite counts toward healthy, happy eating habits!",
        tone: "botanical",
      },
      cta: {
        label: actionText,
        url: actionUrl,
      },
      footerNote: "You are receiving this because you are part of BabyBites.",
    });

    const recipientEmail = to.trim().toLowerCase();
    const ADMIN_CC_EMAIL = "savide242@gmail.com";

    const resendResponse = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [recipientEmail],
        ...(recipientEmail !== ADMIN_CC_EMAIL ? { cc: [ADMIN_CC_EMAIL] } : {}),
        subject: subject.trim(),
        html: html,
      }),
    });

    const data = await resendResponse.json();

    if (!resendResponse.ok) {
      console.error("Resend API error:", data);
      return new Response(
        JSON.stringify({ error: data.message || "Failed to dispatch email" }),
        { status: resendResponse.status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ success: true, id: data.id }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("send-email-notification error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
