import { Button } from '@/components/ui/button';
import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';

interface WizardFooterProps {
  currentStep: number;
  onBack: () => void;
  onNext: () => void;
  nextDisabled: boolean;
  nextLoading: boolean;
  nextLabel: string;
  showBack: boolean;
}

export function WizardFooter({
  currentStep,
  onBack,
  onNext,
  nextDisabled,
  nextLoading,
  nextLabel,
  showBack,
}: WizardFooterProps) {
  return (
    <div className="flex items-center justify-between px-4 py-3 border-t bg-white">
      <div>
        {showBack && (
          <Button variant="outline" onClick={onBack} disabled={nextLoading}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back
          </Button>
        )}
      </div>
      <Button
        onClick={onNext}
        disabled={nextDisabled || nextLoading}
        className={currentStep === 2 ? 'bg-green-600 hover:bg-green-700' : ''}
      >
        {nextLoading ? (
          <>
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Processing...
          </>
        ) : (
          <>
            {nextLabel}
            {currentStep < 3 && <ArrowRight className="ml-2 h-4 w-4" />}
          </>
        )}
      </Button>
    </div>
  );
}
