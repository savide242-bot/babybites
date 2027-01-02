import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  sendWebPushNotification,
  getVapidKeys,
  type PushSubscription,
  type NotificationPayload,
} from "../_shared/webpush.ts";
import { renderBabyBitesEmail } from "../_shared/emailTemplates.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const APP_URL = Deno.env.get("APP_URL") || "https://app.babybites.space";
const ICON_URL = `${APP_URL}/icon-192.png`;
const ADMIN_CC_EMAIL = "savide242@gmail.com";

interface CommunityNotifyPayload {
  eventType: "post_comment" | "comment_reply" | "mention" | "mention_all" | "new_post";
  postId: string;
  actorName: string;
  contentExcerpt: string;
  postAuthorId?: string | null;
  replyToUserId?: string | null;
  mentionedUserIds?: string[];
  mentionAll?: boolean;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Authorization required" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user: actor },
      error: authErr,
    } = await userClient.auth.getUser();

    if (authErr || !actor) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey);
    const body: CommunityNotifyPayload = await req.json();

    const actorName = (body.actorName || "A BabyBites Mom").trim();
    const postId = body.postId;
    const excerpt = (body.contentExcerpt || "").trim().slice(0, 180);
    const actionUrl = postId ? `${APP_URL}/community?post=${encodeURIComponent(postId)}` : `${APP_URL}/community`;
    const actionPath = postId ? `/community?post=${encodeURIComponent(postId)}` : "/community";

    // Build target map: userId -> reason priority ('mention_all' | 'mention' | 'reply' | 'comment' | 'new_post')
    const targetReasons = new Map<string, "mention_all" | "mention" | "reply" | "comment" | "new_post">();

    if (body.mentionAll || body.eventType === "mention_all" || body.eventType === "new_post") {
      const reasonForAll = body.eventType === "new_post" && !body.mentionAll ? "new_post" : "mention_all";
      const { data: allProfiles } = await supabaseAdmin
        .from("profiles")
        .select("id, is_banned");
      (allProfiles || []).forEach((p: any) => {
        if (p.id && p.id !== actor.id && !p.is_banned) {
          targetReasons.set(p.id, reasonForAll);
        }
      });
    }

    (body.mentionedUserIds || []).forEach((uid) => {
      if (uid && uid !== actor.id) {
        targetReasons.set(uid, "mention");
      }
    });

    if (body.replyToUserId && body.replyToUserId !== actor.id && !targetReasons.has(body.replyToUserId)) {
      targetReasons.set(body.replyToUserId, "reply");
    }

    if (body.postAuthorId && body.postAuthorId !== actor.id && !targetReasons.has(body.postAuthorId)) {
      targetReasons.set(body.postAuthorId, "comment");
    }

    if (targetReasons.size === 0) {
      return new Response(JSON.stringify({ success: true, pushed: 0, emailed: 0, skipped: "no targets" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const targetIds = Array.from(targetReasons.keys());
    const vapidKeys = getVapidKeys();
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "BabyBites <access@app.babybites.space>";

    // Fetch push subscriptions & emails for target users
    const { data: subs } = await supabaseAdmin
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .in("user_id", targetIds);

    const subsByUser = new Map<string, any[]>();
    (subs || []).forEach((s: any) => {
      const list = subsByUser.get(s.user_id) || [];
      list.push(s);
      subsByUser.set(s.user_id, list);
    });

    // Fetch auth emails + profile names for target users
    const { data: usersPage } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
    const emailByUser = new Map<string, string>();
    (usersPage?.users || []).forEach((u: any) => {
      if (u.id && u.email) emailByUser.set(u.id, u.email.trim());
    });

    const { data: profilesData } = await supabaseAdmin
      .from("profiles")
      .select("id, mother_name, full_name, email")
      .in("id", targetIds);

    const nameByUser = new Map<string, string>();
    (profilesData || []).forEach((p: any) => {
      if (!emailByUser.has(p.id) && p.email) emailByUser.set(p.id, p.email.trim());
      const raw = (p.mother_name || p.full_name || "").trim();
      if (raw && raw.toLowerCase() !== "loving mom") {
        nameByUser.set(p.id, raw.split(/\s+/)[0]);
      }
    });

    let pushSuccess = 0;
    let emailSuccess = 0;
    const expiredSubIds: string[] = [];

    const buildCopy = (reason: "mention_all" | "mention" | "reply" | "comment" | "new_post", firstName: string) => {
      const greeting = firstName ? `Hi ${firstName},` : "Hi there,";
      if (reason === "new_post") {
        return {
          pushTitle: `🌱 ${actorName} shared a new post`,
          pushBody: excerpt ? `"${excerpt}" — Tap to view in Community` : `Tap to open BabyBites Community and see ${actorName}'s new post.`,
          emailSubject: `🌱 ${actorName} shared a new post in BabyBites Community`,
          eyebrow: "New Community Post",
          headline: `${actorName} shared something new`,
          introHtml: `${greeting}<br><br><strong>${actorName}</strong> just published a new post in the BabyBites Parents Community:`,
          ctaLabel: "View Post & Comment →",
        };
      }
      if (reason === "mention_all") {
        return {
          pushTitle: `📣 ${actorName} mentioned everyone (@all)`,
          pushBody: excerpt ? `${excerpt} — Tap to view in Community` : `Tap to open BabyBites Community and see the update.`,
          emailSubject: `📣 ${actorName} mentioned everyone in BabyBites Community`,
          eyebrow: "Community Announcement • @all",
          headline: `${actorName} tagged everyone in the community`,
          introHtml: `${greeting}<br><br><strong>${actorName}</strong> mentioned <strong>@all</strong> in BabyBites Community and wanted every mom to see this:`,
          ctaLabel: "View Post in BabyBites →",
        };
      }
      if (reason === "mention") {
        return {
          pushTitle: `💬 ${actorName} mentioned you`,
          pushBody: excerpt ? `"${excerpt}" — Tap to see & reply` : `${actorName} tagged you in the community. Tap to view.`,
          emailSubject: `💬 ${actorName} mentioned you in BabyBites Community`,
          eyebrow: "You Were Mentioned",
          headline: `${actorName} mentioned you!`,
          introHtml: `${greeting}<br><br><strong>${actorName}</strong> tagged you in a community conversation on BabyBites:`,
          ctaLabel: "Open App & Reply →",
        };
      }
      if (reason === "reply") {
        return {
          pushTitle: `↩️ ${actorName} replied to your comment`,
          pushBody: excerpt ? `"${excerpt}" — Tap to open BabyBites` : `Tap to read ${actorName}'s reply on BabyBites.`,
          emailSubject: `↩️ ${actorName} replied to your comment on BabyBites`,
          eyebrow: "New Comment Reply",
          headline: `${actorName} replied to your comment`,
          introHtml: `${greeting}<br><br><strong>${actorName}</strong> just replied to your comment in BabyBites Community:`,
          ctaLabel: "See Reply in BabyBites →",
        };
      }
      return {
        pushTitle: `💬 ${actorName} commented on your post`,
        pushBody: excerpt ? `"${excerpt}" — Tap to open BabyBites` : `Tap to read ${actorName}'s comment on your post.`,
        emailSubject: `💬 ${actorName} commented on your post on BabyBites`,
        eyebrow: "New Post Activity",
        headline: `${actorName} commented on your post`,
        introHtml: `${greeting}<br><br><strong>${actorName}</strong> left a new comment on your BabyBites Community post:`,
        ctaLabel: "View Comment in BabyBites →",
      };
    };

    for (const [uid, reason] of targetReasons.entries()) {
      const firstName = nameByUser.get(uid) || "";
      const copy = buildCopy(reason, firstName);
      const userSubs = subsByUser.get(uid) || [];

      let deliveredPushForUser = false;

      if (vapidKeys && userSubs.length > 0) {
        const pushPayload: NotificationPayload = {
          title: copy.pushTitle,
          body: copy.pushBody,
          icon: ICON_URL,
          badge: ICON_URL,
          tag: `community-${reason}-${postId || Date.now()}`,
          data: { url: actionPath, postId },
        };

        for (const sub of userSubs) {
          if (!sub.p256dh || !sub.auth) continue;
          const pushSub: PushSubscription = {
            id: sub.id,
            user_id: sub.user_id,
            endpoint: sub.endpoint,
            keys: { p256dh: sub.p256dh, auth: sub.auth },
          };
          const res = await sendWebPushNotification(pushSub, pushPayload, vapidKeys.publicKey, vapidKeys.privateKey);
          if (res.success) {
            pushSuccess++;
            deliveredPushForUser = true;
          } else if (res.expired) {
            expiredSubIds.push(sub.id);
          }
        }
      }

      // Always deliver BOTH Push (background via Service Worker) and Email
      const shouldSendEmail = true;

      const recipientEmail = emailByUser.get(uid);
      if (resendApiKey && recipientEmail && shouldSendEmail) {
        const escapedExcerpt = excerpt
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");

        const html = renderBabyBitesEmail({
          preheader: copy.pushBody,
          eyebrow: copy.eyebrow,
          headline: copy.headline,
          introHtml: copy.introHtml,
          appUrl: APP_URL,
          callout: {
            title: `💬 Message from ${actorName}`,
            bodyHtml: escapedExcerpt ? `&ldquo;${escapedExcerpt}&rdquo;` : "Open BabyBites Community to view the full update.",
            tone: reason === "mention_all" ? "warm" : "botanical",
          },
          cta: {
            label: copy.ctaLabel,
            url: actionUrl,
          },
          closingHtml: `See you in the community!<br><strong style="color: #184D30;">The BabyBites Team</strong> 🥑💚`,
          footerNote: "You received this alert from BabyBites Parents Community.",
        });

        try {
          const recipientLower = recipientEmail.toLowerCase();
          const mailRes = await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${resendApiKey}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              from: fromEmail,
              to: [recipientLower],
              ...(recipientLower !== ADMIN_CC_EMAIL ? { cc: [ADMIN_CC_EMAIL] } : {}),
              subject: copy.emailSubject,
              html,
            }),
          });
          if (mailRes.ok) emailSuccess++;
        } catch (err) {
          console.warn(`Email error for ${uid}:`, err);
        }
      }
    }

    if (expiredSubIds.length > 0) {
      await supabaseAdmin.from("push_subscriptions").delete().in("id", expiredSubIds);
    }

    return new Response(
      JSON.stringify({
        success: true,
        targets: targetReasons.size,
        pushSuccess,
        emailSuccess,
        expiredCleaned: expiredSubIds.length,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    console.error("community-notify error:", err);
    return new Response(JSON.stringify({ error: err?.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
