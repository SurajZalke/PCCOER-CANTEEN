import { ArrowLeft, ShieldCheck, GraduationCap, UtensilsCrossed } from 'lucide-react';

export type LoginRoleTab = 'student' | 'staff';

interface LoginHeaderProps {
  activeRole: LoginRoleTab;
  onSelectRole: (role: LoginRoleTab) => void;
  onBackToCanteen?: () => void;
}

export function LoginHeader({
  activeRole,
  onSelectRole,
  onBackToCanteen,
}: LoginHeaderProps) {
  return (
    <header className="w-full border-b border-[#E2E8F0] bg-white">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        {/* PCCOER Smart Canteen Brand */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#173B57] text-white flex items-center justify-center shadow-sm shrink-0">
              <UtensilsCrossed className="w-5 h-5 text-[#F49B38]" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-headline text-[18px] font-bold tracking-tight text-[#173B57]">
                  PCCOER Smart Canteen
                </span>
                <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-[#2E9D68]" aria-hidden="true" />
              </div>
              <p className="font-body text-[12px] text-[#52606D]">
                PCCOER Ravet, Pune · Order Smart. Skip the Queue.
              </p>
            </div>
          </div>

          {onBackToCanteen && (
            <button
              type="button"
              onClick={onBackToCanteen}
              className="sm:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#CBD5E1] text-[12px] font-semibold text-[#173B57] hover:bg-[#F7F9FC]"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Menu</span>
            </button>
          )}
        </div>

        {/* Role Selector + Back Link */}
        <div className="flex items-center justify-between sm:justify-end gap-3">
          <div
            role="tablist"
            aria-label="Select login portal role"
            className="inline-flex p-1 rounded-xl bg-[#F7F9FC] border border-[#E2E8F0] w-full sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeRole === 'student'}
              onClick={() => onSelectRole('student')}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-label text-[13px] font-semibold transition-all min-h-[38px] ${
                activeRole === 'student'
                  ? 'bg-[#173B57] text-white shadow-sm'
                  : 'text-[#52606D] hover:text-[#173B57]'
              }`}
            >
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>Student Login</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeRole === 'staff'}
              onClick={() => onSelectRole('staff')}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg font-label text-[13px] font-semibold transition-all min-h-[38px] ${
                activeRole === 'staff'
                  ? 'bg-[#173B57] text-white shadow-sm'
                  : 'text-[#52606D] hover:text-[#173B57]'
              }`}
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Staff Login</span>
            </button>
          </div>

          {onBackToCanteen && (
            <button
              type="button"
              onClick={onBackToCanteen}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#CBD5E1] text-[13px] font-semibold text-[#173B57] hover:bg-[#F7F9FC] transition-colors min-h-[40px] whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Browse Menu</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
