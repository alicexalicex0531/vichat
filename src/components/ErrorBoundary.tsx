import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  /** 出錯時要顯示的畫面；reset 可讓使用者重試渲染 */
  fallback: (error: Error, reset: () => void) => ReactNode;
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/**
 * 渲染防護罩。React 預設行為是：任何一個元件渲染時丟例外，整棵畫面都會被卸載
 * （使用者看到的就是「整頁空白」）。包上這個之後，出錯的範圍只會顯示 fallback，
 * 外面的畫面照常運作。
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ViChat] 畫面渲染出錯', error, info.componentStack);
  }

  reset = (): void => {
    this.setState({ error: null });
  };

  render(): ReactNode {
    if (this.state.error) {
      return this.props.fallback(this.state.error, this.reset);
    }
    return this.props.children;
  }
}
