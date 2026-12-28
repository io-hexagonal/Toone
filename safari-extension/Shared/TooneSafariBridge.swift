//
//  TooneSafariBridge.swift
//  Toone Safari Extension
//
//  The versioned protocol between the extension's native handler and the
//  Toone app, and the App Group "mailbox" both sides read and write.
//  Compiled by BOTH the extension (appex) and the Toone app. Foundation only:
//  nothing here may reference code outside this folder. See PROTOCOL.md.
//
//  Files never hold more than one capture, live in a 0700 directory, are
//  written 0600, and are deleted by Toone as soon as it reads them. Nothing
//  in this file logs or prints a cookie.
//

import Foundation

// MARK: - Constants

enum TooneSafariBridge {
    /// The only protocol version this build reads and writes.
    static let protocolVersion = 1
    /// Info.plist key (app and extension) holding the shared App Group id.
    static let appGroupInfoKey = "TooneSafariAppGroup"
    /// Directory inside the App Group container.
    static let directoryName = "TooneSafariBridge"
    /// Profile key used when Safari sends no `SFExtensionProfileKey`
    /// (the default "Personal" profile).
    static let defaultProfileKey = "default"
    /// `SFSafariApplication.dispatchMessage` name that wakes the extension.
    static let wakeMessageName = "toone.capture-requested"
    /// A request older than this is ignored and deleted.
    static let requestLifetime: TimeInterval = 120
    /// An unread result older than this is deleted unread.
    static let resultLifetime: TimeInterval = 120
    /// Upper bounds that keep a malformed or hostile message from filling
    /// the disk. A real Safari profile holds a few thousand cookies.
    static let maxCookiesPerCapture = 50_000
    static let maxChunksPerCapture = 500
}

// MARK: - Wire types

/// Website access the extension holds in one Safari profile.
struct TooneSafariWebsiteAccess: Codable, Equatable, Sendable {
    /// Granted "*://*/*" (every website).
    var allSites: Bool
    /// Number of granted host patterns (0 = none).
    var siteCount: Int

    static let none = TooneSafariWebsiteAccess(allSites: false, siteCount: 0)

    var hasAny: Bool { allSites || siteCount > 0 }
}

/// One cookie exactly as the WebExtensions `cookies` API reports it,
/// normalized. `expires` is seconds since 1970, nil for session cookies.
struct TooneSafariCookie: Codable, Equatable, Sendable {
    enum SameSite: String, Codable, Sendable {
        case none, lax, strict, unspecified

        init(from decoder: Decoder) throws {
            let raw = try decoder.singleValueContainer().decode(String.self)
            self = SameSite(rawValue: raw) ?? .unspecified
        }
    }

    var name: String
    var value: String
    var domain: String
    var hostOnly: Bool
    var path: String
    var secure: Bool
    var httpOnly: Bool
    var sameSite: SameSite
    var session: Bool
    var expires: Double?
}

/// Written by Toone, read by the extension's native handler.
struct TooneSafariCaptureRequest: Codable, Equatable, Sendable {
    var v: Int
    var requestId: String
    /// "default" or a lowercase Safari profile UUID.
    var profileKey: String
    var createdAt: Double
    var expiresAt: Double

    static func make(profileKey: String, now: Date = Date()) -> Self {
        Self(
            v: TooneSafariBridge.protocolVersion,
            requestId: UUID().uuidString.lowercased(),
            profileKey: profileKey,
            createdAt: now.timeIntervalSince1970,
            expiresAt: now.addingTimeInterval(TooneSafariBridge.requestLifetime).timeIntervalSince1970
        )
    }

    func isExpired(at now: Date) -> Bool { now.timeIntervalSince1970 >= expiresAt }
}

/// Written by the native handler each time the extension checks in. Never
/// carries cookies; Toone uses it to list profiles and website access.
struct TooneSafariProfileReport: Codable, Equatable, Sendable {
    var v: Int
    var profileKey: String
    var lastSeen: Double
    var extensionVersion: String
    var websiteAccess: TooneSafariWebsiteAccess
}

/// Written by the native handler, read once and deleted by Toone.
struct TooneSafariCaptureResult: Codable, Equatable, Sendable {
    enum Failure: String, Codable, Sendable {
        /// The extension has no website access in this profile.
        case noWebsiteAccess = "no-website-access"
        /// `browser.cookies` failed or is unavailable.
        case cookiesUnavailable = "cookies-unavailable"
        /// Anything else, including values from a newer extension.
        case other

