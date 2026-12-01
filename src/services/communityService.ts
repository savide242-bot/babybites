import { supabase } from "@/integrations/supabase/client";

export interface CommunityReport {
  id: string;
  post_id: string;
  post_title: string;
  post_author: string;
  post_author_baby?: string;
  post_media_url?: string;
  post_media_type?: "image" | "video";
  reporter_name: string;
  reporter_id: string;
  reason: string;
  details?: string;
  created_at: string;
  status: "pending" | "resolved" | "dismissed";
}

export const COMMUNITY_LOCAL_POSTS_KEY = "babybites_community_local_posts_v3";
export const COMMUNITY_DELETED_POSTS_KEY = "babybites_community_deleted_ids_v1";
export const COMMUNITY_REPORTS_KEY = "babybites_community_reports_v1";
export const COMMUNITY_VIEWED_STORIES_KEY = "babybites_viewed_stories_v1";

const DB_NAME = "babybites_community_db_v1";
const STORE_NAME = "community_posts";

// Initialize or open IndexedDB for robust post storage with zero quota issues
const openCommunityDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB not available"));
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const savePostToIndexedDB = async (post: any): Promise<void> => {
  try {
    const db = await openCommunityDB();
    const tx = db.transaction([STORE_NAME], "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.put(post);
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (e) {
    console.warn("Could not save to IndexedDB:", e);
  }
};

export const getAllIndexedDBPosts = async (): Promise<any[]> => {
  try {
    const db = await openCommunityDB();
    const tx = db.transaction([STORE_NAME], "readonly");
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    return new Promise((resolve) => {
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => resolve([]);
    });
  } catch {
    return [];
  }
};

export const deletePostFromIndexedDB = async (postId: string): Promise<void> => {
  try {
    const db = await openCommunityDB();
    const tx = db.transaction([STORE_NAME], "readwrite");
    const store = tx.objectStore(STORE_NAME);
    store.delete(postId);
  } catch (e) {
    console.warn("Could not delete from IndexedDB:", e);
  }
};

// 1. Deleted Post Management
export const getDeletedPostIds = (): string[] => {
  try {
    const saved = localStorage.getItem(COMMUNITY_DELETED_POSTS_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    console.error("Error reading deleted post ids:", e);
    return [];
  }
};

export const isPostDeleted = (postId: string): boolean => {
  const deleted = getDeletedPostIds();
  return deleted.includes(postId);
};

export const deletePostGlobally = async (postId: string): Promise<boolean> => {
  try {
    // 1. Add to deleted IDs in localStorage
    const currentDeleted = getDeletedPostIds();
    if (!currentDeleted.includes(postId)) {
      const updatedDeleted = [...currentDeleted, postId];
      localStorage.setItem(COMMUNITY_DELETED_POSTS_KEY, JSON.stringify(updatedDeleted));
    }

    // 2. Remove from local posts cache (localStorage and IndexedDB)
    await deletePostFromIndexedDB(postId);
    try {
      const localSaved = localStorage.getItem(COMMUNITY_LOCAL_POSTS_KEY);
      if (localSaved) {
        const posts = JSON.parse(localSaved);
        const filtered = posts.filter((p: any) => p.id !== postId);
        localStorage.setItem(COMMUNITY_LOCAL_POSTS_KEY, JSON.stringify(filtered));
      }
    } catch (e) {
      console.error("Error removing from local posts:", e);
    }

    // 3. Delete from Supabase if not a mock/sample
    if (!postId.startsWith("sample-")) {
      try {
        await supabase.from("forum_posts").delete().eq("id", postId);
      } catch (err) {
        console.warn("Supabase delete failed or table not found:", err);
      }
    }

    // 4. Dispatch custom window event for instant multi-component reactivity
    window.dispatchEvent(
      new CustomEvent("babygram:post_deleted", { detail: { postId } })
    );

    return true;
  } catch (error) {
    console.error("Failed to delete post:", error);
    return false;
  }
};

// 2. Community Reports Management
export const getCommunityReports = (): CommunityReport[] => {
  try {
    const saved = localStorage.getItem(COMMUNITY_REPORTS_KEY);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error("Error reading reports:", e);
  }
  return [];
};

export const reportPost = async (reportData: {
  post_id: string;
  post_title: string;
  post_author: string;
  post_author_baby?: string;
  post_media_url?: string;
  post_media_type?: "image" | "video";
  reporter_name: string;
  reporter_id: string;
  reason: string;
  details?: string;
}): Promise<CommunityReport> => {
  const newReport: CommunityReport = {
    id: "rep-" + Date.now() + "-" + Math.random().toString(36).substr(2, 5),
    ...reportData,
    created_at: new Date().toISOString(),
    status: "pending",
  };

  try {
    const existing = getCommunityReports();
    const updated = [newReport, ...existing];
    localStorage.setItem(COMMUNITY_REPORTS_KEY, JSON.stringify(updated));

    // Try storing in Supabase if a reports table is present
    try {
      await (supabase as any).from("community_reports").insert([
        {
          post_id: reportData.post_id,
          reporter_name: reportData.reporter_name,
          reason: reportData.reason,
          details: reportData.details || null,
        },
      ]);
    } catch {
      // Ignored if table does not exist
    }

    window.dispatchEvent(
      new CustomEvent("babygram:post_reported", { detail: { report: newReport } })
    );
  } catch (e) {
    console.error("Error saving report:", e);
  }

  return newReport;
};

export const dismissReport = (reportId: string): void => {
  try {
    const existing = getCommunityReports();
    const updated = existing.map((r) =>
      r.id === reportId ? { ...r, status: "dismissed" as const } : r
    );
    localStorage.setItem(COMMUNITY_REPORTS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("babygram:reports_updated"));
  } catch (e) {
    console.error("Error dismissing report:", e);
  }
};

export const deleteReportedPost = async (
  reportId: string,
  postId: string
): Promise<void> => {
  await deletePostGlobally(postId);
  try {
    const existing = getCommunityReports();
    const updated = existing.map((r) =>
      r.id === reportId ? { ...r, status: "resolved" as const } : r
    );
    localStorage.setItem(COMMUNITY_REPORTS_KEY, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent("babygram:reports_updated"));
  } catch (e) {
    console.error("Error resolving report:", e);
  }
};

// 3. Viewed Stories Management
export const getViewedStoryIds = (): string[] => {
  try {
    const saved = localStorage.getItem(COMMUNITY_VIEWED_STORIES_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

export const markStoryAsViewed = (storyId: string): void => {
  try {
    const viewed = getViewedStoryIds();
    if (!viewed.includes(storyId)) {
      const updated = [...viewed, storyId];
      localStorage.setItem(COMMUNITY_VIEWED_STORIES_KEY, JSON.stringify(updated));
      window.dispatchEvent(
        new CustomEvent("babygram:story_viewed", { detail: { storyId } })
      );
    }
  } catch (e) {
    console.error("Error marking story as viewed:", e);
  }
};

/**
 * Uploads a community image or video to Supabase Storage so it persists permanently
 * and is publicly visible to all mothers across all devices.
 */
export const uploadCommunityMedia = async (
  file: File | Blob,
  userId: string,
  folder: "posts" | "stories",
  seqIndex?: number
): Promise<string> => {
  const mime = (file as File).type || "image/webp";
  const rawName = (file as File).name || "media";
  let ext = rawName.includes(".") ? rawName.split(".").pop()?.toLowerCase() || "" : "";
  if (!ext) {
    if (mime.includes("webp")) ext = "webp";
    else if (mime.includes("png")) ext = "png";
    else if (mime.includes("gif")) ext = "gif";
    else if (mime.includes("mp4")) ext = "mp4";
    else if (mime.includes("webm")) ext = "webm";
    else if (mime.includes("quicktime")) ext = "mov";
    else ext = "jpg";
  }

  const uniqueSuffix = `${Date.now()}${seqIndex ? `-seq${seqIndex}` : ""}-${Math.random().toString(36).slice(2, 7)}`;
  const objectPath = `${userId}/${folder}/${uniqueSuffix}.${ext}`;

  // Primary bucket: community_media
  const primary = await supabase.storage
    .from("community_media")
    .upload(objectPath, file, {
      contentType: mime,
      cacheControl: "31536000",
      upsert: true,
    });

  if (!primary.error && primary.data?.path) {
    const { data: pub } = supabase.storage.from("community_media").getPublicUrl(primary.data.path);
    if (pub?.publicUrl) return pub.publicUrl;
  }

  // Fallback bucket: avatars (requires `${userId}/...` as first folder segment)
  const fallback = await supabase.storage
    .from("avatars")
    .upload(objectPath, file, {
      contentType: mime,
      cacheControl: "31536000",
      upsert: true,
    });

  if (!fallback.error && fallback.data?.path) {
    const { data: pub } = supabase.storage.from("avatars").getPublicUrl(fallback.data.path);
    if (pub?.publicUrl) return pub.publicUrl;
  }

  throw new Error(primary.error?.message || fallback.error?.message || "Failed to upload media to cloud storage.");
};
