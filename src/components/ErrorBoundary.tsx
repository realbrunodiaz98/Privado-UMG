import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isQuotaError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '', isQuotaError: false };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const raw = error?.message || 'Error inesperado en la aplicación.';
    const isQuotaError = raw.toLowerCase().includes('quota exceeded');
    return {
      hasError: true,
      message: raw,
      isQuotaError,
    };
  }

  componentDidCatch(error: Error): void {
    console.error('ErrorBoundary caught:', error);
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: '', isQuotaError: false });
    window.location.reload();
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B1120] text-[#F1F5F9] flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#111827] border border-slate-800 rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-semibold text-slate-100">
              {this.state.isQuotaError
                ? 'Límite diario de cuota en la nube alcanzado'
                : 'Ocurrió un error al sincronizar'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {this.state.isQuotaError
                ? 'Se alcanzó el límite diario gratuito de Firestore. La cuota se restablece al día siguiente; tus registros ya guardados permanecen seguros.'
                : 'No pudimos completar una operación con la base de datos en la nube. Verifica tu conexión e intenta recargar.'}
            </p>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={this.handleReload}
                className="h-10 px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-sm font-semibold transition-colors cursor-pointer"
              >
                Recargar aplicación
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
