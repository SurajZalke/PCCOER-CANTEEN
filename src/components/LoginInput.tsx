import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface LoginInputProps {
  id: string;
  label: string;
  type?: 'text' | 'email' | 'password' | 'tel' | 'number';
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string | null;
  helperText?: string;
  icon?: ReactNode;
  prefix?: string;
  autoComplete?: string;
  inputMode?: 'text' | 'email' | 'tel' | 'numeric';
  maxLength?: number;
}

export function LoginInput({
  id,
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  required = false,
  disabled = false,
  error,
  helperText,
  icon,
  prefix,
  autoComplete,
  inputMode,
  maxLength,
}: LoginInputProps) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const resolvedType = isPassword ? (showPassword ? 'text' : 'password') : type;
  const errorId = error ? `${id}-error` : undefined;
  const helperId = helperText && !error ? `${id}-helper` : undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={id}
        className="font-label text-[13px] font-semibold text-[#173B57] flex items-center justify-between"
      >
        <span>
          {label}
          {required && <span className="text-[#B91C1C] ml-0.5">*</span>}
        </span>
      </label>

      <div
        className={`flex items-center rounded-xl border bg-white transition-colors overflow-hidden min-h-[44px] ${
          error
            ? 'border-[#B91C1C] focus-within:ring-2 focus-within:ring-[#B91C1C]/20'
            : 'border-[#CBD5E1] focus-within:border-[#173B57] focus-within:ring-2 focus-within:ring-[#173B57]/15'
        } ${disabled ? 'bg-[#F1F5F9] opacity-75' : ''}`}
      >
        {icon && (
          <span className="pl-3.5 text-[#64748B] shrink-0 flex items-center" aria-hidden="true">
            {icon}
          </span>
        )}

        {prefix && (
          <span className="pl-2.5 pr-2 py-2 text-[13px] font-mono font-semibold text-[#173B57] border-r border-[#E2E8F0] bg-[#F7F9FC] self-stretch flex items-center shrink-0">
            {prefix}
          </span>
        )}

        <input
          id={id}
          type={resolvedType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          autoComplete={autoComplete}
          inputMode={inputMode}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId || helperId}
          className={`w-full px-3.5 py-2.5 bg-transparent font-body text-[14px] text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none ${
            prefix ? 'pl-3' : icon ? 'pl-2.5' : ''
          }`}
        />

        {isPassword && (
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="px-3 text-[#64748B] hover:text-[#173B57] transition-colors flex items-center justify-center self-stretch shrink-0"
          >
            {showPassword ? (
              <EyeOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {error && (
        <p id={errorId} className="font-body text-[12px] text-[#B91C1C]">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={helperId} className="font-body text-[11px] text-[#64748B]">
          {helperText}
        </p>
      )}
    </div>
  );
}
