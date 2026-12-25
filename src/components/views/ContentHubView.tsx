import { BookOpen, ChevronRight, Flame, Megaphone, PlayCircle, ShieldAlert, Trophy } from 'lucide-react';
import type { NavSection } from '../../types/admin';

interface ContentHubViewProps {
  onNavigate: (section: NavSection) => void;
}

const HUB_ITEMS: Array<{
  id: NavSection;
  title: string;
  description: string;
  icon: typeof Trophy;
}> = [
  {
    id: 'challenges',
    title: 'Challenges',
    description: 'Create learning sprints, banners, and participation dates.',
    icon: Trophy,
  },
  {
    id: 'resources',
    title: 'Learning Resources',
    description: 'Manage PDFs, documents, worksheets, and study links.',
    icon: BookOpen,
  },
  {
    id: 'announcements',
    title: 'Announcements',
    description: 'Draft and publish updates for learners, parents, and educators.',
    icon: Megaphone,
  },
  {
    id: 'content',
    title: 'Video Lessons',
    description: 'Upload, edit, and publish educational video lessons.',
    icon: PlayCircle,
  },
  {
    id: 'trending',
    title: 'Trending',
    description: 'Publish featured highlights and topics shown in the main app.',
    icon: Flame,
  },
  {
    id: 'posts',
    title: 'Community Posts',
    description: 'Inspect, restrict, or delete posts shared across the main app.',
    icon: ShieldAlert,
  },
];

export function ContentHubView({ onNavigate }: ContentHubViewProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-ink">Content</h2>
        <p className="mt-1 text-sm text-ink-muted">
          Choose a workspace to manage TechTotsGen learning experiences.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {HUB_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="group flex items-center gap-4 rounded-2xl border border-border bg-surface p-4 text-left shadow-[var(--shadow-card)] transition-all hover:border-primary-container/50 hover:bg-surface-low/50 active:scale-[0.99]"
            >
              <div className="ttg-icon-badge h-12 w-12 shrink-0 rounded-xl group-hover:scale-105">
                <Icon className="h-5 w-5" strokeWidth={1.85} />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-bold text-ink">{item.title}</h3>
                <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                  {item.description}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-ink-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
