import { formatDateTime } from "@/lib/utils";
import {
  FolderOpen,
  Upload,
  CheckCircle2,
  XCircle,
  FileText,
  Send,
  MessageSquare,
  Clock,
  User,
} from "lucide-react";

interface TimelineEvent {
  id: string;
  eventType: string;
  title: string;
  description: string | null;
  actorId: string | null;
  createdAt: string;
}

interface Props {
  events: TimelineEvent[];
  createdAt: string;
}

const EVENT_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  case_created: FolderOpen,
  document_uploaded: Upload,
  status_change: Clock,
  form_approved: CheckCircle2,
  form_rejected: XCircle,
  form_submitted: Send,
  note_added: MessageSquare,
  agent_assigned: User,
  default: FileText,
};

const EVENT_COLORS: Record<string, string> = {
  case_created: "bg-blue-100 text-blue-600",
  document_uploaded: "bg-purple-100 text-purple-600",
  form_approved: "bg-emerald-100 text-emerald-600",
  form_rejected: "bg-red-100 text-red-600",
  form_submitted: "bg-blue-100 text-blue-700",
  status_change: "bg-amber-100 text-amber-600",
  default: "bg-gray-100 text-gray-500",
};

export function CaseTimeline({ events, createdAt }: Props) {
  const allEvents = [
    ...events,
    {
      id: "case-created",
      eventType: "case_created",
      title: "Case created",
      description: null,
      actorId: null,
      createdAt,
    },
  ].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm">
      <div className="px-5 py-4 border-b border-gray-50">
        <h3 className="text-sm font-semibold text-gray-900">Case Timeline</h3>
        <p className="text-xs text-gray-500 mt-0.5">{allEvents.length} events</p>
      </div>

      <div className="p-5">
        <div className="relative">
          {/* Vertical line */}
          <div className="absolute left-4 top-0 bottom-0 w-px bg-gray-100" />

          <div className="space-y-6">
            {allEvents.map((event) => {
              const Icon = EVENT_ICONS[event.eventType] ?? EVENT_ICONS.default;
              const colorClass = EVENT_COLORS[event.eventType] ?? EVENT_COLORS.default;

              return (
                <div key={event.id} className="flex gap-4 relative">
                  <div className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${colorClass} z-10`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0 pb-1">
                    <p className="text-sm font-medium text-gray-900">{event.title}</p>
                    {event.description && (
                      <p className="text-xs text-gray-500 mt-0.5 leading-relaxed">{event.description}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-1">{formatDateTime(event.createdAt)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
