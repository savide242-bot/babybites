import React from "react";
import { supabase } from "@/integrations/supabase/client";

export interface CommunityMember {
  id: string;
  name: string;
  baby?: string;
  avatar?: string;
}

export interface ParsedMentions {
  mentionAll: boolean;
  mentionedUserIds: string[];
}

export function extractMentionsFromText(
  text: string,
  members: CommunityMember[],
  explicitMentions: Array<{ id: string; name: string }> = []
): ParsedMentions {
  const lower = text.toLowerCase();
  const mentionAll = /(?:^|\s)@all(?=\s|$|[.,!?])/i.test(text);
  const ids = new Set<string>();

  // First honor explicit autocomplete selections whose @Name still appears in text
  for (const tag of explicitMentions) {
    if (!tag.id || !tag.name) continue;
    const escaped = tag.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:^|\\s)@${escaped}(?=\\s|$|[.,!?])`, "i");
    if (regex.test(text)) {
      ids.add(tag.id);
    }
  }

  // Fallback match by member name or first name typed manually
  for (const m of members) {
    if (!m.id || !m.name) continue;
    const fullLower = m.name.trim().toLowerCase();
    const firstLower = fullLower.split(/\s+/)[0];
    if (fullLower && lower.includes(`@${fullLower}`)) {
      ids.add(m.id);
    } else if (firstLower && firstLower.length >= 2 && new RegExp(`(?:^|\\s)@${firstLower.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s|$|[.,!?])`, "i").test(text)) {
      ids.add(m.id);
    }
  }

  return {
    mentionAll,
    mentionedUserIds: Array.from(ids),
  };
}

export function renderTextWithMentions(text: string): React.ReactNode {
  if (!text) return null;
  // Split while preserving @mention tokens (supports "@First Last" or "@all" / "@Name")
  const parts = text.split(/(@all\b|@[A-Za-zÀ-ÖØ-öø-ÿ0-9_]+(?:\s+[A-Za-zÀ-ÖØ-öø-ÿ0-9_]+)?)/g);

  return parts.map((part, idx) => {
    if (part.startsWith("@") && part.length > 1) {
      const isAll = part.toLowerCase() === "@all";
      return React.createElement(
        "span",
        {
          key: idx,
          className: isAll
            ? "inline-block px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-bold"
            : "font-semibold text-[#1E5E3A] dark:text-emerald-400",
        },
        part
      );
    }
    return React.createElement(React.Fragment, { key: idx }, part);
  });
}

export async function notifyCommunityActivity(params: {
  eventType: "post_comment" | "comment_reply" | "mention" | "mention_all" | "new_post";
  postId: string;
  actorId: string;
  actorName: string;
  contentExcerpt: string;
  postAuthorId?: string | null;
  replyToUserId?: string | null;
  mentionedUserIds?: string[];
  mentionAll?: boolean;
}) {
  try {
    const { data, error } = await supabase.functions.invoke("community-notify", {
      body: {
        eventType: params.eventType,
        postId: params.postId,
        actorName: params.actorName,
        contentExcerpt: params.contentExcerpt,
        postAuthorId: params.postAuthorId,
        replyToUserId: params.replyToUserId,
        mentionedUserIds: params.mentionedUserIds || [],
        mentionAll: Boolean(params.mentionAll),
      },
    });

    if (!error) return data;

    // Fallback if community-notify hasn't been deployed yet: dispatch via already-deployed send-direct-push
    const targets = new Set<string>(params.mentionedUserIds || []);
    if (params.replyToUserId) targets.add(params.replyToUserId);
    if (params.postAuthorId) targets.add(params.postAuthorId);
    targets.delete(params.actorId);

    const pushTitle = params.mentionAll
      ? `📣 ${params.actorName} mentioned everyone (@all)`
      : params.eventType === "new_post"
      ? `🌱 ${params.actorName} shared a new post`
      : params.eventType === "comment_reply"
      ? `↩️ ${params.actorName} replied to your comment`
      : params.eventType === "mention"
      ? `💬 ${params.actorName} mentioned you`
      : `💬 ${params.actorName} commented on your post`;

    const pushBody = params.contentExcerpt
      ? `"${params.contentExcerpt.slice(0, 140)}" — Open BabyBites to see.`
      : "Open BabyBites Community to view.";

    if (params.mentionAll || params.eventType === "new_post") {
      await supabase.functions.invoke("send-direct-push", {
        body: { title: pushTitle, body: pushBody },
      });
    } else {
      for (const uid of targets) {
        await supabase.functions.invoke("send-direct-push", {
          body: { user_id: uid, title: pushTitle, body: pushBody },
        });
      }
    }
  } catch (err) {
    console.warn("Community notify non-blocking error:", err);
  }
}
