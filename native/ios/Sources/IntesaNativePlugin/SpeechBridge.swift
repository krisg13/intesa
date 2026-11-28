import Foundation
import AVFoundation
import Speech

/// Listens and reports words as they arrive.
///
/// First choice, on iOS 26 and later: Apple's on-device SpeechAnalyzer with the dictation transcriber, which is built
/// for short utterances and accepts contextual strings. The page sends the names, companies and places already on the
/// person's map so they are heard correctly, and audio never leaves the phone.
/// Otherwise: the older SFSpeechRecognizer (also takes contextual strings), used on earlier systems, in the Simulator,
/// and on a device without the speech model.
/// Ends on its own after a pause, or when the page says stop.
@MainActor
final class SpeechBridge {
    /// (type, payload) → the page. Types: status, partial, final, error.
    var onEvent: ((String, [String: Any]) -> Void)?

    // One engine for the life of the app: tearing one down and building another between listens
    // trips Core Audio's remote I/O on the Simulator and costs time on a device.
    private let engine = AVAudioEngine()
    private var tapInstalled = false
    private var sessionReady = false
    /// An AnalyzerSession while the iOS 26 path is in use. Held untyped because the class cannot be named on earlier systems.
    private var analyzerSession: AnyObject?
    private var legacyRequest: SFSpeechAudioBufferRecognitionRequest?
    private var legacyTask: SFSpeechRecognitionTask?
    private var pauseTask: Task<Void, Never>?
    private var committed = ""      // finalised segments so far
    private var volatile = ""       // the segment still being heard
    fileprivate(set) var running = false
    private(set) var engineName = ""

    private let pauseSeconds: Double = 1.8

    func start(terms: [String], localeID: String) {
        Task { await begin(terms: terms, localeID: localeID) }
    }

    func stopFromPage() {
        Task { await finish(report: true) }
    }

    // MARK: - lifecycle

    private func begin(terms: [String], localeID: String) async {
        await finish(report: false)
        committed = ""; volatile = ""

        guard await micAllowed() else {
            emit("error", ["message": "Intesa needs the microphone. Allow it in Settings, or type what you would have said."])
            return
        }
        let terms = Array(terms.prefix(100))
        var started = false
        if #available(iOS 26.0, *) {
            let session = AnalyzerSession()
            analyzerSession = session
            do {
                try await session.start(terms: terms, localeID: localeID, owner: self)
                engineName = "SpeechAnalyzer"
                started = true
            } catch {
                await finish(report: false)
            }
        }
        if !started {
            do {
                try await startLegacy(terms: terms, locale: Locale(identifier: localeID))
                engineName = "SFSpeechRecognizer"
            } catch {
                await finish(report: false)
                emit("error", ["message": "Listening is unavailable here. Type it instead."])
                return
            }
        }
        running = true
        emit("status", ["message": "Listening…"])
    }

    /// Older recogniser: before iOS 26, the Simulator, or a device without the model.
    private func startLegacy(terms: [String], locale: Locale) async throws {
        let status = await withCheckedContinuation { (c: CheckedContinuation<SFSpeechRecognizerAuthorizationStatus, Never>) in
            SFSpeechRecognizer.requestAuthorization { c.resume(returning: $0) }
        }
        guard status == .authorized else { throw BridgeError.notAuthorized }
        guard let recognizer = SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer(), recognizer.isAvailable else {
            throw BridgeError.unavailable
        }
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.shouldReportPartialResults = true
        request.taskHint = .dictation
        request.contextualStrings = terms
        legacyRequest = request

        try startAudio { buffer in request.append(buffer) }

        legacyTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
            Task { @MainActor in
                guard let self, self.running else { return }
                if let result { self.heard(result.bestTranscription.formattedString, isFinal: result.isFinal, wholeTranscript: true) }
                if error != nil { await self.fail("Could not hear you. Type it instead.") }
            }
        }
    }

    fileprivate func heard(_ text: String, isFinal: Bool, wholeTranscript: Bool) {
        if wholeTranscript { committed = ""; volatile = text; if isFinal { committed = text; volatile = "" } }
        else if isFinal { committed = joined(committed, text); volatile = "" }
        else { volatile = text }
        emit("partial", ["text": joined(committed, volatile)])
        // A pause after something was said ends the turn.
        pauseTask?.cancel()
        guard !joined(committed, volatile).isEmpty else { return }
        pauseTask = Task { [weak self] in
            try? await Task.sleep(for: .seconds(self?.pauseSeconds ?? 1.8))
            guard !Task.isCancelled else { return }
            await self?.finish(report: true)
        }
    }

    fileprivate func fail(_ message: String) async {
        await finish(report: false)
        emit("error", ["message": message])
    }

    /// Stop the microphone, let the recogniser flush, and (optionally) hand the page the sentence.
    private func finish(report: Bool) async {
        pauseTask?.cancel(); pauseTask = nil
        let wasRunning = running
        running = false
        if tapInstalled { engine.inputNode.removeTap(onBus: 0); tapInstalled = false }
        if engine.isRunning { engine.stop() }
        legacyRequest?.endAudio(); legacyRequest = nil
        legacyTask?.cancel(); legacyTask = nil
        if #available(iOS 26.0, *), let session = analyzerSession as? AnalyzerSession {
            await session.finish(flush: wasRunning)
        }
        analyzerSession = nil
        if report {
            emit("final", ["text": joined(committed, volatile)])
        }
    }

    // MARK: - audio

    fileprivate func startAudio(_ sink: @escaping @Sendable (AVAudioPCMBuffer) -> Void) throws {
        if !sessionReady {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: [.duckOthers])
            try session.setActive(true, options: [])
            sessionReady = true
        }
        let node = engine.inputNode
        let micFormat = node.outputFormat(forBus: 0)
        if tapInstalled { node.removeTap(onBus: 0) }
        node.installTap(onBus: 0, bufferSize: 4096, format: micFormat) { buffer, _ in sink(buffer) }
        tapInstalled = true
        engine.prepare()
        try engine.start()
    }

    // MARK: - helpers

    private func micAllowed() async -> Bool {
        switch AVAudioApplication.shared.recordPermission {
        case .granted: return true
        case .denied: return false
        default: return await AVAudioApplication.requestRecordPermission()
        }
    }

    private func joined(_ a: String, _ b: String) -> String {
        let x = a.trimmingCharacters(in: .whitespaces), y = b.trimmingCharacters(in: .whitespaces)
        if x.isEmpty { return y }
        if y.isEmpty { return x }
        return x + " " + y
    }

    fileprivate func emit(_ type: String, _ payload: [String: Any]) { onEvent?(type, payload) }

    enum BridgeError: Error { case noAudioFormat, notAuthorized, unavailable }
}

