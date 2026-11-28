import Foundation
import Capacitor

/// The page's `Speech` plugin: start listening with the names it should expect, stop, and hear back
/// `status`, `partial`, `final` and `error` events. All the listening itself is in SpeechBridge.
@objc(SpeechPlugin)
public class SpeechPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "SpeechPlugin"
    public let jsName = "Speech"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise)
    ]

    private var speech: SpeechBridge?

    @objc func start(_ call: CAPPluginCall) {
        let terms = call.getArray("terms", String.self) ?? []
        let locale = call.getString("locale") ?? "en-US"
        Task { @MainActor in
            self.bridgeToSpeech().start(terms: terms, localeID: locale)
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        Task { @MainActor in
            self.bridgeToSpeech().stopFromPage()
            call.resolve()
        }
    }

    @MainActor private func bridgeToSpeech() -> SpeechBridge {
        if let speech { return speech }
        let made = SpeechBridge()
        made.onEvent = { [weak self] type, payload in self?.notifyListeners(type, data: payload) }
        speech = made
        return made
    }
}