        init(from decoder: Decoder) throws {
            let raw = try decoder.singleValueContainer().decode(String.self)
            self = Failure(rawValue: raw) ?? .other
        }
    }

    var v: Int
    var requestId: String
    var profileKey: String
    var capturedAt: Double
    var extensionVersion: String
    var websiteAccess: TooneSafariWebsiteAccess
    var cookies: [TooneSafariCookie]
    /// Private (incognito) cookie stores the extension skipped.
    var skippedPrivateStores: Int
    /// Partitioned cookies the extension skipped (not supported in v1).
    var skippedPartitioned: Int
    var failure: Failure?
}

// MARK: - Decoding with a version gate

enum TooneSafariBridgeError: Error, Equatable {
    /// The payload's `v` is not `protocolVersion`.
    case unsupportedVersion(Int)
    /// Not JSON, or missing required fields.
    case malformed
    /// No App Group container (missing entitlement or Info.plist key).
    case noContainer
    /// The capture names a request that doesn't exist, expired, or belongs
    /// to another Safari profile.
    case unknownRequest
    /// Chunks missing, duplicated or over the limits.
    case incompleteCapture
    case fileSystem(String)
}

enum TooneSafariBridgeCoding {
    private struct VersionProbe: Decodable { var v: Int }

    static func decode<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        let version: Int
        do {
            version = try JSONDecoder().decode(VersionProbe.self, from: data).v
        } catch {
            throw TooneSafariBridgeError.malformed
        }
        guard version == TooneSafariBridge.protocolVersion else {
            throw TooneSafariBridgeError.unsupportedVersion(version)
        }
        do {
            return try JSONDecoder().decode(T.self, from: data)
        } catch {
            throw TooneSafariBridgeError.malformed
        }
    }

    /// Decodes a message dictionary handed over by Safari (JSON-compatible
    /// Foundation objects).
    static func decode<T: Decodable>(_ type: T.Type, fromMessage object: Any) throws -> T {
        guard JSONSerialization.isValidJSONObject(object),
              let data = try? JSONSerialization.data(withJSONObject: object) else {
            throw TooneSafariBridgeError.malformed
        }
        return try decode(type, from: data)
    }

    static func encode<T: Encodable>(_ value: T) throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys]
        return try encoder.encode(value)
    }

    /// "default" or a UUID, lowercased. Anything else is rejected so a value
    /// never becomes a path component it shouldn't.
    static func normalizedProfileKey(_ raw: String?) -> String? {
        guard let raw, !raw.isEmpty else { return TooneSafariBridge.defaultProfileKey }
        if raw == TooneSafariBridge.defaultProfileKey { return raw }
        return UUID(uuidString: raw).map { $0.uuidString.lowercased() }
    }

    static func isValidRequestID(_ raw: String) -> Bool {
        UUID(uuidString: raw) != nil && raw == raw.lowercased()
    }
}

// MARK: - Messages from the extension's JavaScript

/// Every message the JavaScript sends with `browser.runtime.sendNativeMessage`.
struct TooneSafariNativeMessage: Decodable, Sendable {
    enum Kind: String, Decodable, Sendable {
        /// Check in: report access, ask for a pending request.
        case poll
        case captureBegin = "capture.begin"
        case captureChunk = "capture.chunk"
        case captureEnd = "capture.end"
        case captureFail = "capture.fail"
    }

    var v: Int
    var type: Kind
    var requestId: String?
    var extensionVersion: String?
    var websiteAccess: TooneSafariWebsiteAccess?
    var index: Int?
    var chunks: Int?
    var total: Int?
    var cookies: [TooneSafariCookie]?
    var skippedPrivateStores: Int?
    var skippedPartitioned: Int?
    var reason: TooneSafariCaptureResult.Failure?
}

// MARK: - Mailbox (App Group files)

/// The App Group directory layout:
///
///     TooneSafariBridge/            0700
///       profiles/<profileKey>.json  profile check-ins (no cookies)
///       requests/<requestId>.json   capture requests (Toone writes)
///       staging/<requestId>/        chunks while a capture arrives
///       results/<requestId>.json    one finished capture (Toone reads + deletes)
struct TooneSafariMailbox {
    let root: URL
    private let fileManager = FileManager.default

    init(root: URL) {
        self.root = root
    }

