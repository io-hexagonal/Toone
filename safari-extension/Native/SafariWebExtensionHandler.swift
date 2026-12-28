//
//  SafariWebExtensionHandler.swift
//  Toone Safari Extension
//
//  The extension's native side. Safari starts this sandboxed process for
//  each `browser.runtime.sendNativeMessage` call from the extension's
//  JavaScript. It only moves data between that JavaScript and Toone's App
//  Group mailbox (TooneSafariBridge.swift):
//
//    poll           record the profile's check-in (no cookies) and answer
//                   with Toone's pending capture request for this profile;
//    capture.*      store a capture Toone asked for, chunk by chunk, as one
//                   0600 file Toone reads and deletes.
//
//  It never reads cookies itself, never opens a network connection, and
//  never logs anything but counts. A capture is accepted only for a request
//  Toone wrote, for the same Safari profile, before it expires.
//

import Foundation
import SafariServices
import os.log

final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    private static let log = OSLog(subsystem: "io.toone.safari-extension", category: "native")

    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let profileKey = Self.profileKey(item?.userInfo?[SFExtensionProfileKey])
        let message = item?.userInfo?[SFExtensionMessageKey]
        let reply = Self.handle(message, profileKey: profileKey, mailbox: TooneSafariMailbox.appGroup())
        let response = NSExtensionItem()
        response.userInfo = [SFExtensionMessageKey: reply]
        context.completeRequest(returningItems: [response], completionHandler: nil)
    }

    /// `SFExtensionProfileKey` is a UUID (Safari 17+) or absent for the
    /// default profile.
    static func profileKey(_ raw: Any?) -> String? {
        switch raw {
        case nil: return TooneSafariBridge.defaultProfileKey
        case let uuid as UUID: return uuid.uuidString.lowercased()
        case let uuid as NSUUID: return uuid.uuidString.lowercased()
        case let string as String: return TooneSafariBridgeCoding.normalizedProfileKey(string)
        default: return nil
        }
    }

    static func handle(_ object: Any?, profileKey: String?, mailbox: TooneSafariMailbox?, now: Date = Date()) -> [String: Any] {
        guard let object else { return failure("malformed") }
        let message: TooneSafariNativeMessage
        do {
            message = try TooneSafariBridgeCoding.decode(TooneSafariNativeMessage.self, fromMessage: object)
        } catch TooneSafariBridgeError.unsupportedVersion(let version) {
            os_log("rejected message with protocol v%{public}d", log: log, type: .error, version)
            return failure("unsupported-version")
        } catch {
            return failure("malformed")
        }
        guard let profileKey else { return failure("unknown-profile") }
        guard let mailbox else {
            os_log("no App Group container", log: log, type: .error)
            return failure("no-container")
        }
        let version = message.extensionVersion ?? "unknown"
        let access = message.websiteAccess ?? .none

        do {
            switch message.type {
            case .poll:
                try mailbox.recordProfile(TooneSafariProfileReport(
                    v: TooneSafariBridge.protocolVersion, profileKey: profileKey,
                    lastSeen: now.timeIntervalSince1970, extensionVersion: version, websiteAccess: access
                ))
                mailbox.purgeExpired(now: now)
                if let request = mailbox.pendingRequest(forProfile: profileKey, now: now) {
                    return success(["request": ["requestId": request.requestId]])
                }
                return success(["request": NSNull()])

            case .captureBegin:
                try mailbox.beginCapture(
                    requestId: message.requestId ?? "", profileKey: profileKey,
                    chunks: message.chunks ?? -1, total: message.total ?? -1,
                    extensionVersion: version, websiteAccess: access,
                    skippedPrivateStores: message.skippedPrivateStores ?? 0,
                    skippedPartitioned: message.skippedPartitioned ?? 0, now: now
                )
                return success([:])

            case .captureChunk:
                try mailbox.stageChunk(
                    requestId: message.requestId ?? "", profileKey: profileKey,
                    index: message.index ?? -1, cookies: message.cookies ?? [], now: now
                )
                return success([:])

            case .captureEnd:
                let count = try mailbox.finishCapture(requestId: message.requestId ?? "", profileKey: profileKey, now: now)
                os_log("capture stored: %{public}d cookie(s)", log: log, type: .info, count)
                return success(["count": count])

            case .captureFail:
                try mailbox.failCapture(
                    requestId: message.requestId ?? "", profileKey: profileKey,
                    failure: message.reason ?? .other, extensionVersion: version, websiteAccess: access, now: now
                )
                return success([:])
            }
        } catch let error as TooneSafariBridgeError {
            return failure(code(error))
        } catch {
            return failure("failed")
        }
    }

    private static func success(_ fields: [String: Any]) -> [String: Any] {
        var reply = fields
        reply["v"] = TooneSafariBridge.protocolVersion
        reply["ok"] = true
        return reply
    }

    private static func failure(_ code: String) -> [String: Any] {
        ["v": TooneSafariBridge.protocolVersion, "ok": false, "error": code]
    }

    private static func code(_ error: TooneSafariBridgeError) -> String {
        switch error {
        case .unsupportedVersion: return "unsupported-version"
        case .malformed: return "malformed"
        case .noContainer: return "no-container"
        case .unknownRequest: return "unknown-request"
        case .incompleteCapture: return "incomplete-capture"
        case .fileSystem: return "file-system"
        }
    }
}
