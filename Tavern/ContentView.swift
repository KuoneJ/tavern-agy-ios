import SwiftUI
import WebKit

struct ContentView: View {
    @State private var port: Int = 0
    @State private var error: String?

    var body: some View {
        Group {
            if port > 0 {
                TavernWebView(url: URL(string: "http://127.0.0.1:\(port)/")!)
                    .ignoresSafeArea(.container, edges: .bottom)
            } else if let error {
                VStack(spacing: 12) {
                    Text("酒馆启动失败").font(.headline)
                    Text(error).font(.footnote).foregroundStyle(.secondary)
                        .multilineTextAlignment(.center).padding(.horizontal)
                }
            } else {
                VStack(spacing: 12) {
                    ProgressView()
                    Text("正在启动酒馆…").foregroundStyle(.secondary)
                }
            }
        }
        .task {
            let p = await Task.detached(priority: .userInitiated) { PythonServer.start() }.value
            if p > 0 { port = p } else { error = PythonServer.lastError ?? "未知错误" }
        }
    }
}

struct TavernWebView: UIViewRepresentable {
    let url: URL

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.websiteDataStore = .default()
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.allowsBackForwardNavigationGestures = true
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        // Keep external links inside the app; file inputs use the system picker.
        func webView(_ webView: WKWebView,
                     decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            decisionHandler(.allow)
        }
        func webView(_ webView: WKWebView,
                     runJavaScriptAlertPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping () -> Void) {
            presentAlert(message: message, webView: webView) { completionHandler() }
        }
        func webView(_ webView: WKWebView,
                     runJavaScriptConfirmPanelWithMessage message: String,
                     initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping (Bool) -> Void) {
            presentAlert(message: message, webView: webView, confirm: true) { completionHandler($0) }
        }
        private func presentAlert(message: String, webView: WKWebView,
                                  confirm: Bool = false,
                                  done: @escaping (Bool) -> Void) {
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            if confirm {
                alert.addAction(UIAlertAction(title: "取消", style: .cancel) { _ in done(false) })
            }
            alert.addAction(UIAlertAction(title: "好", style: .default) { _ in done(true) })
            webView.window?.rootViewController?.present(alert, animated: true)
        }
    }
}
