import SwiftUI
import WebKit
import UserNotifications
import UIKit
import Darwin

@main
struct VillageAdventureApp: App {
    var body: some Scene {
        WindowGroup { VillageWebView().ignoresSafeArea().preferredColorScheme(.light) }
    }
}

struct VillageWebView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }
    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        let coordinator = context.coordinator
        config.userContentController.add(coordinator, name: "village")
        if let raw = UserDefaults.standard.string(forKey: "village.save"),
           let literal = Coordinator.jsonLiteral(raw) {
            config.userContentController.addUserScript(WKUserScript(source: "window.__NATIVE_SAVE = \(literal);", injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        let web = WKWebView(frame: .zero, configuration: config)
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 0.28, green: 0.43, blue: 0.29, alpha: 1)
        web.scrollView.bounces = false
        web.allowsLinkPreview = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.navigationDelegate = coordinator
        web.uiDelegate = coordinator
        coordinator.web = web
        UNUserNotificationCenter.current().delegate = coordinator
        coordinator.observer = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak web] _ in
            web?.evaluateJavaScript("window.nativeResume && window.nativeResume()")
        }
        if let entry = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "Web") {
            web.loadFileURL(entry, allowingReadAccessTo: entry.deletingLastPathComponent())
        } else {
            web.loadHTMLString("<h2>Web 리소스를 찾을 수 없습니다.</h2><p>prepare_web.sh를 실행한 후 다시 빌드해 주세요.</p>", baseURL: nil)
        }
        return web
    }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
    static func dismantleUIView(_ uiView: WKWebView, coordinator: Coordinator) {
        uiView.configuration.userContentController.removeScriptMessageHandler(forName: "village")
        if let observer = coordinator.observer { NotificationCenter.default.removeObserver(observer) }
        coordinator.stopDiscovery()
    }

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate, UNUserNotificationCenterDelegate, NetServiceBrowserDelegate, NetServiceDelegate {
        weak var web: WKWebView?
        var observer: NSObjectProtocol?
        var discoveryBrowser: NetServiceBrowser?
        var discoveryServices: [NetService] = []
        var discoveryAddresses: Set<String> = []
        var discoveryID: String?
        func stopDiscovery() {
            discoveryBrowser?.stop(); discoveryBrowser?.delegate = nil; discoveryBrowser = nil
            for service in discoveryServices { service.stop(); service.delegate = nil }
            discoveryServices.removeAll(); discoveryID = nil
        }
        func discover(_ m: [String: Any]) {
            guard let id = m["id"] as? String else { return }
            if let old = discoveryID { callback("nativeResponse", [old,["ok":false,"error":"새 검색이 시작되었어요."]]) }
            stopDiscovery()
            discoveryID = id; discoveryAddresses.removeAll()
            let browser = NetServiceBrowser()
            discoveryBrowser = browser; browser.delegate = self
            browser.searchForServices(ofType: "_village._tcp.", inDomain: "local.")
            DispatchQueue.main.asyncAfter(deadline:.now()+5) { [weak self] in
                guard let self = self, self.discoveryID == id else { return }
                let addresses = self.discoveryAddresses.sorted()
                self.stopDiscovery()
                self.callback("nativeResponse",[id,["ok":true,"data":["addresses":addresses]]])
            }
        }
        func netServiceBrowser(_ browser: NetServiceBrowser, didFind service: NetService, moreComing: Bool) {
            guard browser === discoveryBrowser else { return }
            discoveryServices.append(service); service.delegate = self
            service.resolve(withTimeout: 3)
        }
        func netServiceDidResolveAddress(_ sender: NetService) {
            guard discoveryID != nil, discoveryServices.contains(where: { $0 === sender }), sender.port > 0 else { return }
            for data in sender.addresses ?? [] {
                let address: String? = data.withUnsafeBytes { raw in
                    guard let p = raw.baseAddress, raw.count >= MemoryLayout<sockaddr_in>.size else { return nil }
                    let sa = p.assumingMemoryBound(to: sockaddr.self)
                    guard Int32(sa.pointee.sa_family) == AF_INET else { return nil }
                    var host = [CChar](repeating: 0,count: Int(NI_MAXHOST))
                    let length = socklen_t(host.count)
                    guard getnameinfo(sa,socklen_t(raw.count),&host,length,nil,0,NI_NUMERICHOST) == 0 else { return nil }
                    return String(cString:host)
                }
                if let address = address, !address.hasPrefix("127.") {
                    discoveryAddresses.insert("http://\(address):\(sender.port)")
                }
            }
        }
        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
            guard let scene = webView.window?.windowScene,
                  let root = scene.windows.first(where: { $0.isKeyWindow })?.rootViewController else { completionHandler(false); return }
            var presenter = root
            while let next = presenter.presentedViewController { presenter = next }
            let alert = UIAlertController(title:"기기 연결",message:message,preferredStyle:.alert)
            alert.addAction(UIAlertAction(title:"취소",style:.cancel) { _ in completionHandler(false) })
            alert.addAction(UIAlertAction(title:"확인",style:.default) { _ in completionHandler(true) })
            presenter.present(alert,animated:true)
        }
        static func jsonLiteral(_ value: Any) -> String? {
            guard let data = try? JSONSerialization.data(withJSONObject: value, options: [.fragmentsAllowed]) else { return nil }
            return String(data: data, encoding: .utf8)
        }
        func callback(_ function: String, _ args: [Any]) {
            let encoded = args.compactMap(Self.jsonLiteral)
            guard encoded.count == args.count else { return }
            DispatchQueue.main.async { [weak self] in
                self?.web?.evaluateJavaScript("window.\(function) && window.\(function)(\(encoded.joined(separator: ",")))")
            }
        }
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let url = navigationAction.request.url
            decisionHandler(url?.isFileURL == true || url?.scheme == "about" ? .allow : .cancel)
        }
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame, let m = message.body as? [String: Any], let type = m["type"] as? String else { return }
            switch type {
            case "save":
                if let data = m["data"] as? String { UserDefaults.standard.set(data, forKey: "village.save") }
            case "session": session(m)
            case "pair": pair(m)
            case "discover": discover(m)
            case "notify":
                schedule(time: m["time"] as? String ?? "20:00", silent: m["silent"] as? Bool ?? false)
            case "export":
                if let data = m["data"] as? String { export(data) }
            default: break
            }
        }
        func pair(_ m: [String: Any]) {
            guard let id = m["id"] as? String, let address = m["url"] as? String,
                  let base = URL(string: address), let scheme = base.scheme, ["http","https"].contains(scheme), base.host != nil,
                  let action = m["action"] as? String, ["create","redeem"].contains(action) else { return }
            var payload: [String: Any] = [:]
            if action == "redeem" { payload["code"] = m["code"] as? String ?? "" }
            guard let body = try? JSONSerialization.data(withJSONObject:payload) else { return }
            var req = URLRequest(url:base.appendingPathComponent("api").appendingPathComponent("pair").appendingPathComponent(action),timeoutInterval:8)
            req.httpMethod = "POST"; req.httpBody = body
            req.setValue("application/json",forHTTPHeaderField:"Content-Type")
            if action == "create", let key = m["key"] as? String { req.setValue("Bearer \(key)",forHTTPHeaderField:"Authorization") }
            URLSession.shared.dataTask(with:req) { [weak self] data,response,error in
                if let error = error { self?.callback("nativeResponse",[id,["ok":false,"error":error.localizedDescription]]); return }
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                if status == 200, let data = data, let json = try? JSONSerialization.jsonObject(with:data) {
                    self?.callback("nativeResponse",[id,["ok":true,"data":json]])
                } else {
                    let detail = status == 429 ? "시도 횟수가 너무 많아요. 잠시 후 다시 시도하세요." : status == 404 ? "코드가 만료되었거나 서버가 달라요." : "서버 연결 오류"
                    self?.callback("nativeResponse",[id,["ok":false,"error":detail]])
                }
            }.resume()
        }
        func session(_ m: [String: Any]) {
            guard let id = m["id"] as? String, let address = m["url"] as? String, let key = m["key"] as? String,
                  let action = m["action"] as? String, ["open","save","heartbeat","close"].contains(action),
                  let base = URL(string: address), let scheme = base.scheme, ["http","https"].contains(scheme), base.host != nil,
                  let payload = m["body"] as? [String: Any],
                  let body = try? JSONSerialization.data(withJSONObject: payload) else { return }
            let api = base.appendingPathComponent("api")
            let endpoint = action == "save" ? api.appendingPathComponent("sync") : api.appendingPathComponent("session").appendingPathComponent(action)
            var req = URLRequest(url: endpoint, timeoutInterval: 8)
            req.httpMethod = "POST"; req.httpBody = body
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
            URLSession.shared.dataTask(with: req) { [weak self] data, response, error in
                if let error = error {
                    self?.callback("nativeResponse", [id, ["ok":false,"error":error.localizedDescription]])
                    return
                }
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                let json = data.flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any] ?? [:]
                if status == 200 {
                    self?.callback("nativeResponse", [id, ["ok":true,"data":json]])
                } else {
                    let code = json["code"] as? String ?? ((status == 404 || status == 426) ? "update_required" : "offline")
                    self?.callback("nativeResponse", [id, ["ok":false,"status":status,"code":code,"error":json["error"] as? String ?? "서버 응답 오류"]])
                }
            }.resume()
        }
        func schedule(time: String, silent: Bool) {
            let parts = time.split(separator: ":").compactMap { Int($0) }
            guard parts.count == 2, (0...23).contains(parts[0]), (0...59).contains(parts[1]) else { return }
            let center = UNUserNotificationCenter.current()
            center.requestAuthorization(options:[.alert,.sound,.badge]) { [weak self] granted, _ in
                guard granted else {
                    if !silent { self?.callback("nativeNotice", ["warning","알림 권한 필요","아이폰 설정에서 알림을 허용해 주세요."]) }
                    return
                }
                let ids = (1...7).map { "village.daily.\($0)" }
                center.removePendingNotificationRequests(withIdentifiers:ids)
                let phrases = ["오늘의 작은 발걸음을 기록해 볼까요?","마을 친구들이 기다리고 있어요!","당신의 속도로 모험을 이어가요.","오늘도 소중한 하루를 기록해요.","새로운 코인을 모을 시간이에요.","꾸준히 걸어온 당신을 응원해요!","오늘의 모험에 함께할까요?"].shuffled()
                for weekday in 1...7 {
                    let content = UNMutableNotificationContent()
                    content.title = "마을 모험"
                    content.body = phrases[weekday - 1]
                    content.sound = .default
                    var components = DateComponents()
                    components.weekday = weekday
                    components.hour = parts[0]; components.minute = parts[1]
                    let trigger = UNCalendarNotificationTrigger(dateMatching:components,repeats:true)
                    center.add(UNNotificationRequest(identifier:ids[weekday - 1],content:content,trigger:trigger))
                }
                if !silent { self?.callback("nativeNotice", ["success","매일 알림 설정 완료","매일 \(time)에 알림을 예약했어요."]) }
            }
        }
        func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
            completionHandler([.banner,.sound])
        }
        func export(_ data: String) {
            let file = FileManager.default.temporaryDirectory.appendingPathComponent("village-backup.json")
            guard (try? data.write(to:file,atomically:true,encoding:.utf8)) != nil else { return }
            DispatchQueue.main.async {
                guard let scene = UIApplication.shared.connectedScenes.compactMap({$0 as? UIWindowScene}).first,
                      let controller = scene.windows.first(where: {$0.isKeyWindow})?.rootViewController else { return }
                let sheet = UIActivityViewController(activityItems:[file],applicationActivities:nil)
                sheet.popoverPresentationController?.sourceView = controller.view
                controller.present(sheet,animated:true)
            }
        }
    }
}
