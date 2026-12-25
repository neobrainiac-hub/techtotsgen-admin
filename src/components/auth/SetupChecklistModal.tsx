import { SUPABASE_BUCKETS, SUPABASE_TABLES } from '../../lib/supabaseConfig';
import { Modal } from '../ui/Modal';

interface SetupChecklistModalProps {
  open: boolean;
  onClose: () => void;
}

export function SetupChecklistModal({ open, onClose }: SetupChecklistModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Supabase Connection Checklist"
      description="Connect this Admin Dashboard to the existing TechTotsGen Supabase backend."
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5 text-sm text-ink-muted">
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">1. Set client-safe environment variables</h3>
          <p>
            Add your project URL and publishable/anon key in your environment configuration.
            Never place <code className="font-mono text-xs text-ink">SUPABASE_SERVICE_ROLE_KEY</code> in client code.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-border-subtle bg-canvas p-3 font-mono text-xs text-ink">
{`VITE_SUPABASE_URL="https://YOUR_PROJECT_REF.supabase.co"
VITE_SUPABASE_ANON_KEY="YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY"`}
          </pre>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">2. Review existing schema & RLS policies</h3>
          <p>
            Compare the non-destructive reference SQL in{' '}
            <code className="font-mono text-xs text-ink">supabase/admin_rls_and_schema.sql</code>{' '}
            against your existing TechTotsGen tables before applying policies. Do not overwrite or
            duplicate existing tables.
          </p>
          <div className="grid grid-cols-1 gap-2 rounded-lg border border-border-subtle bg-canvas p-3 sm:grid-cols-2">
            {Object.entries(SUPABASE_TABLES).map(([key, tableName]) => (
              <div key={key} className="flex items-center justify-between gap-2 text-xs">
                <span className="capitalize text-ink-subtle">{key}</span>
                <code className="font-mono font-medium text-ink">{tableName}</code>
              </div>
            ))}
          </div>
          <p className="text-xs text-ink-subtle">
            Override any table name via <code className="font-mono">VITE_SB_TABLE_*</code> if
            your existing schema differs.
          </p>
        </section>

        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">3. Storage buckets & Google OAuth</h3>
          <p>
            Confirm Storage buckets exist for uploads:{' '}
            <code className="font-mono text-xs text-ink">
              {Object.values(SUPABASE_BUCKETS).join(', ')}
            </code>{' '}
            (override with <code className="font-mono text-xs">VITE_SB_BUCKET_*</code>).
          </p>
          <p>
            In Supabase Auth &rarr; Providers &rarr; Google, enable Google OAuth and add this app&apos;s
            origin (<code className="font-mono text-xs text-ink">{window.location.origin}</code>) to
            your Redirect URLs list.
          </p>
        </section>
      </div>
    </Modal>
  );
}
