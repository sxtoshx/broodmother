import Foundation

typealias Millis = Int

nonisolated enum Format {
    static let zone = TimeZone(identifier: "Asia/Yekaterinburg") ?? .current
    static let locale = Locale(identifier: "ru_RU")
    static let shawarmaKcal = 650
    static let runKcalPerMinute = 10

    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        calendar.locale = locale
        calendar.firstWeekday = 2
        return calendar
    }

    static func date(_ at: Millis) -> Date { Date(timeIntervalSince1970: Double(at) / 1000) }

    static func plural(_ n: Int, _ one: String, _ few: String, _ many: String) -> String {
        let last = n % 10, tens = n % 100
        if last == 1 && tens != 11 { return one }
        return (2...4).contains(last) && !(12...14).contains(tens) ? few : many
    }

    static func number(_ n: Int) -> String {
        n.formatted(.number.locale(locale).grouping(.automatic))
    }

    static func decimal(_ value: Double) -> String {
        value.formatted(.number.locale(locale).precision(.fractionLength(0...1)))
    }

    static func kcal(_ post: Post) -> String {
        guard let low = post.kcalMin, let high = post.kcalMax else { return "калории скрыты" }
        return "\(number(low))\u{2060}–\u{2060}\(number(high)) ккал"
    }

    static func shortKcal(_ post: Post) -> String? {
        post.middle.map { "≈\u{00a0}\(number($0))" }
    }

    static func joke(_ post: Post) -> String? {
        guard let middle = post.middle, middle > 0 else { return nil }
        let minutes = Int((Double(middle) / Double(runKcalPerMinute)).rounded())
        return "Это ≈ \(decimal(Double(middle) / Double(shawarmaKcal))) шаурмы. Или \(minutes) \(plural(minutes, "минута", "минуты", "минут")) убегать от участкового."
    }

    static func dayName(_ at: Millis, now: Date = .now) -> String {
        let calendar = calendar, day = date(at)
        if calendar.isDate(day, inSameDayAs: now) { return "Сегодня" }
        if let yesterday = calendar.date(byAdding: .day, value: -1, to: now), calendar.isDate(day, inSameDayAs: yesterday) { return "Вчера" }
        let sameYear = calendar.component(.year, from: day) == calendar.component(.year, from: now)
        return day.formatted(Date.FormatStyle(timeZone: zone).locale(locale).day().month(.wide).year(sameYear ? .omitted : .defaultDigits))
    }

    static func clock(_ at: Millis) -> String {
        date(at).formatted(Date.FormatStyle(timeZone: zone).locale(locale).hour(.twoDigits(amPM: .omitted)).minute(.twoDigits))
    }

    static func when(_ at: Millis, now: Date = .now) -> String {
        let name = dayName(at, now: now)
        let day = name == "Сегодня" ? "сегодня" : name == "Вчера" ? "вчера" : name
        return "\(day) в \(clock(at))"
    }

    static func ago(_ at: Millis, now: Date = .now) -> String {
        let minutes = Int(now.timeIntervalSince(date(at)) / 60)
        if minutes < 1 { return "только что" }
        if minutes < 60 { return "\(minutes) мин" }
        if minutes < 24 * 60 { return "\(minutes / 60) ч" }
        return when(at, now: now)
    }

    static func dayStats(_ day: Day) -> String {
        [
            "\(day.meals) \(plural(day.meals, "тарелка", "тарелки", "тарелок"))",
            "\(day.people) \(plural(day.people, "человек", "человека", "человек"))",
            "\(number(day.kcal)) ккал",
        ].joined(separator: " · ")
    }

    static func days(_ n: Int) -> String { "\(n) \(plural(n, "день", "дня", "дней"))" }

    static func plates(_ n: Int) -> String { "\(n) \(plural(n, "тарелка", "тарелки", "тарелок"))" }

    static func estimates(_ n: Int) -> String { "\(n) \(plural(n, "оценка", "оценки", "оценок"))" }


    static func periodLabel(_ period: Period, start: Millis) -> String {
        let style = Date.FormatStyle(timeZone: zone).locale(locale)
        switch period {
        case .day:
            return date(start).formatted(style.day().month(.abbreviated))
        case .week:
            let end = start + 6 * 86_400_000
            return "\(date(start).formatted(style.day(.twoDigits).month(.twoDigits)))–\(date(end).formatted(style.day(.twoDigits).month(.twoDigits)))"
        case .month:
            return date(start).formatted(style.month(.wide))
        }
    }

    static func notice(_ notice: Notice) -> String {
        let dish = notice.dish.map { "«\($0)»" } ?? "тарелку"
        switch notice.kind {
        case .reply: return "ответ на твой комментарий"
        case .mention: return "упоминание"
        case .comment: return "комментарий к \(dish)"
        case .reaction: return "реакция на \(dish)"
        case .won: return "Твоя тарелка \(dish) — \(notice.period.map { $0.title.lowercased() } ?? "победитель")"
        case .mayor: return "Ты — мэр недели"
        case .other: return ""
        }
    }

    static func badge(_ n: Int) -> String { n > 9 ? "9+" : "\(n)" }

    static func revealText(_ period: Period) -> String {
        switch period {
        case .day: "выберут завтра"
        case .week: "выберут в понедельник"
        case .month: "выберут первого числа"
        }
    }
}

nonisolated enum DeepLink: Equatable, Sendable {
    case post(Int)
    case board
    case inbox

    init?(_ text: String) {
        guard let hash = text.split(separator: "#", maxSplits: 1, omittingEmptySubsequences: false).last.map(String.init), text.contains("#") else { return nil }
        if hash == "board" { self = .board; return }
        if hash == "inbox" { self = .inbox; return }
        guard hash.first == "p", let id = Int(hash.dropFirst()), id > 0 else { return nil }
        self = .post(id)
    }
}
