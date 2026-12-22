import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { formatLoadErrorMessage } from '../scene/pianoConfig';

interface Props {
  children: ReactNode;
  onReset?: () => void;
}

interface State {
  hasError: boolean;
  message: string;
}

export class CanvasErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: formatLoadErrorMessage(error),
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('3D showcase error boundary caught:', error, info);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#09090b] px-6 text-[#f4efe6]"
        >
          <div className="w-full max-w-md border border-[#c8a96a]/30 bg-[#111114] p-8 text-center">
            <AlertTriangle
              className="mx-auto mb-5 h-7 w-7 text-[#c8a96a]"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <p className="font-[family-name:var(--font-sans)] text-xs tracking-[0.22em] text-[#c8a96a]">
              PIANO COLLECTION
            </p>
            <h2 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-medium tracking-wide text-[#f4efe6]">
              3D 模型載入失敗
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#9b958a]">
              {this.state.message}
            </p>
            <div className="mt-7 flex justify-center">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex min-h-[42px] items-center gap-2 border border-[#c8a96a]/60 bg-[#c8a96a]/10 px-6 py-2 text-xs font-medium tracking-[0.14em] text-[#f4efe6] transition-colors hover:border-[#dfc287] hover:bg-[#c8a96a]/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c8a96a]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                重新載入模型
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
