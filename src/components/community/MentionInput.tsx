import React, { useState, useRef, useMemo } from "react";
import { Users } from "lucide-react";
import { CommunityMember } from "@/services/communityNotifyService";

interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  members: CommunityMember[];
  onTaggedMember?: (member: { id: string; name: string }) => void;
  placeholder?: string;
  mode?: "input" | "textarea";
  className?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  onSubmit?: () => void;
  inputRef?: React.RefObject<HTMLInputElement | HTMLTextAreaElement>;
}

export const MentionInput: React.FC<MentionInputProps> = ({
  value,
  onChange,
  members,
  onTaggedMember,
  placeholder = "Write something... type @ to mention",
  mode = "input",
  className = "",
  autoFocus = false,
  disabled = false,
  onSubmit,
  inputRef: externalRef,
}) => {
  const internalRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const elRef = (externalRef as any) || internalRef;
  const [cursorPos, setCursorPos] = useState<number>(value.length);
  const [selectedIdx, setSelectedIdx] = useState<number>(0);

  // Detect active @query immediately before cursor
  const activeMention = useMemo(() => {
    const beforeCursor = value.slice(0, cursorPos);
    const match = beforeCursor.match(/(^|\s)@([^\s@]*)$/);
    if (!match) return null;
    const query = match[2] || "";
    const startIndex = beforeCursor.length - query.length - 1; // index of '@'
    return { query: query.toLowerCase(), startIndex };
  }, [value, cursorPos]);

  const suggestions = useMemo(() => {
    if (!activeMention) return [];
    const q = activeMention.query;
    const items: Array<{ id: string; name: string; baby?: string; avatar?: string; isAll?: boolean }> = [];

    if ("all".startsWith(q) || q === "") {
      items.push({
        id: "__ALL__",
        name: "all",
        baby: "Notify everyone in the community",
        isAll: true,
      });
    }

    const matchingMembers = members
      .filter((m) => m.name && (!q || m.name.toLowerCase().includes(q)))
      .slice(0, 8);

    return [...items, ...matchingMembers];
  }, [activeMention, members]);

  const insertMention = (item: { id: string; name: string; isAll?: boolean }) => {
    if (!activeMention) return;
    const tagText = item.isAll ? "@all " : `@${item.name} `;
    const before = value.slice(0, activeMention.startIndex);
    const after = value.slice(cursorPos);
    const nextValue = `${before}${tagText}${after}`;
    onChange(nextValue);
    if (!item.isAll && onTaggedMember) {
      onTaggedMember({ id: item.id, name: item.name });
    }
    const nextCursor = before.length + tagText.length;
    setCursorPos(nextCursor);
    setSelectedIdx(0);
    setTimeout(() => {
      if (elRef.current) {
        elRef.current.focus();
        if (elRef.current.setSelectionRange) {
          elRef.current.setSelectionRange(nextCursor, nextCursor);
        }
      }
    }, 0);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    onChange(e.target.value);
    setCursorPos(e.target.selectionStart ?? e.target.value.length);
    setSelectedIdx(0);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (suggestions.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % suggestions.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        const chosen = suggestions[selectedIdx] || suggestions[0];
        if (chosen) insertMention(chosen);
        return;
      }
    }

    if (mode === "input" && e.key === "Enter" && !e.shiftKey && onSubmit) {
      e.preventDefault();
      onSubmit();
    }
  };

  const showMenu = Boolean(activeMention && suggestions.length > 0);

  return (
    <div className="relative flex-1 w-full">
      {showMenu && (
        <div className="absolute left-0 right-0 bottom-full mb-2 z-50 rounded-2xl bg-white dark:bg-stone-900 border border-[#E5DFD3] dark:border-stone-700 shadow-xl overflow-hidden max-h-56 overflow-y-auto">
          <div className="px-3 py-1.5 bg-[#FAF7F0] dark:bg-stone-800/80 border-b border-[#ECE6DA] dark:border-stone-800 text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Mention a mom or @all
          </div>
          {suggestions.map((item, idx) => {
            const active = idx === selectedIdx;
            return (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  insertMention(item);
                }}
                className={`w-full flex items-center gap-2.5 px-3 py-2 text-left transition-colors ${
                  active
                    ? "bg-[#EAF5EE] dark:bg-emerald-950/60"
                    : "hover:bg-stone-50 dark:hover:bg-stone-800/60"
                }`}
              >
                {item.isAll ? (
                  <div className="w-7 h-7 rounded-full bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                ) : item.avatar && !item.avatar.includes("unsplash.com") ? (
                  <img src={item.avatar} alt={item.name} className="w-7 h-7 rounded-full object-cover shrink-0" />
                ) : (
                  <div className="w-7 h-7 rounded-full bg-[#1E5E3A] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                    {item.name
                      .split(/\s+/)
                      .slice(0, 2)
                      .map((p) => p[0]?.toUpperCase() || "")
                      .join("") || "M"}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-gray-900 dark:text-stone-100 truncate">
                    {item.isAll ? "@all" : item.name}
                  </div>
                  {item.baby && (
                    <div className="text-[10px] text-gray-500 dark:text-stone-400 truncate">
                      {item.baby}
                    </div>
                  )}
                </div>
                {item.isAll && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 shrink-0">
                    Everyone
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {mode === "textarea" ? (
        <textarea
          ref={elRef}
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onClick={(e) => setCursorPos((e.target as HTMLTextAreaElement).selectionStart ?? value.length)}
          onKeyUp={(e) => setCursorPos((e.target as HTMLTextAreaElement).selectionStart ?? value.length)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          className={className}
        />
      ) : (
        <input
          ref={elRef}
          type="text"
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onClick={(e) => setCursorPos((e.target as HTMLInputElement).selectionStart ?? value.length)}
          onKeyUp={(e) => setCursorPos((e.target as HTMLInputElement).selectionStart ?? value.length)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          disabled={disabled}
          className={className}
        />
      )}
    </div>
  );
};

export default MentionInput;