    /// The mailbox in the App Group named by this bundle's Info.plist.
    static func appGroup(bundle: Bundle = .main) -> TooneSafariMailbox? {
        guard let group = bundle.object(forInfoDictionaryKey: TooneSafariBridge.appGroupInfoKey) as? String,
              !group.isEmpty, !group.contains("$("),
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group) else {
            return nil
        }
        return TooneSafariMailbox(root: container.appendingPathComponent(TooneSafariBridge.directoryName, isDirectory: true))
    }

    var profilesDirectory: URL { root.appendingPathComponent("profiles", isDirectory: true) }
    var requestsDirectory: URL { root.appendingPathComponent("requests", isDirectory: true) }
    var stagingDirectory: URL { root.appendingPathComponent("staging", isDirectory: true) }
    var resultsDirectory: URL { root.appendingPathComponent("results", isDirectory: true) }

    func prepare() throws {
        for directory in [root, profilesDirectory, requestsDirectory, stagingDirectory, resultsDirectory] {
            try makePrivateDirectory(directory)
        }
    }

    // MARK: Requests (Toone writes, extension reads)

    func writeRequest(_ request: TooneSafariCaptureRequest) throws {
        guard TooneSafariBridgeCoding.isValidRequestID(request.requestId) else { throw TooneSafariBridgeError.malformed }
        try prepare()
        try writePrivately(TooneSafariBridgeCoding.encode(request), to: requestURL(request.requestId))
    }

    func request(id: String) -> TooneSafariCaptureRequest? {
        guard TooneSafariBridgeCoding.isValidRequestID(id),
              let data = try? Data(contentsOf: requestURL(id)) else { return nil }
        return try? TooneSafariBridgeCoding.decode(TooneSafariCaptureRequest.self, from: data)
    }

    /// The oldest unexpired request for `profileKey`, if any.
    func pendingRequest(forProfile profileKey: String, now: Date = Date()) -> TooneSafariCaptureRequest? {
        let urls = (try? fileManager.contentsOfDirectory(at: requestsDirectory, includingPropertiesForKeys: nil)) ?? []
        return urls
            .filter { $0.pathExtension == "json" }
            .compactMap { request(id: $0.deletingPathExtension().lastPathComponent) }
            .filter { $0.profileKey == profileKey && !$0.isExpired(at: now) }
            .min { $0.createdAt < $1.createdAt }
    }

    func removeRequest(id: String) {
        guard TooneSafariBridgeCoding.isValidRequestID(id) else { return }
        try? fileManager.removeItem(at: requestURL(id))
    }

    // MARK: Profile check-ins (extension writes, Toone reads)

    func recordProfile(_ report: TooneSafariProfileReport) throws {
        guard let key = TooneSafariBridgeCoding.normalizedProfileKey(report.profileKey), key == report.profileKey else {
            throw TooneSafariBridgeError.malformed
        }
        try prepare()
        try writePrivately(TooneSafariBridgeCoding.encode(report), to: profilesDirectory.appendingPathComponent("\(key).json"))
    }

    func profiles() -> [TooneSafariProfileReport] {
        let urls = (try? fileManager.contentsOfDirectory(at: profilesDirectory, includingPropertiesForKeys: nil)) ?? []
        return urls
            .filter { $0.pathExtension == "json" }
            .compactMap { try? Data(contentsOf: $0) }
            .compactMap { try? TooneSafariBridgeCoding.decode(TooneSafariProfileReport.self, from: $0) }
            .sorted { lhs, rhs in
                if lhs.profileKey == TooneSafariBridge.defaultProfileKey { return rhs.profileKey != lhs.profileKey }
                if rhs.profileKey == TooneSafariBridge.defaultProfileKey { return false }
                return lhs.profileKey < rhs.profileKey
            }
    }

    // MARK: Captures (extension writes in chunks, Toone reads once)

    /// Starts a capture for an existing, unexpired request of this profile.
    func beginCapture(
        requestId: String, profileKey: String, chunks: Int, total: Int,
        extensionVersion: String, websiteAccess: TooneSafariWebsiteAccess,
        skippedPrivateStores: Int, skippedPartitioned: Int, now: Date = Date()
    ) throws {
        try validate(requestId: requestId, profileKey: profileKey, now: now)
        guard chunks >= 0, chunks <= TooneSafariBridge.maxChunksPerCapture,
              total >= 0, total <= TooneSafariBridge.maxCookiesPerCapture else {
            throw TooneSafariBridgeError.incompleteCapture
        }
        let staging = stagingURL(requestId)
        try? fileManager.removeItem(at: staging)
        try makePrivateDirectory(staging)
        let header = TooneSafariCaptureResult(
            v: TooneSafariBridge.protocolVersion, requestId: requestId, profileKey: profileKey,
            capturedAt: now.timeIntervalSince1970, extensionVersion: extensionVersion,
            websiteAccess: websiteAccess, cookies: [], skippedPrivateStores: skippedPrivateStores,
            skippedPartitioned: skippedPartitioned, failure: nil
        )
        try writePrivately(TooneSafariBridgeCoding.encode(header), to: staging.appendingPathComponent("header.json"))
        try writePrivately(TooneSafariBridgeCoding.encode(ChunkCount(v: TooneSafariBridge.protocolVersion, chunks: chunks, total: total)),
                           to: staging.appendingPathComponent("count.json"))
    }

    func stageChunk(requestId: String, profileKey: String, index: Int, cookies: [TooneSafariCookie], now: Date = Date()) throws {
        try validate(requestId: requestId, profileKey: profileKey, now: now)
        let staging = stagingURL(requestId)
        guard fileManager.fileExists(atPath: staging.appendingPathComponent("header.json").path),
              index >= 0, index < TooneSafariBridge.maxChunksPerCapture else {
            throw TooneSafariBridgeError.incompleteCapture
        }
        let chunk = Chunk(v: TooneSafariBridge.protocolVersion, index: index, cookies: cookies)
        try writePrivately(TooneSafariBridgeCoding.encode(chunk), to: staging.appendingPathComponent(String(format: "chunk-%04d.json", index)))
    }

    /// Joins the chunks into one result file, then removes the staging
    /// folder and the request. Returns the cookie count.
    @discardableResult
    func finishCapture(requestId: String, profileKey: String, now: Date = Date()) throws -> Int {
        try validate(requestId: requestId, profileKey: profileKey, now: now)
        let staging = stagingURL(requestId)
        defer { try? fileManager.removeItem(at: staging) }
        guard let headerData = try? Data(contentsOf: staging.appendingPathComponent("header.json")),
              let countData = try? Data(contentsOf: staging.appendingPathComponent("count.json")) else {
            throw TooneSafariBridgeError.incompleteCapture
        }
        var result = try TooneSafariBridgeCoding.decode(TooneSafariCaptureResult.self, from: headerData)
        let count = try TooneSafariBridgeCoding.decode(ChunkCount.self, from: countData)
        var cookies: [TooneSafariCookie] = []
        for index in 0..<count.chunks {
            guard let data = try? Data(contentsOf: staging.appendingPathComponent(String(format: "chunk-%04d.json", index))) else {
                throw TooneSafariBridgeError.incompleteCapture
            }
            let chunk = try TooneSafariBridgeCoding.decode(Chunk.self, from: data)
            guard chunk.index == index else { throw TooneSafariBridgeError.incompleteCapture }
            cookies.append(contentsOf: chunk.cookies)
        }
        guard cookies.count == count.total else { throw TooneSafariBridgeError.incompleteCapture }
        result.cookies = cookies
        result.capturedAt = now.timeIntervalSince1970
        try prepare()
        try writePrivately(TooneSafariBridgeCoding.encode(result), to: resultURL(requestId))
        removeRequest(id: requestId)
        return cookies.count
    }

    /// Records a failed capture so Toone can explain it instead of waiting.
    func failCapture(
        requestId: String, profileKey: String, failure: TooneSafariCaptureResult.Failure,
        extensionVersion: String, websiteAccess: TooneSafariWebsiteAccess, now: Date = Date()
    ) throws {
        try validate(requestId: requestId, profileKey: profileKey, now: now)
        try? fileManager.removeItem(at: stagingURL(requestId))
        let result = TooneSafariCaptureResult(
            v: TooneSafariBridge.protocolVersion, requestId: requestId, profileKey: profileKey,
            capturedAt: now.timeIntervalSince1970, extensionVersion: extensionVersion,
            websiteAccess: websiteAccess, cookies: [], skippedPrivateStores: 0, skippedPartitioned: 0, failure: failure
        )
        try prepare()
        try writePrivately(TooneSafariBridgeCoding.encode(result), to: resultURL(requestId))
        removeRequest(id: requestId)
    }

    /// Reads the result for `requestId` and deletes the file in the same
    /// step, whether or not it decodes. Nil while it hasn't arrived.
    func takeResult(requestId: String) throws -> TooneSafariCaptureResult? {
        guard TooneSafariBridgeCoding.isValidRequestID(requestId) else { throw TooneSafariBridgeError.malformed }
        let url = resultURL(requestId)
        guard fileManager.fileExists(atPath: url.path) else { return nil }
        let data = try? Data(contentsOf: url)
        try? fileManager.removeItem(at: url)
        guard let data else { throw TooneSafariBridgeError.malformed }
        let result = try TooneSafariBridgeCoding.decode(TooneSafariCaptureResult.self, from: data)
        guard result.requestId == requestId else { throw TooneSafariBridgeError.unknownRequest }
        return result
    }

    /// Deletes expired requests, abandoned staging folders and unread
    /// results. Profile check-ins are kept (they hold no cookies).
    func purgeExpired(now: Date = Date()) {
        let limit = now.addingTimeInterval(-max(TooneSafariBridge.requestLifetime, TooneSafariBridge.resultLifetime))
        for directory in [requestsDirectory, stagingDirectory, resultsDirectory] {
            let urls = (try? fileManager.contentsOfDirectory(
                at: directory, includingPropertiesForKeys: [.contentModificationDateKey]
            )) ?? []
            for url in urls {
                let modified = (try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate) ?? .distantPast
                let expiredRequest = directory == requestsDirectory
                    && (request(id: url.deletingPathExtension().lastPathComponent)?.isExpired(at: now) ?? true)
                if modified < limit || expiredRequest {
                    try? fileManager.removeItem(at: url)
                }
            }
        }
    }

    /// Removes everything with cookies in it (requests, staging, results).
    func removeAllCaptures() {
        for directory in [requestsDirectory, stagingDirectory, resultsDirectory] {
            try? fileManager.removeItem(at: directory)
        }
    }

    // MARK: Private

    private struct ChunkCount: Codable { var v: Int; var chunks: Int; var total: Int }
    private struct Chunk: Codable { var v: Int; var index: Int; var cookies: [TooneSafariCookie] }

    private func requestURL(_ id: String) -> URL { requestsDirectory.appendingPathComponent("\(id).json") }
    private func resultURL(_ id: String) -> URL { resultsDirectory.appendingPathComponent("\(id).json") }
    private func stagingURL(_ id: String) -> URL { stagingDirectory.appendingPathComponent(id, isDirectory: true) }

    private func validate(requestId: String, profileKey: String, now: Date) throws {
        guard TooneSafariBridgeCoding.isValidRequestID(requestId),
              let request = request(id: requestId),
              request.profileKey == profileKey,
              !request.isExpired(at: now) else {
            throw TooneSafariBridgeError.unknownRequest
        }
    }

    private func makePrivateDirectory(_ url: URL) throws {
        do {
            try fileManager.createDirectory(at: url, withIntermediateDirectories: true, attributes: [.posixPermissions: 0o700])
            try fileManager.setAttributes([.posixPermissions: 0o700], ofItemAtPath: url.path)
        } catch {
            throw TooneSafariBridgeError.fileSystem((error as NSError).localizedDescription)
        }
    }

    /// Writes `data` to a 0600 temporary file next to `url`, then renames it
    /// into place, so a reader never sees a partial file.
    private func writePrivately(_ data: Data, to url: URL) throws {
        let temporary = url.deletingLastPathComponent()
            .appendingPathComponent(".\(UUID().uuidString.lowercased()).tmp")
        guard fileManager.createFile(atPath: temporary.path, contents: nil, attributes: [.posixPermissions: 0o600]) else {
            throw TooneSafariBridgeError.fileSystem("could not create a file")
        }
        do {
            let handle = try FileHandle(forWritingTo: temporary)
            try handle.write(contentsOf: data)
            try handle.close()
            if rename(temporary.path, url.path) != 0 {
                throw TooneSafariBridgeError.fileSystem(String(cString: strerror(errno)))
            }
        } catch {
            try? fileManager.removeItem(at: temporary)
            if let bridgeError = error as? TooneSafariBridgeError { throw bridgeError }
            throw TooneSafariBridgeError.fileSystem((error as NSError).localizedDescription)
        }
    }
}
