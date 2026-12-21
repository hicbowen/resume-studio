import { Component, type ErrorInfo, type ReactNode } from 'react'

type ErrorBoundaryProps = { children: ReactNode }
type ErrorBoundaryState = { hasError: boolean; message: string }

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || '未知错误' }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Resume Studio runtime error:', error, info)
  }

  handleReload = () => {
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="error-boundary-shell" role="alert">
        <div className="error-boundary-card">
          <h1>页面遇到了一点问题</h1>
          <p>你的简历内容仍保存在当前浏览器的本地存储中。尝试刷新页面恢复；如果问题持续，请检查最近导入的数据。</p>
          {this.state.message && <pre className="error-boundary-detail">{this.state.message}</pre>}
          <button type="button" className="button button-primary" onClick={this.handleReload}>重新加载页面</button>
        </div>
      </div>
    )
  }
}
