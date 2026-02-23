import { Check } from 'lucide-react';

interface WizardStepperProps {
  currentStep: number;
  completedSteps: Set<number>;
  onStepClick: (step: number) => void;
  disabled?: boolean;
}

const STEPS = [
  { label: 'Shipment Details', shortLabel: 'Shipment' },
  { label: 'Product Selection', shortLabel: 'Products' },
  { label: 'Vehicle Recommendations', shortLabel: 'Vehicle' },
  { label: 'Vendor Dispatch', shortLabel: 'Dispatch' },
];

export function WizardStepper({ currentStep, completedSteps, onStepClick, disabled }: WizardStepperProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-b bg-white">
      {STEPS.map((step, index) => {
        const isCompleted = completedSteps.has(index);
        const isActive = currentStep === index;
        const isClickable = isCompleted && !disabled && !isActive;

        return (
          <div key={index} className="flex items-center flex-1">
            <button
              type="button"
              onClick={() => isClickable && onStepClick(index)}
              disabled={!isClickable}
              className={`flex items-center gap-2 transition-colors ${
                isClickable ? 'cursor-pointer hover:opacity-80' : 'cursor-default'
              }`}
            >
              <div
                className={`flex items-center justify-center w-8 h-8 rounded-full text-sm font-bold shrink-0 ${
                  isCompleted
                    ? 'bg-green-600 text-white'
                    : isActive
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-200 text-gray-500'
                }`}
              >
                {isCompleted ? <Check className="h-4 w-4" /> : index + 1}
              </div>
              <span
                className={`text-sm hidden sm:inline ${
                  isActive ? 'font-semibold text-blue-600' : isCompleted ? 'text-green-700' : 'text-gray-400'
                }`}
              >
                {step.label}
              </span>
            </button>
            {index < STEPS.length - 1 && (
              <div
                className={`flex-1 h-0.5 mx-3 ${
                  completedSteps.has(index) ? 'bg-green-400' : 'bg-gray-200'
                }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
