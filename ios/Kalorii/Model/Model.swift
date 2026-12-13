import Foundation

nonisolated enum Reaction: String, CaseIterable, Codable, Sendable, Identifiable {
    case heart, fire, drool, lol, puke, pig

    var id: String { rawValue }

    var emoji: String {
        switch self {
        case .heart: "❤️"
        case .fire: "🔥"
        case .drool: "🤤"
        case .lol: "😂"
        case .puke: "🤢"
        case .pig: "🐷"
        }
    }

    var title: String {
        switch self {
        case .heart: "Сердце"
        case .fire: "Огонь"
        case .drool: "Слюнки"
        case .lol: "Ржака"
        case .puke: "Фу"
        case .pig: "Свинство"
        }
    }
}

nonisolated enum Period: String, CaseIterable, Codable, Sendable {
    case day, week, month

    var title: String {
        switch self {
        case .day: "Блюдо дня"
        case .week: "Блюдо недели"
        case .month: "Блюдо месяца"
        }
    }
}

nonisolated struct Config: Decodable, Sendable {
    let clientId: String
}

nonisolated enum Eligibility: String, Decodable, Sendable {
    case ok, notSubscribed = "not_subscribed", telegramDown = "telegram_down", notReady = "not_ready"
}

nonisolated struct Me: Decodable, Sendable, Equatable {
    let id: Int
    let name: String
    let avatar: String
    let eligible: Eligibility
    let left: Int
}

nonisolated struct Login: Decodable, Sendable {
    let session: String
    let id: Int
    let name: String
    let avatar: String
    let eligible: Eligibility
    let left: Int

    var me: Me { Me(id: id, name: name, avatar: avatar, eligible: eligible, left: left) }
}

nonisolated struct Win: Decodable, Sendable, Hashable {
    let kind: Period
    let start: Millis
}

nonisolated struct Dish: Decodable, Sendable, Hashable {
    let name: String
    let grams: Int
    let kcal: Int
    let base: Int?
}

nonisolated struct Detail: Decodable, Sendable, Hashable {
    let items: [Dish]
    let base: [Dish]
    let until: Millis
    let protein: Int
    let fat: Int
    let carbs: Int
    let confidence: String
}

nonisolated struct Post: Decodable, Sendable, Hashable, Identifiable {
    let id: Int
    let author: Int
    let name: String
    let avatar: String
    let at: Millis
    let kcalMin: Int?
    let kcalMax: Int?
    let kcalHidden: Bool?
    let items: [String]
    let photo: String
    let photos: [String]?
    let mine: Bool
    let removable: Bool?
    let joke: String?
    var likes: Int
    var reaction: Reaction?
    var kinds: [String: Int]
    var likers: [String]
    var comments: Int
    let wins: [Win]
    let detail: Detail?

    var pictures: [String] { photos.flatMap { $0.isEmpty ? nil : $0 } ?? [photo] }

    var middle: Int? {
        guard let kcalMin, let kcalMax else { return nil }
        return (kcalMin + kcalMax + 1) / 2
    }

    var title: String { items.first ?? "Тарелка" }

    var canDelete: Bool { mine || removable == true }

    func count(_ reaction: Reaction) -> Int { kinds[reaction.rawValue] ?? 0 }

    func with(social: Social) -> Post {
        var post = self
        post.likes = social.likes
        post.reaction = social.reaction
        post.kinds = social.kinds
        post.likers = social.likers
        return post
    }

    func with(comments count: Int) -> Post {
        var post = self
        post.comments = count
        return post
    }
}

nonisolated struct Social: Decodable, Sendable {
    let likes: Int
    let reaction: Reaction?
    let kinds: [String: Int]
    let likers: [String]
}

nonisolated struct Day: Decodable, Sendable, Hashable {
    let start: Millis
    let meals: Int
    let people: Int
    let kcal: Int
}

nonisolated struct Someone: Decodable, Sendable, Hashable, Identifiable {
    let id: Int
    let name: String
    let avatar: String
}

nonisolated struct Fresh: Decodable, Sendable, Hashable, Identifiable {
    let id: Int
    let name: String
    let avatar: String
    let at: Millis
    let streak: Int?
    let meals: [Post]
}

nonisolated struct Mayor: Decodable, Sendable, Hashable {
    let id: Int
    let name: String
    let avatar: String
    let kcal: Int?
    let photos: Int
}

nonisolated struct Pin: Decodable, Sendable, Hashable {
    let start: Millis
    let end: Millis
    let meal: Post?
}

nonisolated struct Pins: Decodable, Sendable, Hashable {
    let day: Pin
    let week: Pin
    let month: Pin

    subscript(period: Period) -> Pin {
        switch period {
        case .day: day
        case .week: week
        case .month: month
        }
    }
}

nonisolated struct Feed: Decodable, Sendable {
    let meals: [Post]
    let more: Bool
    let days: [Day]
    let today: [Someone]?
    let mayor: Mayor?
    let fresh: [Fresh]?
    let pins: Pins?
    let unread: Int?
}

nonisolated struct Streak: Decodable, Sendable, Hashable {
    let now: Int
    let best: Int
}

nonisolated struct Favorite: Decodable, Sendable, Hashable {
    let name: String
    let count: Int
}

nonisolated struct Badge: Decodable, Sendable, Hashable, Identifiable {
    let code: String
    let title: String
    let why: String
    let count: Int?

    var id: String { code }

    var symbol: String {
        switch code {
        case "mayor": "crown.fill"
        case "day", "week", "month": "trophy.fill"
        case "night": "moon.stars.fill"
        case "early": "sunrise.fill"
        case "streak7", "streak30": "calendar.badge.checkmark"
        case "shawarma": "takeoutbag.and.cup.and.straw.fill"
        case "heavy": "scalemass.fill"
        case "hundred": "rosette"
        default: "star.fill"
        }
    }
}