/// The iOS 26 on-device path, kept apart so the rest of the bridge runs on earlier systems.
@available(iOS 26.0, *)
@MainActor
private final class AnalyzerSession {
    private var analyzer: SpeechAnalyzer?
    private var transcriber: DictationTranscriber?
    private var input: AsyncStream<AnalyzerInput>.Continuation?
    private var resultsTask: Task<Void, Never>?

    func start(terms: [String], localeID: String, owner: SpeechBridge) async throws {
        let locale = await Self.pickLocale(localeID)
        let transcriber = DictationTranscriber(
            locale: locale,
            contentHints: [.shortForm],
            transcriptionOptions: [],
            reportingOptions: [.volatileResults],
            attributeOptions: []
        )
        self.transcriber = transcriber

        // The speech model lives in system storage; fetch it once per language.
        if let request = try await AssetInventory.assetInstallationRequest(supporting: [transcriber]) {
            owner.emit("status", ["message": "Getting the speech model…"])
            try await request.downloadAndInstall()
        }

        let analyzer = SpeechAnalyzer(modules: [transcriber])
        self.analyzer = analyzer

        // Names and places from the person's own map: the single biggest accuracy lever for this app.
        if !terms.isEmpty {
            let context = AnalysisContext()
            context.contextualStrings = [.general: terms]
            try await analyzer.setContext(context)
        }

        guard let format = await SpeechAnalyzer.bestAvailableAudioFormat(compatibleWith: [transcriber]) else {
            throw SpeechBridge.BridgeError.noAudioFormat
        }
        let (stream, continuation) = AsyncStream<AnalyzerInput>.makeStream()
        input = continuation

        resultsTask = Task { [weak owner] in
            do {
                for try await result in transcriber.results {
                    let text = String(result.text.characters)
                    owner?.heard(text, isFinal: result.isFinal, wholeTranscript: false)
                }
            } catch {
                if owner?.running == true { await owner?.fail("Could not hear you. Type it instead.") }
            }
        }

        try owner.startAudio { buffer in
            guard let out = Self.convert(buffer, to: format) else { return }
            continuation.yield(AnalyzerInput(buffer: out))
        }
        try await analyzer.start(inputSequence: stream)
    }

    /// Close the audio stream and, if words were being heard, let the analyzer finish what it has.
    func finish(flush: Bool) async {
        input?.finish(); input = nil
        if let analyzer, flush {
            try? await analyzer.finalizeAndFinishThroughEndOfInput()
        }
        resultsTask?.cancel(); resultsTask = nil
        analyzer = nil
        transcriber = nil
    }

    private static func pickLocale(_ id: String) async -> Locale {
        let wanted = Locale(identifier: id)
        let supported = await DictationTranscriber.supportedLocales
        if let exact = supported.first(where: { $0.identifier(.bcp47) == wanted.identifier(.bcp47) }) { return exact }
        if let sameLanguage = supported.first(where: { $0.language.languageCode == wanted.language.languageCode }) { return sameLanguage }
        return supported.first(where: { $0.identifier(.bcp47) == "en-US" }) ?? wanted
    }

    nonisolated private static func convert(_ buffer: AVAudioPCMBuffer, to format: AVAudioFormat) -> AVAudioPCMBuffer? {
        if buffer.format == format { return buffer }
        guard let converter = AVAudioConverter(from: buffer.format, to: format) else { return nil }
        let ratio = format.sampleRate / buffer.format.sampleRate
        let frames = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 16
        guard let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: frames) else { return nil }
        var consumed = false
        var err: NSError?
        converter.convert(to: out, error: &err) { _, status in
            if consumed { status.pointee = .noDataNow; return nil }
            consumed = true; status.pointee = .haveData; return buffer
        }
        return (err == nil && out.frameLength > 0) ? out : nil
    }
}
