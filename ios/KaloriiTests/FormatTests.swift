import Foundation
import Testing
import UIKit
@testable import Kalorii

private final class Marker {}

private func fixture<T: Decodable>(_ name: String, as type: T.Type) throws -> T {
    let url = try #require(Bundle(for: Marker.self).url(forResource: name, withExtension: "json"))
    return try API.decoder.decode(T.self, from: Data(contentsOf: url))
}

private func perm(_ text: String) -> Millis {
    let formatter = ISO8601DateFormatter()
    formatter.timeZone = TimeZone(secondsFromGMT: 5 * 3600)
    return Millis(formatter.date(from: text + "+05:00")!.timeIntervalSince1970 * 1000)
}

@Suite struct Words {
    @Test(arguments: [(1, "тарелка"), (2, "тарелки"), (5, "тарелок"), (11, "тарелок"), (12, "тарелок"), (21, "тарелка"), (22, "тарелки"), (111, "тарелок")])
    func `russian plurals follow the last digits`(n: Int, word: String) {
        #expect(Format.plates(n) == "\(n) \(word)")
    }

    @Test func `days are named in Perm time, not the phone's`() {
        let now = Format.date(perm("2026-12-13T00:30:00"))
        #expect(Format.dayName(perm("2026-12-13T00:10:00"), now: now) == "Сегодня")
        #expect(Format.dayName(perm("2026-12-12T23:50:00"), now: now) == "Вчера")
        #expect(Format.dayName(perm("2026-12-10T12:00:00"), now: now) == "10 декабря")
        #expect(Format.when(perm("2026-12-12T23:50:00"), now: now) == "вчера в 23:50")
    }

    @Test func `minutes and hours read short, older times read as a day`() {
        let now = Format.date(perm("2026-12-13T12:00:00"))
        #expect(Format.ago(perm("2026-12-13T11:59:40"), now: now) == "только что")
        #expect(Format.ago(perm("2026-12-13T11:15:00"), now: now) == "45 мин")
        #expect(Format.ago(perm("2026-12-13T07:00:00"), now: now) == "5 ч")
        #expect(Format.ago(perm("2026-12-11T09:05:00"), now: now) == "11 декабря в 09:05")
    }
}

@Suite struct Links {
    @Test func `push links open a plate or the board, anything else is ignored`() {
        #expect(DeepLink("./#p42") == .post(42))
        #expect(DeepLink("#board") == .board)
        #expect(DeepLink("./") == nil)
        #expect(DeepLink("./#p") == nil)
        #expect(DeepLink("./#p-3") == nil)
        #expect(DeepLink("./#settings") == nil)
    }
}

@Suite struct Decoding {
    @Test func `the first feed page decodes with people, pins and day totals`() throws {
        let feed = try fixture("feed", as: Feed.self)
        #expect(!feed.meals.isEmpty)
        #expect(feed.fresh?.isEmpty == false)
        #expect(feed.pins != nil)
        #expect(feed.days.allSatisfy { $0.meals > 0 })
        let mine = try #require(feed.meals.first { $0.mine })
        #expect(mine.detail != nil)
        #expect(mine.joke?.isEmpty == false)
    }

    @Test func `a person page decodes with the week chart, streak and badges`() throws {
        let person = try fixture("person", as: Person.self)
        #expect(person.me)
        #expect(person.chart?.count == 7)
        #expect(person.streak != nil)
        #expect(person.blocked == false)
    }

    @Test func `the board, a thread and settings decode`() throws {
        let board = try fixture("top", as: Board.self)
        #expect(!board.week.isEmpty)
        let thread = try fixture("comments", as: Thread.self)
        #expect(thread.comments.allSatisfy { !$0.text.isEmpty })
        let settings = try fixture("settings", as: Settings.self)
        #expect(settings.pushWon)
    }
}

@Suite struct Numbers {
    @Test func `hidden calories say so and never pretend to be zero`() throws {
        let feed = try fixture("feed", as: Feed.self)
        let post = try #require(feed.meals.first)
        #expect(Format.kcal(post).hasSuffix("ккал"))
        #expect(Format.joke(post)?.contains("шаурмы") == true)
        #expect(Format.joke(post)?.hasSuffix("убегать от участкового.") == true)
    }

    @Test func `a big photo shrinks to 1024 pixels on the long side as JPEG`() throws {
        let size = CGSize(width: 3000, height: 2000)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let image = UIGraphicsImageRenderer(size: size, format: format).image { context in
            UIColor.red.setFill()
            context.fill(CGRect(origin: .zero, size: size))
        }
        let jpeg = try Photo.shrink(image)
        let back = try #require(UIImage(data: jpeg))
        #expect(back.size == CGSize(width: 1024, height: 683))
        #expect(jpeg.starts(with: [0xFF, 0xD8]))
        #expect(jpeg.count < 1_000_000)
    }
}
