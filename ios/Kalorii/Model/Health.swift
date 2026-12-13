import Foundation
import HealthKit

enum HealthStatus: Equatable { case unsupported, off, on, denied }

nonisolated enum HealthRecord {
    static let energy = HKQuantityType(.dietaryEnergyConsumed)
    static let protein = HKQuantityType(.dietaryProtein)
    static let fat = HKQuantityType(.dietaryFatTotal)
    static let carbs = HKQuantityType(.dietaryCarbohydrates)
    static let types: Set<HKQuantityType> = [energy, protein, fat, carbs]

    static func syncID(_ meal: Int, _ type: HKQuantityType) -> String { "kal-\(meal)-\(type.identifier)" }

    static func syncIDs(_ meal: Int) -> [String] { types.map { syncID(meal, $0) } }

    static func samples(for post: Post, version: Int) -> [HKQuantitySample] {
        guard post.mine, let kcal = post.middle, let detail = post.detail else { return [] }
        let date = Format.date(post.at)
        let amounts: [(HKQuantityType, HKQuantity)] = [
            (energy, HKQuantity(unit: .kilocalorie(), doubleValue: Double(kcal))),
            (protein, HKQuantity(unit: .gram(), doubleValue: Double(detail.protein))),
            (fat, HKQuantity(unit: .gram(), doubleValue: Double(detail.fat))),
            (carbs, HKQuantity(unit: .gram(), doubleValue: Double(detail.carbs))),
        ]
        return amounts.map { type, quantity in
            HKQuantitySample(type: type, quantity: quantity, start: date, end: date, metadata: [
                HKMetadataKeyFoodType: post.items.joined(separator: ", "),
                HKMetadataKeySyncIdentifier: syncID(post.id, type),
                HKMetadataKeySyncVersion: version,
            ])
        }
    }
}

final class Health {
    static let ownerKey = "kalHealthOwner"

    private let store = HKHealthStore()
    private let defaults: UserDefaults
    let supported: Bool
    var user: Int?

    init(defaults: UserDefaults = .standard, bundle: Bundle = .main) {
        self.defaults = defaults
        supported = HKHealthStore.isHealthDataAvailable() && bundle.object(forInfoDictionaryKey: "KalHealth") as? String == "YES"
    }

    var status: HealthStatus {
        guard supported else { return .unsupported }
        guard let user, defaults.integer(forKey: Self.ownerKey) == user else { return .off }
        return allowed.isEmpty ? .denied : .on
    }

    private var allowed: Set<HKQuantityType> {
        HealthRecord.types.filter { store.authorizationStatus(for: $0) == .sharingAuthorized }
    }

    func enable() async -> HealthStatus {
        guard supported, let user else { return status }
        do {
            try await store.requestAuthorization(toShare: HealthRecord.types, read: [])
        } catch {
            return .denied
        }
        defaults.set(user, forKey: Self.ownerKey)
        return status
    }

    func disable() {
        defaults.removeObject(forKey: Self.ownerKey)
    }

    func save(_ posts: [Post]) async {
        guard status == .on else { return }
        let version = Int(Date.now.timeIntervalSince1970 * 1000), allowed = allowed
        let samples = posts.flatMap { HealthRecord.samples(for: $0, version: version) }.filter { allowed.contains($0.quantityType) }
        guard !samples.isEmpty else { return }
        try? await store.save(samples)
    }

    func remove(_ meal: Int) async {
        guard status == .on else { return }
        let predicate = HKQuery.predicateForObjects(withMetadataKey: HKMetadataKeySyncIdentifier, allowedValues: HealthRecord.syncIDs(meal))
        for type in HealthRecord.types {
            _ = try? await store.deleteObjects(of: type, predicate: predicate)
        }
    }
}