nonisolated struct WeekPlace: Decodable, Sendable, Hashable {
    let kcal: Int?
    let place: Int?
}

nonisolated struct Person: Decodable, Sendable {
    let id: Int
    let name: String
    let avatar: String
    let mayor: Bool
    let me: Bool
    let blocked: Bool?
    let week: WeekPlace
    let total: Int
    let last: Millis?
    let meals: [Post]
    let streak: Streak?
    let chart: [Int?]?
    let favorite: Favorite?
    let badges: [Badge]?
}

nonisolated struct Eater: Decodable, Sendable, Hashable, Identifiable {
    let id: Int
    let name: String
    let avatar: String
    let kcal: Int?
    let photos: Int
    let me: Bool
}

nonisolated struct Board: Decodable, Sendable {
    let week: [Eater]
    let all: [Eater]
    let mayor: Mayor?
}

nonisolated struct Mention: Decodable, Sendable, Hashable {
    let id: Int
    let name: String
}

nonisolated struct Comment: Decodable, Sendable, Hashable, Identifiable {
    let id: Int
    let author: Int
    let name: String
    let avatar: String
    let at: Millis
    let text: String
    let replyToName: String?
    let parent: Int?
    let mentions: [Mention]?
    let mine: Bool
    let removable: Bool
}

nonisolated struct Branch: Hashable, Identifiable {
    let root: Comment
    let replies: [Comment]

    var id: Int { root.id }

    static func of(_ comments: [Comment]) -> [Branch] {
        let present = Set(comments.map(\.id))
        let rootOf: (Comment) -> Int = { comment in comment.parent.flatMap { present.contains($0) ? $0 : nil } ?? comment.id }
        let replies = Dictionary(grouping: comments.filter { rootOf($0) != $0.id }, by: rootOf)
        return comments.filter { rootOf($0) == $0.id }.map { Branch(root: $0, replies: replies[$0.id] ?? []) }
    }
}

nonisolated struct Mentioning: Equatable {
    static let longestQuery = 24

    let query: String
    let range: Range<String.Index>

    init?(_ draft: String) {
        guard let at = draft.lastIndex(of: "@") else { return nil }
        let query = draft[draft.index(after: at)...]
        guard draft[..<at].last.map(\.isWhitespace) ?? true, query.count <= Self.longestQuery, !query.contains(where: \.isNewline), !query.hasPrefix(" ") else { return nil }
        self.query = String(query)
        range = at..<draft.endIndex
    }

    func matches(_ people: [Someone]) -> [Someone] {
        let wanted = query.lowercased()
        let fitting = people.filter { $0.name.lowercased().hasPrefix(wanted) && $0.name.count > query.count }
        let inside = wanted.isEmpty ? [] : people.filter { !$0.name.lowercased().hasPrefix(wanted) && $0.name.lowercased().contains(wanted) }
        return Array((fitting + inside).prefix(5))
    }

    static func people(_ lists: [[Someone]], except me: Int?) -> [Someone] {
        var seen: Set<Int> = me.map { [$0] } ?? []
        return lists.joined().filter { seen.insert($0.id).inserted }
    }

    static func mentioned(_ picked: [Someone], in text: String) -> [Int] {
        Array(Set(picked.filter { named($0.name, in: text) }.map(\.id))).sorted()
    }

    static func named(_ name: String, in text: String) -> Bool {
        var rest = text[...]
        while let found = rest.range(of: "@\(name)") {
            if !(text[found.upperBound...].first.map { $0.isLetter || $0.isNumber || $0 == "_" } ?? false) { return true }
            rest = text[found.upperBound...]
        }
        return false
    }
}

nonisolated struct Thread: Decodable, Sendable {
    let comments: [Comment]
}

nonisolated struct Settings: Codable, Sendable, Equatable {
    var hideRank: Bool
    var hideStats: Bool
    var hideKcal: Bool
    var pushWon: Bool
    var pushReplies: Bool?
    var pushComments: Bool
    var pushReactions: Bool?
    var pushStreak: Bool

    mutating func set(_ key: String, _ on: Bool) {
        switch key {
        case "hide_rank": hideRank = on
        case "hide_stats": hideStats = on
        case "hide_kcal": hideKcal = on
        case "push_won": pushWon = on
        case "push_replies": pushReplies = on
        case "push_comments": pushComments = on
        case "push_reactions": pushReactions = on
        case "push_streak": pushStreak = on
        default: break
        }
    }
}

nonisolated struct Notice: Decodable, Sendable, Hashable, Identifiable {
    enum Kind: String, Decodable, Sendable {
        case reply, mention, comment, reaction, won, mayor, other

        init(from decoder: Decoder) throws {
            self = Kind(rawValue: try decoder.singleValueContainer().decode(String.self)) ?? .other
        }
    }

    let id: String
    let kind: Kind
    let at: Millis
    let unread: Bool
    let author: Int?
    let name: String?
    let avatar: String?
    let meal: Int?
    let comment: Int?
    let text: String?
    let reaction: Reaction?
    let dish: String?
    let photo: String?
    let period: Period?
}

nonisolated struct Inbox: Decodable, Sendable {
    let items: [Notice]
    let unread: Int
}

nonisolated struct Unread: Decodable, Sendable {
    let unread: Int
}

nonisolated struct Estimate: Decodable, Sendable {
    let id: Int?
    let published: Bool
    let left: Int
    let post: Post?
}

nonisolated struct Edited: Decodable, Sendable {
    let post: Post
}

nonisolated struct Blocked: Decodable, Sendable {
    let people: [Someone]
}

nonisolated struct Done: Decodable, Sendable {
    let ok: Bool?
}
