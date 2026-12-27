interface StatusBadgeProps {
  status: string | null | undefined;
}

const STYLE_MAP: Record<string, { label: string; className: string }> = {
  published: {
    label: 'Published',
    className: 'bg-success-bg text-success-ink',
  },
  active: {
    label: 'Active',
    className: 'bg-success-bg text-success-ink',
  },
  upcoming: {
    label: 'Upcoming',
    className: 'bg-success-bg text-success-ink',
  },
  resolved: {
    label: 'Resolved',
    className: 'bg-success-bg text-success-ink',
  },
  draft: {
    label: 'Draft',
    className: 'bg-draft-bg text-draft-ink',
  },
  inactive: {
    label: 'Inactive',
    className: 'bg-draft-bg text-draft-ink',
  },
  closed: {
    label: 'Closed',
    className: 'bg-draft-bg text-draft-ink',
  },
  completed: {
    label: 'Completed',
    className: 'bg-draft-bg text-draft-ink',
  },
  open: {
    label: 'Open',
    className: 'bg-warning-bg text-warning-ink',
  },
  in_progress: {
    label: 'In Progress',
    className: 'bg-info-bg text-info-ink',
  },
  pending: {
    label: 'Pending',
    className: 'bg-warning-bg text-warning-ink',
  },
  suspended: {
    label: 'Suspended',
    className: 'bg-danger-bg text-danger-ink',
  },
  cancelled: {
    label: 'Cancelled',
    className: 'bg-danger-bg text-danger-ink',
  },
  pdf: {
    label: 'PDF',
    className: 'bg-info-bg text-info-ink',
  },
  guide: {
    label: 'Guide',
    className: 'bg-success-bg text-success-ink',
  },
  kit: {
    label: 'Kit',
    className: 'bg-warning-bg text-warning-ink',
  },
  deck: {
    label: 'Deck',
    className: 'bg-draft-bg text-draft-ink',
  },
  document: {
    label: 'Document',
    className: 'bg-info-bg text-info-ink',
  },
  link: {
    label: 'Link',
    className: 'bg-draft-bg text-draft-ink',
  },
  restricted: {
    label: 'Restricted',
    className: 'bg-danger-bg text-danger-ink',
  },
  flagged: {
    label: 'Flagged',
    className: 'bg-warning-bg text-warning-ink',
  },
  hidden: {
    label: 'Hidden',
    className: 'bg-draft-bg text-draft-ink',
  },
  removed: {
    label: 'Removed',
    className: 'bg-danger-bg text-danger-ink',
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const raw = typeof status === 'string' ? status.trim() : '';
  const key = raw.toLowerCase().replace(/\s+/g, '_');
  const style =
    (key && STYLE_MAP[key]) || {
      label: raw || 'Unknown',
      className: 'bg-draft-bg text-draft-ink',
    };

  return (
    <span
      className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${style.className}`}
    >
      {style.label}
    </span>
  );
}
