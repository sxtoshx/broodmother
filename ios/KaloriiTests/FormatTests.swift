import Foundation
import Testing
import UIKit
import HealthKit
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

private func comment(_ id: Int, parent: Int? = nil, author: Int = 202, name: String = "Боб", text: String = "ок", mentions: [Mention] = []) -> Kalorii.Comment {
    Kalorii.Comment(id: id, author: author, name: name, avatar: "", at: Millis(id), text: text, replyToName: nil, parent: parent, mentions: mentions, mine: false, removable: false)
}

@Suite struct Threads {
    @Test func `replies hang under their root in order and roots keep their own order`() {
        let branches = Branch.of([comment(1), comment(2), comment(3, parent: 1), comment(4, parent: 2), comment(5, parent: 1)])
        #expect(branches.map(\.root.id) == [1, 2])
        #expect(branches.map { $0.replies.map(\.id) } == [[3, 5], [4]])
    }

    @Test func `a reply whose root is gone stands on its own where it was written`() {
        let branches = Branch.of([comment(2), comment(3, parent: 1), comment(4, parent: 2)])
        #expect(branches.map(\.root.id) == [2, 3])
        #expect(branches.first?.replies.map(\.id) == [4])
    }

    @Test func `a thread with a reply decodes with its parent and mentions`() throws {
        let thread = try fixture("comments", as: Thread.self)
        let reply = try #require(thread.comments.last)
        #expect(reply.parent == 1)
        #expect(reply.mentions == [Mention(id: 202, name: "Боб")])
        #expect(Branch.of(thread.comments).count == 2)
    }
}

@Suite struct Mentions {
    private let people = [Someone(id: 1, name: "Аня", avatar: ""), Someone(id: 2, name: "Антон Палыч", avatar: ""), Someone(id: 3, name: "Боб", avatar: ""), Someone(id: 4, name: "Жанна", avatar: "")]

    @Test(arguments: [("@Ан", "Ан"), ("привет @", ""), ("ну @Антон П", "Антон П"), ("@аня", "аня")])
    func `the word after the last at sign is the query`(draft: String, query: String) {
        #expect(Mentioning(draft)?.query == query)
    }

    @Test(arguments: ["почта@ya.ru", "без собаки", "@Аня\nпривет", "@ Аня", "@\(String(repeating: "я", count: 25))"])
    func `addresses, line breaks and long tails are not mentions`(draft: String) {
        #expect(Mentioning(draft) == nil)
    }

    @Test func `names that start with the query come first, then names that contain it`() {
        #expect(Mentioning("@ан")?.matches(people).map(\.id) == [1, 2, 4])
        #expect(Mentioning("@")?.matches(people).count == 4)
        #expect(Mentioning("@Аня ")?.matches(people).isEmpty == true)
    }

    @Test func `the people list keeps the first of each person and never offers me`() {
        let list = Mentioning.people([[people[2]], people, [people[0]]], except: 4)
        #expect(list.map(\.id) == [3, 1, 2])
    }

    @Test func `only picked people whose name is still in the text are sent`() {
        #expect(Mentioning.mentioned([people[0], people[2], people[0]], in: "@Аня глянь") == [1])
        #expect(Mentioning.mentioned([people[0], people[2]], in: "@Аняша и @Боб.") == [3])
        #expect(Mentioning.mentioned([people[0]], in: "@Аняша, @Аня") == [1])
    }

    @Test func `a mention in a comment links to the person and an old reply name is only coloured`() {
        let text = CommentText.attributed(comment(9, text: "@Боб и @Аня", mentions: [Mention(id: 101, name: "Аня")]))
        let links = text.runs.compactMap { run in run.link.map { (String(text[run.range].characters), $0) } }
        #expect(links.map(\.0) == ["@Аня"])
        #expect(CommentText.person(links[0].1) == 101)
        #expect(CommentText.person(URL(string: "kalorii://tglogin")!) == nil)
    }
}

@Suite struct Notices {
    @Test func `the inbox decodes every kind and keeps unknown ones harmless`() throws {
        let inbox = try fixture("inbox", as: Inbox.self)
        #expect(inbox.items.map(\.kind) == [.reply, .reaction, .won, .mayor, .other])
        #expect(inbox.items[1].reaction == .fire)
        #expect(Format.notice(inbox.items[0]) == "ответ на твой комментарий")
        #expect(Format.notice(inbox.items[2]) == "Твоя тарелка «Шаурма» — блюдо дня")
        #expect(Format.badge(12) == "9+")
    }

    @Test func `a push can open the inbox`() {
        #expect(DeepLink("./#inbox") == .inbox)
    }
}

@Suite struct HealthSamples {
    @Test func `my plate becomes energy and three macros at the time I ate, each with its own sync id`() throws {
        let feed = try fixture("feed", as: Feed.self)
        let mine = try #require(feed.meals.first { $0.mine })
        let samples = HealthRecord.samples(for: mine, version: 7)
        #expect(samples.count == 4)
        let energy = try #require(samples.first { $0.quantityType == HealthRecord.energy })
        #expect(energy.quantity.doubleValue(for: .kilocalorie()) == Double(mine.middle ?? -1))
        #expect(energy.startDate == Format.date(mine.at))
        #expect(energy.metadata?[HKMetadataKeySyncIdentifier] as? String == "kal-\(mine.id)-HKQuantityTypeIdentifierDietaryEnergyConsumed")
        #expect(energy.metadata?[HKMetadataKeySyncVersion] as? Int == 7)
        #expect(Set(samples.compactMap { $0.metadata?[HKMetadataKeySyncIdentifier] as? String }) == Set(HealthRecord.syncIDs(mine.id)))
    }

    @Test func `someone else's plate never reaches Health`() throws {
        let feed = try fixture("feed", as: Feed.self)
        let theirs = try #require(feed.meals.first { !$0.mine })
        #expect(HealthRecord.samples(for: theirs, version: 1).isEmpty)
    }
}

@Suite struct Pictures {
    @Test func `a plate from an older server shows its one photo, a newer one all of them`() throws {
        let feed = try fixture("feed", as: Feed.self)
        let post = try #require(feed.meals.first)
        #expect(post.pictures == [post.photo])
        let json = #"{"id":1,"author":2,"name":"Б","avatar":"","at":0,"items":[],"photo":"/a","photos":["/a","/b"],"mine":false,"likes":0,"kinds":{},"likers":[],"comments":0,"wins":[]}"#
        let many = try API.decoder.decode(Post.self, from: Data(json.utf8))
        #expect(many.pictures == ["/a", "/b"])
    }
}
