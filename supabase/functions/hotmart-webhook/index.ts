import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { renderBabyBitesEmail } from "../_shared/emailTemplates.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-hotmart-hottok",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Generates a memorable, secure temporary password (e.g. Baby#9k4M2)
function generateTemporaryPassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  let randomPart = "";
  for (let i = 0; i < 6; i++) {
    randomPart += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `Baby#${randomPart}`;
}

// Single Lifetime Access plan ($39.99 one-time payment — no recurring subscriptions)
function detectPlanDetails(_body: any): {
  planType: "lifetime";
  planName: string;
  priceFormatted: string;
} {
  return {
    planType: "lifetime",
    planName: "Lifetime VIP Access ($39.99 One-Time)",
    priceFormatted: "$39.99 (Lifetime)",
  };
}

// Find user by email across all pages
async function findUserByEmail(supabaseAdmin: any, email: string) {
  let page = 1;
  const target = email.toLowerCase().trim();
  while (true) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({ page, perPage: 100 });
    if (error || !data?.users || data.users.length === 0) break;
    const match = data.users.find((u: any) => u.email?.toLowerCase().trim() === target);
    if (match) return match;
    if (data.users.length < 100) break;
    page++;
    if (page > 50) break;
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed. Hotmart webhooks must be POST." }),
      { status: 405, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }

  try {
    // 1. Parse body (supports JSON and application/x-www-form-urlencoded)
    let body: any = {};
    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
      body = await req.json();
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const formData = await req.formData();
      body = Object.fromEntries(formData.entries());
    } else {
      const rawText = await req.text();
      try {
        body = JSON.parse(rawText);
      } catch {
        const params = new URLSearchParams(rawText);
        body = Object.fromEntries(params.entries());
      }
    }

    console.log("📥 Hotmart Webhook Received:", JSON.stringify(body, null, 2));

    // 2. Hottok verification (Strict security check)
    const expectedHottok = Deno.env.get("HOTMART_HOTTOK")?.trim();
    const receivedHottok = (
      req.headers.get("x-hotmart-hottok") ||
      body.hottok ||
      body.data?.hottok ||
      ""
    ).toString().trim();

    if (expectedHottok) {
      if (!receivedHottok || expectedHottok !== receivedHottok) {
        console.warn("❌ Hotmart webhook unauthorized: Token missing or mismatch");
        return new Response(
          JSON.stringify({ error: "Unauthorized: Invalid or missing Hotmart security token" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // 3. Extract event type and status
    const event = (body.event || body.status || "").toString().toUpperCase();
    const purchaseStatus = (
      body.data?.purchase?.status ||
      body.purchase?.status ||
      body.status ||
      ""
    ).toString().toUpperCase();

    // 4. Extract Buyer Details
    const rawEmail =
      body.data?.buyer?.email ||
      body.buyer?.email ||
      body.email ||
      body.buyer_email ||
      "";

    const rawName =
      body.data?.buyer?.name ||
      body.buyer?.name ||
      body.name ||
      body.first_name ||
      "Loving Mother";

    const transactionId =
      body.data?.purchase?.transaction ||
      body.purchase?.transaction ||
      body.transaction ||
      body.order_id ||
      `HM-${Date.now()}`;

    const cleanEmail = rawEmail.toString().trim().toLowerCase();
    const cleanName = rawName.toString().trim();

    if (!cleanEmail || !cleanEmail.includes("@")) {
      console.warn("⚠️ Webhook missing valid buyer email. Payload was:", body);
      return new Response(
        JSON.stringify({ error: "Buyer email is missing or invalid in webhook payload" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 5. Initialize Supabase Admin Client
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured");
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });

    // 6. Handle Refund / Chargeback / Canceled Purchase Events (Revoke Lifetime Access)
    const isRefundOrRevoked =
      event.includes("REFUND") ||
      event.includes("CHARGEBACK") ||
      event.includes("CANCEL") ||
      purchaseStatus.includes("REFUND") ||
      purchaseStatus.includes("CHARGEBACK") ||
      purchaseStatus.includes("CANCELED") ||
      purchaseStatus.includes("CANCELLED");

    if (isRefundOrRevoked) {
      console.log(`🔒 Revoking access for ${cleanEmail} due to event: ${event || purchaseStatus}`);

      const existingUser = await findUserByEmail(supabaseAdmin, cleanEmail);

      if (existingUser) {
        await supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
          user_metadata: {
            ...(existingUser.user_metadata || {}),
            subscription_status: "refunded",
            subscription_lock_reason: event || purchaseStatus || "purchase_refunded",
            locked_at: new Date().toISOString(),
          },
        });

        await supabaseAdmin.from("profiles").update({
          is_banned: true,
          banned_reason: "purchase_refunded",
          subscription_plan: "refunded",
          subscription_expires_at: new Date().toISOString(),
          is_vip: false,
          updated_at: new Date().toISOString(),
        }).eq("id", existingUser.id);

        try {
          await supabaseAdmin.from("activity_logs").insert({
            user_id: existingUser.id,
            action_type: "hotmart_refund",
            action_details: {
              email: cleanEmail,
              event: event || purchaseStatus || "refunded",
              reason: "Purchase refunded, canceled, or chargeback in Hotmart",
            },
          });
        } catch { /* silent */ }

        console.log(`✅ Access revoked for ${cleanEmail} following refund/cancellation.`);
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: "Access revoked due to refund or cancellation",
          email: cleanEmail,
          status: "refunded",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 6.5. Strict Verification: ONLY GRANT ACCESS IF PAYMENT IS ACTUALLY APPROVED / COMPLETE
    // Hotmart sends events like CART_ABANDONMENT, PURCHASE_BILLET_PRINTED, etc. when NO money was paid!
    const isApprovedPurchase =
      event === "PURCHASE_APPROVED" ||
      event === "PURCHASE_COMPLETE" ||
      event === "APPROVED" ||
      event === "COMPLETE" ||
      purchaseStatus === "APPROVED" ||
      purchaseStatus === "COMPLETE";

    if (!isApprovedPurchase) {
      console.log(`ℹ️ Hotmart non-approved event received (ignored, NO access granted): event="${event}", status="${purchaseStatus}", email="${cleanEmail}"`);
      return new Response(
        JSON.stringify({
          success: true,
          message: `Notification acknowledged, but access NOT granted because payment is not approved (event: ${event || "N/A"}, status: ${purchaseStatus || "N/A"})`,
          email: cleanEmail,
          granted: false,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 7. Approved One-Time Purchase: Grant Permanent Lifetime Access ($39.99)
    const planInfo = detectPlanDetails(body);
    const expiresAt: string | null = null;

    console.log(`🌟 Activating LIFETIME VIP Access ($39.99 one-time) for ${cleanEmail}. No expiration.`);

    // 8. Generate temporary password for initial purchase
    const tempPassword = generateTemporaryPassword();
    let targetUserId = "";
    let isNewUser = false;

    // Check if user already exists
    const existingUser = await findUserByEmail(supabaseAdmin, cleanEmail);

    if (existingUser) {
      targetUserId = existingUser.id;
      console.log(`Existing user found (${existingUser.id}). Renewing / activating subscription...`);

      // Update user with renewed active subscription
      await supabaseAdmin.auth.admin.updateUserById(existingUser.id, {
        email_confirm: true,
        user_metadata: {
          ...(existingUser.user_metadata || {}),
          full_name: cleanName,
          mother_name: cleanName,
          verified_buyer: true,
          subscription_status: "active",
          subscription_plan: planInfo.planType,
          subscription_plan_name: planInfo.planName,
          subscription_price: planInfo.priceFormatted,
          subscription_expires_at: expiresAt,
          hotmart_transaction: transactionId,
          source: "hotmart",
          locked_at: null,
          subscription_lock_reason: null,
        },
      });

      // Update profile with full active subscription details
      await supabaseAdmin.from("profiles").upsert(
        {
          id: existingUser.id,
          email: cleanEmail,
          full_name: cleanName,
          mother_name: cleanName,
          subscription_plan: planInfo.planType,
          subscription_expires_at: expiresAt,
          is_vip: true,
          is_banned: false,
          banned_reason: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );
    } else {
      isNewUser = true;
      console.log(`Creating new user account for: ${cleanEmail}...`);

      const { data: createData, error: createError } = await supabaseAdmin.auth.admin.createUser({
        email: cleanEmail,
        password: tempPassword,
        email_confirm: true,
        user_metadata: {
          full_name: cleanName,
          mother_name: cleanName,
          verified_buyer: true,
          subscription_status: "active",
          subscription_plan: planInfo.planType,
          subscription_plan_name: planInfo.planName,
          subscription_price: planInfo.priceFormatted,
          subscription_expires_at: expiresAt,
          must_change_password: true,
          source: "hotmart",
          hotmart_transaction: transactionId,
        },
      });

      if (createError) {
        throw createError;
      }
      targetUserId = createData.user.id;

      // Create profile record with full active subscription details
      await supabaseAdmin.from("profiles").upsert(
        {
          id: targetUserId,
          email: cleanEmail,
          full_name: cleanName,
          mother_name: cleanName,
          subscription_plan: planInfo.planType,
          subscription_expires_at: expiresAt,
          is_vip: true,
          is_banned: false,
          banned_reason: null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "id" }
      );
    }

    // Log purchase to activity_logs for real-time admin visibility
    try {
      await supabaseAdmin.from("activity_logs").insert({
        user_id: targetUserId,
        action_type: "hotmart_purchase",
        action_details: {
          email: cleanEmail,
          plan: planInfo.planType,
          plan_name: planInfo.planName,
          price: planInfo.priceFormatted,
          transaction_id: transactionId,
          expires_at: expiresAt,
          is_new_user: isNewUser,
        },
      });
    } catch { /* silent */ }

    // 9. Send Welcome / Renewal Confirmation Email via Resend
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    let emailSent = false;
    let emailError: string | null = null;

    const appUrl = Deno.env.get("APP_URL") || "https://app.babybites.space";
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "BabyBites <access@app.babybites.space>";

    if (resendApiKey) {
      const emailHtml = renderBabyBitesEmail({
        preheader: `Welcome to BabyBites! Your Lifetime VIP Access is now active forever.`,
        eyebrow: "Official Lifetime Access",
        headline: `Welcome, ${cleanName}! ✨`,
        introHtml: `Your one-time purchase was successful, and your <strong>BabyBites Lifetime VIP Access</strong> is now unlocked forever — with zero recurring fees or subscriptions! We are thrilled to guide you through every stage of your baby's weaning journey.`,
        appUrl,
        planBadge: {
          label: "Unlocked Access",
          value: planInfo.planName,
        },
        credentials: {
          title: "🔐 Your Login Credentials",
          email: cleanEmail,
          password: isNewUser ? tempPassword : undefined,
          passwordNote: isNewUser ? undefined : "Your existing account password",
        },
        cta: {
          label: "Sign In to BabyBites Now →",
          url: `${appUrl}/auth`,
        },
        stepsTitle: "📋 How to Access Your Account",
        steps: [
          "Click the button above to open the BabyBites login page.",
          `Sign in with your email and ${isNewUser ? "temporary password" : "password"}.`,
          "<em>(Optional)</em> Customize your password anytime under <strong>Settings &gt; Change Password</strong>.",
        ],
        closingHtml: `Your access is protected by our <strong>30-Day Money-Back Guarantee</strong>. Need help? Simply reply to this email or reach out to our parent support team.`,
        footerNote: `This is an automated access dispatch for your verified Hotmart lifetime purchase (${transactionId}).`,
      });

      try {
        const resendRes = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: fromEmail,
            to: cleanEmail,
            bcc: ["savide242@gmail.com"],
            subject: `🥑 Welcome to BabyBites! Your Lifetime Access is Ready`,
            html: emailHtml,
          }),
        });

        const resendData = await resendRes.json();
        if (!resendRes.ok) {
          emailError = resendData?.message || "Resend API error";
          console.error("❌ Resend dispatch failed:", resendData);
        } else {
          emailSent = true;
          console.log(`✅ Welcome email dispatched to ${cleanEmail}. Resend ID: ${resendData.id}`);
        }
      } catch (err: any) {
        emailError = err.message || "Failed to reach Resend API";
        console.error("❌ Resend network error:", err);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Account active with permanent lifetime access",
        email: cleanEmail,
        name: cleanName,
        plan: planInfo.planType,
        plan_name: planInfo.planName,
        expires_at: expiresAt,
        email_sent: emailSent,
        transaction_id: transactionId,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("💥 Hotmart Webhook Error:", err);
    return new Response(
      JSON.stringify({ error: err.message || "Internal webhook server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
