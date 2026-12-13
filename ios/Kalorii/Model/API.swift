import Foundation
import Security

nonisolated struct APIError: LocalizedError, Sendable, Equatable {
    let status: Int
    let message: String

    var errorDescription: String? { message }

    static let offline = APIError(status: 0, message: "Нет связи с сервером. Попробуй ещё раз.")
    static let strange = APIError(status: 0, message: "Сервер ответил что-то странное. Попробуй ещё раз.")
}

nonisolated enum JSON: Encodable, Sendable, ExpressibleByStringLiteral, ExpressibleByIntegerLiteral, ExpressibleByBooleanLiteral,
    ExpressibleByDictionaryLiteral, ExpressibleByArrayLiteral, ExpressibleByNilLiteral {
    case string(String), int(Int), bool(Bool), null, array([JSON]), object([String: JSON])

    init(stringLiteral value: String) { self = .string(value) }
    init(integerLiteral value: Int) { self = .int(value) }
    init(booleanLiteral value: Bool) { self = .bool(value) }
    init(dictionaryLiteral elements: (String, JSON)...) { self = .object(Dictionary(elements, uniquingKeysWith: { $1 })) }
    init(arrayLiteral elements: JSON...) { self = .array(elements) }
    init(nilLiteral: ()) { self = .null }

    func encode(to encoder: Encoder) throws {
        var container = encoder.singleValueContainer()
        switch self {
        case .string(let value): try container.encode(value)
        case .int(let value): try container.encode(value)
        case .bool(let value): try container.encode(value)
        case .null: try container.encodeNil()
        case .array(let value): try container.encode(value)
        case .object(let value): try container.encode(value)
        }
    }
}

nonisolated struct Failure: Decodable, Sendable {
    let error: String?
}

nonisolated struct API: Sendable {
    let origin: URL
    let session: String?

    static let decoder: JSONDecoder = {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        return decoder
    }()

    func url(_ path: String) -> URL {
        URL(string: path, relativeTo: origin)?.absoluteURL ?? origin
    }

    func get<T: Decodable & Sendable>(_ path: String) async throws -> T {
        try await send(request(path))
    }

    func post<T: Decodable & Sendable>(_ path: String, _ body: JSON = [:]) async throws -> T {
        var request = request(path)
        request.httpMethod = "POST"
        request.httpBody = try JSONEncoder().encode(body)
        return try await send(request)
    }

    private func request(_ path: String) -> URLRequest {
        var request = URLRequest(url: url("/api/food\(path)"), cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 60)
        request.setValue("application/json", forHTTPHeaderField: "content-type")
        if let session { request.setValue("Session \(session)", forHTTPHeaderField: "authorization") }
        return request
    }

    private func send<T: Decodable & Sendable>(_ request: URLRequest) async throws -> T {
        let data: Data, response: URLResponse
        do {
            (data, response) = try await URLSession.shared.data(for: request)
        } catch {
            if (error as? URLError)?.code == .cancelled || error is CancellationError { throw CancellationError() }
            throw APIError.offline
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let message = (try? Self.decoder.decode(Failure.self, from: data))?.error ?? "Сервер не ответил. Попробуй ещё раз."
            throw APIError(status: status, message: message)
        }
        do {
            return try Self.decoder.decode(T.self, from: data)
        } catch {
            throw APIError.strange
        }
    }
}

nonisolated enum Keychain {
    private static let service = "ru.broodmother.kalorii"

    private static func query(_ account: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    }

    static func read(_ account: String) -> String? {
        var query = query(account)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    static func write(_ account: String, _ value: String?) {
        SecItemDelete(query(account) as CFDictionary)
        guard let value else { return }
        var item = query(account)
        item[kSecValueData as String] = Data(value.utf8)
        item[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(item as CFDictionary, nil)
    }
}
