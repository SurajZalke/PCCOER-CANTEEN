interface CheckoutProgressProps {
  currentStep: 2 | 3 | 4;
}

export function CheckoutProgress({ currentStep }: CheckoutProgressProps) {
  const steps = [
    { num: 1, label: 'Cart' },
    { num: 2, label: 'Pickup Slot' },
    { num: 3, label: 'Payment' },
    { num: 4, label: 'Confirmation' },
  ];

  return (
    <div className="bg-light-surface-container-low border-b border-light-outline-variant">
      <div className="max-w-3xl mx-auto px-page-margin md:px-6 py-gutter-md">
        <ol className="flex items-center justify-between gap-gutter-xs font-label text-[12px] font-semibold">
          {steps.map((step, idx) => {
            const isCompleted = step.num < currentStep || currentStep === 4;
            const isCurrent = step.num === currentStep && currentStep !== 4;

            return (
              <li key={step.num} className="contents">
                <div
                  className={`flex items-center gap-1 whitespace-nowrap ${
                    isCompleted || isCurrent
                      ? 'text-light-primary'
                      : 'text-light-on-surface-variant'
                  } ${currentStep === 4 && step.num === 4 ? 'font-bold' : ''}`}
                >
                  {isCompleted ? (
                    <span
                      className="material-symbols-outlined material-symbols-filled text-[16px]"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                  ) : isCurrent ? (
                    <span className="w-4 h-4 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center text-[11px] tabular-nums">
                      {step.num}
                    </span>
                  ) : null}
                  <span>{step.label}</span>
                </div>
                {idx < steps.length - 1 && (
                  <span
                    className={
                      currentStep === 4 ? 'text-light-primary' : 'text-light-on-surface-variant'
                    }
                    aria-hidden="true"
                  >
                    →
                  </span>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
