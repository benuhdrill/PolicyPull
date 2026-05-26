"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { timeAgo, getInitials } from "@/lib/utils";
import { Send, Lock, Loader2 } from "lucide-react";
import { CaseNoteSummary } from "@/types";

interface Props {
  caseId: string;
  notes: CaseNoteSummary[];
  canAdd: boolean;
}

export function CaseNotes({ caseId, notes, canAdd }: Props) {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [sending, setSending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setSending(true);
    try {
      await fetch(`/api/cases/${caseId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      setContent("");
      router.refresh();
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
      <div className="px-5 py-4 border-b border-gray-50 flex items-center gap-2">
        <h3 className="text-sm font-semibold text-gray-900">Internal Notes</h3>
        <Lock className="h-3.5 w-3.5 text-gray-400" />
        <span className="text-xs text-gray-400">Visible to agency staff only</span>
      </div>

      {/* Notes list */}
      <div className="divide-y divide-gray-50 max-h-96 overflow-y-auto">
        {notes.length === 0 ? (
          <div className="px-5 py-8 text-center">
            <p className="text-sm text-gray-400">No notes yet</p>
          </div>
        ) : (
          notes.map((note) => (
            <div key={note.id} className="px-5 py-4 flex gap-3">
              <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-600">
                {note.authorName.split(" ").map((n) => n[0]).join("").toUpperCase()}
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-gray-700">{note.authorName}</span>
                  <span className="text-xs text-gray-400">{timeAgo(note.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{note.content}</p>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Add note form */}
      {canAdd && (
        <form onSubmit={handleSubmit} className="border-t border-gray-50 p-4">
          <Textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Add an internal note..."
            rows={3}
            className="resize-none"
          />
          <div className="mt-2 flex justify-end">
            <Button type="submit" size="sm" disabled={!content.trim() || sending}>
              {sending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              Add Note
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
